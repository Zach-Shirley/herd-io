import { createRequire } from 'node:module';
import path from 'node:path';
const req = createRequire(path.resolve(process.argv[2] || '.', 'package.json'));
const { chromium } = req('playwright');
const url = process.argv[3] || 'http://127.0.0.1:5452/';
const b = await chromium.launch({ args: ['--mute-audio'] });
for (const [name, opts] of [['phone', { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }], ['desktop', { viewport: { width: 1280, height: 720 } }]]) {
  const p = await (await b.newContext(opts)).newPage();
  await p.goto(url);
  await p.waitForSelector('#menu:not([hidden])');
  await p.click('#play-btn');
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const h = window.__herd, w = h.world;
    const time = (f, n) => { const t = performance.now(); for (let i = 0; i < n; i++) f(); return (performance.now() - t) / n; };
    return {
      draw: time(() => h.draw(), 40).toFixed(2),
      sim: time(() => { for (let i = 1; i < w.dogs.length; i++) h.botThink(w, w.dogs[i], 1 / 60); h.step(w, 1 / 60); w.events.length = 0; }, 120).toFixed(2),
    };
  });
  console.log(name, 'ms per frame:', r);
}
await b.close();
