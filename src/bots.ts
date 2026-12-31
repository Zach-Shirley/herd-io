// Bot dogs. Each one gathers loose flocks towards its own gate, and the braver ones raid rival pens.
import { CENTER, LEVELS, PEN_D, SIZE, follows, inPen, type Dog, type Level, type World } from './sim';

const cross = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) => {
  const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx), d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  return d1 * d2 < 0 && d3 * d4 < 0;
};
function wallDist(s: [number, number, number, number], x: number, y: number): number {
  const dx = s[2] - s[0], dy = s[3] - s[1];
  let t = ((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - (s[0] + dx * t), y - (s[1] + dy * t));
}

/** True if walking from here to there would cut through a fence or run into one. */
function blockedWay(w: World, x: number, y: number, ex: number, ey: number): boolean {
  for (const s of w.walls) {
    if (cross(x, y, ex, ey, s[0], s[1], s[2], s[3])) return true;
    const end = wallDist(s, ex, ey);
    if (end < 15 && end < wallDist(s, x, y) - 2) return true;
  }
  for (const p of w.pens) {
    if ((p.x - x) ** 2 + (p.y - y) ** 2 > 330 * 330) continue;
    for (const s of p.walls) {
      if (cross(x, y, ex, ey, s[0], s[1], s[2], s[3])) return true;
      const end = wallDist(s, ex, ey);
      if (end < 15 && end < wallDist(s, x, y) - 2) return true;
    }
  }
  return false;
}

/** Heads for a point, swinging round fences that are in the way. */
function moveTo(w: World, d: Dog, tx: number, ty: number, factor = 1) {
  // Inside a pen with somewhere to be outside it: leave through the gate first.
  for (const p of w.pens) {
    if ((p.x - d.x) ** 2 + (p.y - d.y) ** 2 < 170 * 170 && inPen(p, d.x, d.y) && !inPen(p, tx, ty)) {
      tx = p.x + p.ux * (PEN_D / 2 + 70); ty = p.y + p.uy * (PEN_D / 2 + 70);
      break;
    }
  }
  const dx = tx - d.x, dy = ty - d.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 8) { d.mx = d.my = 0; return; }
  const a0 = Math.atan2(dy, dx);
  const look = Math.min(dist, 70);
  const free = (a: number) => !blockedWay(w, d.x, d.y, d.x + Math.cos(a) * look, d.y + Math.sin(a) * look);
  let a = a0;
  if (!free(a0)) {
    // Go round on one side and stay on it; only switch if that side is closed.
    const s = d.ai.side || 1;
    const offs = [0.5, 1, 1.5, 2.2];
    const same = offs.find(o => free(a0 + o * s));
    if (same !== undefined) a = a0 + same * s;
    else {
      const other = offs.find(o => free(a0 - o * s));
      if (other !== undefined) { a = a0 - other * s; d.ai.side = -s; }
    }
  }
  const k = Math.min(1, dist / 70) * factor;
  d.mx = Math.cos(a) * k; d.my = Math.sin(a) * k;
}

function noise(w: World, amount: number): number {
  return (w.rng() - 0.5) * 2 * amount;
}

/** The loose sheep nearest the dog and, the more `home` weighs, nearest the gate too. */
function pickFlock(w: World, d: Dog, gx: number, gy: number, home: number, reach: number) {
  let best = -1, bs = 1e12;
  for (let i = 0; i < w.n; i++) {
    if (!w.alive[i] || w.owner[i] >= 0) continue;
    if ((d.ai.ban.get(i) ?? 0) > w.time) continue;
    const dd = Math.hypot(w.x[i] - d.x, w.y[i] - d.y);
    let s = dd + (home ? Math.hypot(w.x[i] - gx, w.y[i] - gy) * home : 0);
    if (s >= bs) continue;
    // Flocks another dog is already working on are left to it.
    for (const o of w.dogs) {
      if (o === d) continue;
      const od = Math.hypot(w.x[i] - o.x, w.y[i] - o.y);
      if (od < 380 && od < dd + 120) s += 450;
    }
    if (s < bs) { bs = s; best = i; }
  }
  if (best < 0) return null;
  // The group around it. Rams are stubborn and do not count towards the group's middle, so one
  // ram cannot stop a flock being driven; a ram on its own is handled as a flock of one.
  const group: number[] = [];
  for (let i = 0; i < w.n; i++) {
    if (!w.alive[i] || w.owner[i] >= 0) continue;
    if ((w.x[i] - w.x[best]) ** 2 + (w.y[i] - w.y[best]) ** 2 < reach * reach) group.push(i);
  }
  const plain = group.filter(i => w.kind[i] === 0);
  const core = plain.length >= 2 ? plain : group;
  let cx = 0, cy = 0;
  for (const i of core) { cx += w.x[i]; cy += w.y[i]; }
  cx /= core.length; cy /= core.length;
  // The straggler furthest from the middle of the group.
  let sx = cx, sy = cy, far = 0;
  for (const i of core) {
    const dd = Math.hypot(w.x[i] - cx, w.y[i] - cy);
    if (dd > far) { far = dd; sx = w.x[i]; sy = w.y[i]; }
  }
  return { x: cx, y: cy, n: core.length, sx, sy, far, rams: core.length === 1 && w.kind[core[0]] === 1, group };
}

