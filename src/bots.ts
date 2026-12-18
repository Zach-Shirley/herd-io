// Bot dogs. Each one gathers loose flocks towards its own gate, and the braver ones raid rival pens.
import { CENTER, LEVELS, PEN_D, SIZE, inPen, type Dog, type World } from './sim';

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

/** The loose sheep nearest the dog (and, for sharper dogs, nearest the gate too). */
function pickFlock(w: World, d: Dog, gx: number, gy: number, sharp: boolean) {
  let best = -1, bs = 1e12;
  for (let i = 0; i < w.n; i++) {
    if (!w.alive[i] || w.owner[i] >= 0) continue;
    const dd = Math.hypot(w.x[i] - d.x, w.y[i] - d.y);
    const s = dd + (sharp ? Math.hypot(w.x[i] - gx, w.y[i] - gy) * 0.4 : 0);
    if (s < bs) { bs = s; best = i; }
  }
  if (best < 0) return null;
  let cx = 0, cy = 0, n = 0;
  for (let i = 0; i < w.n; i++) {
    if (!w.alive[i] || w.owner[i] >= 0) continue;
    if ((w.x[i] - w.x[best]) ** 2 + (w.y[i] - w.y[best]) ** 2 < 120 * 120) { cx += w.x[i]; cy += w.y[i]; n++; }
  }
  return { x: cx / n, y: cy / n, n };
}

function pickRaid(w: World, d: Dog): number {
  let best = -1, bs = 0;
  for (const p of w.pens) {
    if (p.id === d.pen || p.count < 3) continue;
    const dist = Math.hypot(p.x - d.x, p.y - d.y);
    if (dist > 1700) continue;
    const s = p.count / (1 + dist / 700);
    if (s > bs) { bs = s; best = p.id; }
  }
  return best;
}

export function botThink(w: World, d: Dog, dt: number): void {
  const cfg = LEVELS[w.level];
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
  if (ai.t <= 0) {
    ai.t = cfg.retarget * (0.8 + w.rng() * 0.4);
    const flock = pickFlock(w, d, gx, gy, w.level !== 'easy');
    const far = !flock || Math.hypot(flock.x - d.x, flock.y - d.y) > 900;
    if (ai.cool > 0) ai.cool -= cfg.retarget;
    if (cfg.raid > 0 && ai.cool <= 0 && (far ? w.rng() < cfg.raid * 0.15 : w.rng() < cfg.raid * 0.01)) {
      const target = pickRaid(w, d);
      if (target >= 0) { ai.mode = 'raid'; ai.raidPen = target; ai.stage = 0; ai.t = 16; ai.cool = 45 - cfg.raid * 25; return; }
    }
    if (!flock) { ai.mode = 'idle'; ai.tx = gx + pen.ux * 160; ai.ty = gy + pen.uy * 160; }
    else {
      ai.mode = 'gather';
      let dx = gx - flock.x, dy = gy - flock.y;
      const gd = Math.hypot(dx, dy) || 1;
      dx /= gd; dy /= gd;
      // Stand opposite the gate so the flock walks towards it.
      const behind = Math.min(115, 70 + flock.n * 5);
      let tx = flock.x - dx * behind, ty = flock.y - dy * behind;
      const fd = Math.hypot(flock.x - d.x, flock.y - d.y);
      const onGateSide = (d.x - flock.x) * dx + (d.y - flock.y) * dy > 0;
      if (fd > 260 && onGateSide) {
        // Swing round the flock instead of driving through it.
        const px = -dy * (ai.side || 1), py = dx * (ai.side || 1);
        tx = flock.x + px * 260 - dx * 60; ty = flock.y + py * 260 - dy * 60;
      } else if (w.rng() < 0.1) ai.side = -ai.side || 1;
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
  const slow = ai.mode === 'gather' && Math.hypot(ai.tx - d.x, ai.ty - d.y) < 160 ? 0.72 : 1;
  moveTo(w, d, ai.tx, ai.ty, slow);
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
