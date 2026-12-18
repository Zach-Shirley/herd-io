// Headless balance runs. Usage: npx vite-node scripts/sim.ts [rounds] [level]
import { createWorld, step, standings, scorePens, LEVELS, type Level } from '../src/sim';
import { botThink } from '../src/bots';

const rounds = Number(process.argv[2] || 2);
const only = process.argv[3] as Level | undefined;
for (const level of (only ? [only] : ['easy', 'normal', 'hard']) as Level[]) {
  for (let r = 0; r < rounds; r++) {
    const w = createWorld({ level, mode: 'timed', seed: 100 + r });
    const marks: string[] = [];
    let cost = 0, steps = 0;
    const counts = { enter: 0, stolen: 0, eaten: 0, wolf: 0, bark: 0 };
    while (!w.over) {
      const t0 = performance.now();
      for (const d of w.dogs) botThink(w, d, 1 / 60);
      step(w, 1 / 60);
      cost += performance.now() - t0; steps++;
      for (const e of w.events) {
        if (e.t === 'enter') { counts.enter++; if (e.stolen) counts.stolen++; }
        else if (e.t === 'eaten') counts.eaten++;
        else if (e.t === 'wolf') counts.wolf++;
        else if (e.t === 'bark') counts.bark++;
      }
      w.events.length = 0;
      if (steps % 1800 === 0) { scorePens(w); marks.push(`${Math.round(w.time)}s:${w.pens.reduce((a, p) => a + p.count, 0)}`); }
    }
    const s = standings(w);
    const pl = s.findIndex(x => x.dog.isPlayer) + 1;
    console.log(`${level} seed${r}: sheep ${w.n} dogs ${w.dogs.length} | in pens ${marks.join(' ')} | top ${s[0].score} median ${s[s.length >> 1].score} last ${s[s.length - 1].score} zeros ${s.filter(x => x.score === 0).length} | bot-as-player rank ${pl}/${s.length} | enters ${counts.enter} steals ${counts.stolen} eaten ${counts.eaten} wolves ${counts.wolf} barks ${counts.bark} | ${(cost / steps).toFixed(2)} ms/step`);
  }
}
void LEVELS;