function pickRaid(w: World, d: Dog): number {
  let best = -1, bs = 0;
  for (const p of w.pens) {
    if (p.id === d.pen || p.count < 5) continue;
    const dist = Math.hypot(p.x - d.x, p.y - d.y);
    if (dist > 1700) continue;
    const s = p.count / (1 + dist / 700);
    if (s > bs) { bs = s; best = p.id; }
  }
  return best;
}

export function botThink(w: World, d: Dog, dt: number, skill?: Level): void {
  const cfg = LEVELS[skill ?? w.level];
  const ai = d.ai;
  const pen = w.pens[d.pen];
  const gx = pen.x + pen.ux * (PEN_D / 2), gy = pen.y + pen.uy * (PEN_D / 2);

  // Unstick: if a dog meant to move but did not, back off in a random direction, and after a
  // second failure give up the current plan and pick a new one.
  ai.stuckT += dt;
  if (ai.stuckT >= 0.5) {
    const moved = Math.hypot(d.x - ai.lx, d.y - ai.ly);
    ai.lx = d.x; ai.ly = d.y; ai.stuckT = 0;
    if (moved < 10 && Math.hypot(d.mx, d.my) > 0.5) {
      ai.stuck++;
      ai.escape = 0.9; ai.escAngle = w.rng() * 6.283;
      if (ai.stuck >= 2) { ai.stuck = 0; ai.mode = 'gather'; ai.t = 0; ai.side = -(ai.side || 1); }
    } else if (moved > 40) ai.stuck = 0;
  }
  if (ai.mode === 'raid') ai.t -= dt;
  if (ai.escape > 0) {
    ai.escape -= dt;
    d.mx = Math.cos(ai.escAngle); d.my = Math.sin(ai.escAngle);
    return;
  }

  if (ai.mode === 'raid') { raid(w, d, cfg.bark); return; }

  ai.t -= dt;
  if ((ai.mode === 'chase' || ai.mode === 'guard') && ai.t > 0) { moveTo(w, d, ai.tx, ai.ty); return; }
  if (ai.t <= 0) {
    ai.t = cfg.retarget * (0.8 + w.rng() * 0.4);
    // Weaker dogs now and then stand about for a moment instead of working.
    if (w.rng() < cfg.lazy) { ai.mode = 'idle'; ai.tx = d.x; ai.ty = d.y; ai.t = 1.2; d.mx = d.my = 0; return; }
    const flock = pickFlock(w, d, gx, gy, w.level !== 'easy' ? 0.4 : 0, 260);
    const far = !flock || Math.hypot(flock.x - d.x, flock.y - d.y) > 900;
    // A rival close to our pen: stand in the gate. Spooked sheep are pushed back inside.
    if (w.rng() < cfg.guard) {
      const home = pen;
      const rival = w.dogs.find(o => o !== d && Math.hypot(o.x - home.x, o.y - home.y) < 250 && Math.hypot(o.x - d.x, o.y - d.y) < 900);
      if (rival && home.count > 1) { ai.mode = 'guard'; ai.tx = gx + pen.ux * 20; ai.ty = gy + pen.uy * 20; ai.t = cfg.retarget * 1.5; moveTo(w, d, ai.tx, ai.ty); return; }
    }
    // Wolves about: chase the nearest one off before it eats or stampedes the flock.
    if (w.wolves.length && w.rng() < cfg.wolf) {
      let wolf = null as null | { x: number; y: number }, wd = 800 * 800;
      for (const wf of w.wolves) {
        if (wf.state === 'leave' || wf.state === 'flee') continue;
        const dd = (wf.x - d.x) ** 2 + (wf.y - d.y) ** 2;
        if (dd < wd) { wd = dd; wolf = wf; }
      }
      if (wolf) { ai.mode = 'chase'; ai.tx = wolf.x; ai.ty = wolf.y; ai.t = cfg.retarget * 0.5; moveTo(w, d, ai.tx, ai.ty); return; }
    }
    if (ai.cool > 0) ai.cool -= cfg.retarget;
    if (cfg.raid > 0 && ai.cool <= 0 && (far ? w.rng() < cfg.raid * 0.15 : w.rng() < cfg.raid * 0.01)) {
      const target = pickRaid(w, d);
      if (target >= 0) { ai.mode = 'raid'; ai.raidPen = target; ai.stage = 0; ai.t = 16; ai.cool = 45 - cfg.raid * 25; return; }
    }
    // Give up on a flock that has not come closer to the gate for a while (pinned on an edge,
    // stuck behind fences, or simply too stubborn) and try another.
    if (flock) {
      const gd = Math.hypot(flock.x - gx, flock.y - gy);
      if (Math.hypot(flock.x - ai.fx, flock.y - ai.fy) > 220) { ai.fx = flock.x; ai.fy = flock.y; ai.fDist = gd; ai.fT = w.time; }
      else if (gd < ai.fDist - 70) { ai.fx = flock.x; ai.fy = flock.y; ai.fDist = gd; ai.fT = w.time; }
      else if (w.time - ai.fT > 14 && gd > 300) {
        for (const i of flock.group) ai.ban.set(i, w.time + 35);
        ai.fT = w.time; ai.fDist = 1e9;
        ai.t = 0;
        return;
      }
    }
    if (!flock) { ai.mode = 'idle'; ai.tx = gx + pen.ux * 160; ai.ty = gy + pen.uy * 160; }
    else {
      ai.mode = 'gather';
      // A loose group is first collected by pushing its furthest straggler back towards the middle;
      // a tight one is driven towards the gate.
      const nearGate = Math.hypot(flock.x - gx, flock.y - gy) < 320;
      const tight = flock.n <= 2 || flock.far < 80 + 12 * Math.sqrt(flock.n) || nearGate;
      const ax = tight ? flock.x : flock.sx, ay = tight ? flock.y : flock.sy;
      let dx = tight ? gx - ax : flock.x - ax, dy = tight ? gy - ay : flock.y - ay;
      const gd = Math.hypot(dx, dy) || 1;
      dx /= gd; dy /= gd;
      // Get behind the flock (opposite the gate), going round it at a safe distance so it is not
      // spooked the wrong way, then walk it towards the gate.
      const behind = flock.rams ? 62 : tight ? Math.min(150, 105 + flock.n * 4) : 115;
      const fd = Math.hypot(ax - d.x, ay - d.y);
      const thBehind = Math.atan2(-dy, -dx);
      const thDog = Math.atan2(d.y - ay, d.x - ax);
      let diff = thBehind - thDog;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      let tx: number, ty: number;
      if (Math.abs(diff) < 0.7 || fd > 700 && Math.abs(diff) < 1.6) {
        tx = ax - dx * behind; ty = ay - dy * behind;
      } else {
        const R = tight ? 250 : 190, step = Math.max(-0.9, Math.min(0.9, diff));
        tx = ax + Math.cos(thDog + step) * R; ty = ay + Math.sin(thDog + step) * R;
      }
      // A flock pinned against the edge cannot be got behind: push it along the edge instead.
      const out = tx < 60 || tx > SIZE - 60 || ty < 60 || ty > SIZE - 60;
      if (out) {
        const px = -dy, py = dx;
        const a = [flock.x + px * 140, flock.y + py * 140], b = [flock.x - px * 140, flock.y - py * 140];
        const ok = (q: number[]) => q[0] > 60 && q[0] < SIZE - 60 && q[1] > 60 && q[1] < SIZE - 60;
        const pick = ok(a) && (!ok(b) || Math.hypot(a[0] - d.x, a[1] - d.y) < Math.hypot(b[0] - d.x, b[1] - d.y)) ? a : b;
        tx = pick[0]; ty = pick[1];
      }
      tx = Math.min(SIZE - 40, Math.max(40, tx)); ty = Math.min(SIZE - 40, Math.max(40, ty));
      ai.tx = tx + noise(w, cfg.aim); ai.ty = ty + noise(w, cfg.aim);
      // A bark now and then to move a lazy flock along.
      const gate = Math.hypot(flock.x - gx, flock.y - gy);
      if (fd < 170 && gate > 260 && w.rng() < cfg.bark * 0.08) d.wantBark = true;
    }
  }
  if (ai.mode === 'chase' || ai.mode === 'guard') { moveTo(w, d, ai.tx, ai.ty); return; }
  const slow = ai.mode === 'gather' && Math.hypot(ai.tx - d.x, ai.ty - d.y) < 160 ? 0.72 : 1;
  moveTo(w, d, ai.tx, ai.ty, slow);
}

