// Mixed-skill field: a third of the dogs are easy-brained, a third normal, a third hard (speed too).
// Compares average final score and total sheep penned by group, so skill shows without needing hundreds of rounds.
import { createWorld, step, standings, scorePens, LEVELS, type Level } from '../src/sim';
import { botThink } from '../src/bots';
const rounds = Number(process.argv[2] || 4);
const groups: Level[] = ['easy', 'normal', 'hard'];
const sc: Record<string, number[]> = { easy: [], normal: [], hard: [] }, pn: Record<string, number[]> = { easy: [], normal: [], hard: [] }, pc: Record<string, number[]> = { easy: [], normal: [], hard: [] };
for (let r = 0; r < rounds; r++) {
  const w = createWorld({ level: 'normal', mode: 'timed', seed: Number(process.env.SEED0 || 900) + r, map: (process.env.MAP as 'meadow') || 'meadow' });
  const skillOf = new Map<number, Level>();
  w.dogs.forEach((d, i) => { const g = groups[i % 3]; skillOf.set(i, g); d.speed = LEVELS[g].speed * (0.97 + w.rng() * 0.06); });
  while (!w.over) { w.dogs.forEach((d, i) => botThink(w, d, 1 / 60, skillOf.get(i))); step(w, 1 / 60); w.events.length = 0; }
  scorePens(w);
  const s = standings(w);
  for (const x of s) { const i = w.dogs.indexOf(x.dog); sc[skillOf.get(i)!].push(x.score); pn[skillOf.get(i)!].push(x.dog.penned); pc[skillOf.get(i)!].push(1 - s.indexOf(x) / (s.length - 1)); }
}
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
for (const g of groups) console.log(g.padEnd(7), 'avg score', avg(sc[g]).toFixed(1), 'avg penned', avg(pn[g]).toFixed(1), 'zero', (sc[g].filter(x => !x).length / sc[g].length * 100).toFixed(0) + '%', 'percentile', (avg(pc[g]) * 100).toFixed(0), 'n', sc[g].length);
