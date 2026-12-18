// Headless balance runs. Usage: npx vite-node scripts/sim.ts [rounds] [level] [playerSkill]
// The "player" is a bot whose skill you choose, so you can see where a good or weak player would finish.
import { createWorld, step, standings, scorePens, type Level } from '../src/sim';
import { botThink } from '../src/bots';

const rounds = Number(process.argv[2] || 2);
const only = process.argv[3] as Level | undefined;
const skill = (process.argv[4] || 'hard') as Level;
const ranks: Record<string, number[]> = {};
for (const level of (only ? [only] : ['easy', 'normal', 'hard']) as Level[]) {
  const list: number[] = [], scores: number[] = [];
  let tops = 0, meds = 0, zeros = 0, dogs = 0, steals = 0, enters = 0, frac = 0, cost = 0, steps = 0;
  for (let r = 0; r < rounds; r++) {
    const w = createWorld({ level, mode: 'timed', seed: 500 + r, map: (process.env.MAP as 'meadow') || 'meadow' });
    w.dogs[0].speed = skill === 'hard' ? 1 : skill === 'normal' ? 0.88 : 0.72;
    while (!w.over) {
      const t0 = performance.now();
      for (const d of w.dogs) botThink(w, d, 1 / 60, d.isPlayer ? skill : undefined);
      step(w, 1 / 60);
      cost += performance.now() - t0; steps++;
      for (const e of w.events) if (e.t === 'enter') { enters++; if (e.stolen) steals++; }
      w.events.length = 0;
    }
    scorePens(w);
    const s = standings(w);
    list.push(s.findIndex(x => x.dog.isPlayer) + 1); scores.push(s.find(x => x.dog.isPlayer)!.score);
    tops += s[0].score; meds += s[s.length >> 1].score; zeros += s.filter(x => x.score === 0).length; dogs += s.length;
    frac += w.pens.reduce((a, p) => a + p.count, 0) / w.n;
  }
  console.log(`${level.padEnd(6)} ${skill}-skill player score avg ${(scores.reduce((a, b) => a + b, 0) / rounds).toFixed(1)} avg rank ${(list.reduce((a, b) => a + b, 0) / rounds).toFixed(1)} ranks [${list.join(' ')}] of ${level === 'easy' ? 21 : level === 'normal' ? 31 : 41} | avg top ${(tops / rounds).toFixed(0)} median ${(meds / rounds).toFixed(0)} | dogs on zero ${(zeros / rounds).toFixed(1)} | sheep in pens at end ${(frac / rounds * 100).toFixed(0)}% | steals ${(steals / enters * 100).toFixed(0)}% of entries | ${(cost / steps).toFixed(2)} ms/step`);
}
void ranks;
