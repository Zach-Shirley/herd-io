// One dog, one pasture of 12 sheep: how long does it take to pen them? Usage: npx vite-node scripts/herd1.ts [skill]
import { createWorld, step, scorePens, type Level } from '../src/sim';
import { botThink } from '../src/bots';
const skill = (process.argv[2] || 'hard') as Level;
const times: string[] = [];
for (let seed = 1; seed <= 8; seed++) {
  const w = createWorld({ level: 'normal', mode: 'timed', seed, bots: 0 });
  w.dogs[0].speed = skill === 'hard' ? 1 : skill === 'normal' ? 0.88 : 0.72;
  const marks: number[] = [];
  let t = 0;
  while (t < 180 * 60) {
    botThink(w, w.dogs[0], 1 / 60, skill);
    step(w, 1 / 60); w.events.length = 0; t++;
    if (t % 60 === 0) { scorePens(w); const c = w.pens[0].count; for (const goal of [6, 12]) if (c >= goal && marks.length < (goal === 6 ? 1 : 2) ) marks.push(t / 60); }
  }
  scorePens(w);
  times.push(`seed${seed}: ${w.pens[0].count}/12 in pen at 180s (6 by ${marks[0] ?? '-'}s, all by ${marks[1] ?? '-'}s)`);
}
console.log(skill, '\n' + times.join('\n'));