/** The most sheep one pup leads at a time. */
export const LINE = 3;

/** Helper pups do not push sheep, they lead: out to a small bunch near your pen, then home with it trotting behind. */
export function pupsThink(w: World, dt: number) {
  for (const p of w.pups) pupThink(w, p, dt);
}
function pupThink(w: World, d: Dog, dt: number) {
  const ai = d.ai, pen = w.pens[d.pen];
  ai.stuckT += dt; ai.t -= dt;
  if (ai.stuckT >= 0.5) {
    if (Math.hypot(d.x - ai.lx, d.y - ai.ly) < 6 && Math.hypot(d.mx, d.my) > 0.25) { ai.escape = 0.6; ai.escAngle = w.rng() * 6.283; ai.side = -(ai.side || 1); }
    ai.lx = d.x; ai.ly = d.y; ai.stuckT = 0;
  }
  if (ai.escape > 0) { ai.escape -= dt; d.mx = Math.cos(ai.escAngle); d.my = Math.sin(ai.escAngle); return; }
  if (ai.mode === 'lead') {
    let line = 0, last = 0;
    for (const i of ai.line) if (follows(w, d, i)) { line++; last = Math.max(last, Math.hypot(w.x[i] - d.x, w.y[i] - d.y)); }
    if (line) ai.cool = 1; else ai.cool -= dt;
    // all home: back to you for a pat first; scared off: straight out again
    if (ai.cool <= 0) { const home = inPen(pen, d.x, d.y); ai.mode = home ? 'praise' : 'gather'; ai.t = home ? 9 : 0; return; }
    const u = (d.x - pen.x) * pen.ux + (d.y - pen.y) * pen.uy, v = -(d.x - pen.x) * pen.uy + (d.y - pen.y) * pen.ux;
    const lined = u < PEN_D / 2 + 90 && Math.abs(v) < 40; // in front of the gate: straight in, to the back wall
    const to = lined ? -(PEN_D / 2 - 30) : PEN_D / 2 + 70;
    moveTo(w, d, pen.x + pen.ux * to, pen.y + pen.uy * to, last > 60 ? 0.25 : 0.42);
    return;
  }
  if (ai.mode === 'praise') {
    const me = w.dogs[d.pen];
    if (ai.t > 0 && Math.hypot(me.x - d.x, me.y - d.y) > 60) { moveTo(w, d, me.x, me.y); return; }
    ai.mode = 'gather'; ai.t = 0;
  }
  if (ai.t <= 0) {
    ai.t = 0.4;
    const me = w.dogs[d.pen], flock = pickFlock(w, d, pen.x + pen.ux * PEN_D / 2, pen.y + pen.uy * PEN_D / 2, 1.2, 110);
    if (!flock) { ai.mode = 'idle'; ai.tx = me.x - 45; ai.ty = me.y + 30; } // nothing to fetch: trot along with you
    else if (Math.hypot(flock.x - d.x, flock.y - d.y) < 45) {
      const far = (i: number) => Math.hypot(w.x[i] - d.x, w.y[i] - d.y);
      ai.mode = 'lead'; ai.cool = 1; ai.line = flock.group.sort((a, b) => far(a) - far(b)).slice(0, LINE);
    }
    else { ai.mode = 'gather'; ai.tx = flock.x; ai.ty = flock.y; }
  }
  moveTo(w, d, ai.tx, ai.ty);
}

