import { expect, it } from 'vitest';
import { barkReach, barkWait, createWorld, follows, inPen, learn, scareOf, scorePens, standings, step, FULL, PEN_D, TRICKS, type World } from '../src/sim';
import { botThink, LINE, pupsThink } from '../src/bots';

const DT = 1 / 60;
/** Puts the first n plain sheep in the player's pen and everything else far away and still. */
function fill(w: World, n: number) {
  const p = w.pens[0]; let k = 0;
  for (let i = 0; i < w.n; i++) if (w.kind[i] === 0 && k < n) { k++; w.x[i] = p.x + (k % 9) * 15 - 60; w.y[i] = p.y + Math.floor(k / 9) * 15 - 30; w.vx[i] = w.vy[i] = 0; w.owner[i] = 0; }
}
const run = (w: World, s: number) => { const seen: string[] = []; for (let t = 0; t < s * 60; t++) { step(w, DT); for (const e of w.events) seen.push(e.t); w.events.length = 0; } return seen; };

it('offers three different tricks when the pen first holds four, with the pup among them, and only once', () => {
  for (let seed = 1; seed < 12; seed++) {
    const w = createWorld({ level: 'normal', mode: 'timed', seed, bots: 1 });
    fill(w, 5); w.dogs.forEach(d => { d.x = 60; d.y = 60; });
    const seen = run(w, 0.5), d = w.dogs[0];
    expect(seen.filter(t => t === 'offer').length).toBe(1);
    expect(new Set(d.offer).size).toBe(3);
    expect(d.offer).toContain('pup');
    learn(w, d, d.offer![0]);
    expect(run(w, 0.5)).not.toContain('offer');
  }
});

it('a helper pup works for you, stays out of the standings and brings sheep in by itself', () => {
  let got = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const w = createWorld({ level: 'normal', mode: 'timed', seed, bots: 1 }), d = w.dogs[0];
    learn(w, d, 'pup');
    expect(w.pups.length).toBe(1);
    expect(standings(w).length).toBe(2);
    for (let t = 0; t < 90 * 60; t++) { d.mx = d.my = 0; d.x = 30; d.y = 30; w.dogs[1].x = 2570; w.dogs[1].y = 2570; pupsThink(w, DT); step(w, DT); w.events.length = 0; }
    scorePens(w); got += w.pens[0].count;
  }
  expect(got).toBeGreaterThan(5);
}, 60000);

it('a pup never stands about, leads no more than its line, and a charging rival breaks the line', () => {
  const w = createWorld({ level: 'normal', mode: 'timed', seed: 4, bots: 1 }), d = w.dogs[0], q = w.dogs[1];
  learn(w, d, 'pup');
  const pup = w.pups[0]; let still = 0, longest = 0, led = 0, most = 0;
  const go = () => { d.mx = d.my = 0; pupsThink(w, DT); step(w, DT); w.events.length = 0; };
  const line = () => { let n = 0; for (let i = 0; i < w.n; i++) if (follows(w, pup, i)) n++; return n; };
  for (let t = 0; t < 60 * 60; t++) {
    q.x = 2570; q.y = 2570; go();
    still = Math.hypot(pup.vx, pup.vy) < 12 ? still + 1 : 0; longest = Math.max(longest, still);
    most = Math.max(most, line()); if (line()) led++;
  }
  expect(longest).toBeLessThan(3 * 60); expect(led).toBeGreaterThan(300); expect(most).toBeLessThanOrEqual(LINE); expect(most).toBeGreaterThan(1);
  for (let t = 0; t < 60 * 60 && line() < 2; t++) { q.x = 2570; q.y = 2570; go(); }
  expect(line()).toBeGreaterThan(1);
  for (let t = 0; t < 40; t++) { q.x = pup.x + 20; q.y = pup.y + 20; go(); }
  expect(line()).toBe(0);
}, 60000);