function raid(w: World, d: Dog, bark: number) {
  const ai = d.ai;
  const target = w.pens[ai.raidPen];
  if (ai.t <= 0 || target.count < 1) { ai.mode = 'gather'; ai.t = 0; return; }
  const front = { x: target.x + target.ux * (PEN_D / 2 + 90), y: target.y + target.uy * (PEN_D / 2 + 90) };
  const back = { x: target.x - target.ux * (PEN_D / 2 - 32), y: target.y - target.uy * (PEN_D / 2 - 32) };
  if (ai.stage === 0) {
    moveTo(w, d, front.x, front.y);
    if (Math.hypot(front.x - d.x, front.y - d.y) < 50) ai.stage = 1;
  } else if (ai.stage === 1) {
    moveTo(w, d, back.x, back.y);
    if (Math.hypot(back.x - d.x, back.y - d.y) < 45) { ai.stage = 2; if (w.rng() < 0.3 + bark * 0.7) d.wantBark = true; ai.tx = front.x + target.ux * 160; ai.ty = front.y + target.uy * 160; }
  } else {
    // Back out the way we came and go and collect what ran out.
    moveTo(w, d, front.x, front.y);
    if (Math.hypot(front.x - d.x, front.y - d.y) < 60) { ai.mode = 'gather'; ai.t = 0; }
  }
}

export { CENTER };