it('a rival pen shuts at about sixty, yours never does', () => {
  for (const id of [0, 1]) {
    const w = createWorld({ level: 'normal', mode: 'timed', seed: 6 }), p = w.pens[id];
    w.dogs.forEach(q => { q.x = 30; q.y = 30; });
    // a crowd of 150 poured at the gate at a run
    for (let i = 0; i < w.n; i++) { w.alive[i] = i < 150 ? 1 : 0; w.respawn[i] = 1e9; }
    for (let i = 0; i < 150; i++) { const u = PEN_D / 2 + 25 + (i % 15) * 9, v = (Math.floor(i / 15) - 4.5) * 10; w.x[i] = p.x + p.ux * u - p.uy * v; w.y[i] = p.y + p.uy * u + p.ux * v; }
    for (let t = 0; t < 5 * 60; t++) {
      w.dogs.forEach(q => { q.x = 30; q.y = 30; });
      for (let i = 0; i < 150; i++) if (w.owner[i] < 0) { w.panic[i] = 1; w.vx[i] = -p.ux * 150; w.vy[i] = -p.uy * 150; }
      step(w, DT); w.events.length = 0;
    }
    scorePens(w);
    if (id) { expect(p.count).toBeGreaterThanOrEqual(FULL - 5); expect(p.count).toBeLessThanOrEqual(FULL + 5); } else expect(p.count).toBeGreaterThan(100);
  }
});

it('fast paws, big bark and the limits on each trick', () => {
  const w = createWorld({ level: 'normal', mode: 'timed', seed: 3, bots: 1 }), d = w.dogs[0], far = barkReach(d), wait = barkWait(d);
  learn(w, d, 'bark'); d.barkT = 1;
  expect(barkReach(d)).toBeGreaterThan(far * 1.2); expect(barkWait(d)).toBeLessThan(wait * 0.8); expect(scareOf(d)).toBeCloseTo(barkReach(d));
  for (let i = 0; i < 9; i++) learn(w, d, 'paws');
  expect(d.tricks.paws).toBe(TRICKS.paws.max);
});

it('clover leads calm sheep in through the gate, from behind the pen too', () => {
  const w = createWorld({ level: 'normal', mode: 'timed', seed: 5, bots: 1 }), d = w.dogs[0], p = w.pens[0];
  learn(w, d, 'clover'); learn(w, d, 'clover');
  for (let i = 0; i < w.n; i++) w.alive[i] = i > 0 && i < 9 ? 1 : 0, w.respawn[i] = 1e9;
  for (let i = 1; i < 9; i++) { const s = i < 5 ? 1 : -1; w.x[i] = p.x + s * p.ux * (PEN_D / 2 + 130) + i * 6; w.y[i] = p.y + s * p.uy * (PEN_D / 2 + 130); w.vx[i] = w.vy[i] = 0; }
  for (let t = 0; t < 60 * 60; t++) { w.dogs.forEach((q, k) => { q.x = 30 + k * 40; q.y = 30; }); w.wolves.length = 0; step(w, DT); w.events.length = 0; }
  let inside = 0; for (let i = 1; i < 9; i++) if (inPen(p, w.x[i], w.y[i])) inside++;
  expect(inside).toBeGreaterThanOrEqual(6);
});

it('rivals learn on Normal, one step later than you, and never on Easy', () => {
  for (const level of ['easy', 'normal'] as const) {
    const w = createWorld({ level, mode: 'timed', seed: 8 });
    for (let t = 0; t < 120 * 60; t++) { for (const d of w.dogs) botThink(w, d, DT); step(w, DT); w.events.length = 0; }
    const known = w.dogs.slice(1).reduce((n, d) => n + Object.values(d.tricks).reduce((a, b) => a + b, 0), 0);
    if (level === 'easy') expect(known).toBe(0); else expect(known).toBeGreaterThan(0);
    expect(w.pups.length).toBe(0);
  }
}, 60000);
