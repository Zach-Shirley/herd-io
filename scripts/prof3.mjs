import { createRequire } from 'node:module';
const { chromium } = createRequire('C:/Users/Owner/AppData/Roaming/npm/')('playwright');
const b = await chromium.launch({ args: ['--mute-audio'] });
for (const [name, opts] of [['phone', { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }], ['desktop', { viewport: { width: 1280, height: 720 } }]]) {
  const p = await (await b.newContext(opts)).newPage();
  await p.goto('http://127.0.0.1:5452/'); await p.waitForSelector('#menu:not([hidden])');
  await p.evaluate(() => { window.__herd.profile.level = 'hard'; });
  await p.click('#play-btn', { force: true }).catch(() => p.tap('#play-btn'));
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const h = window.__herd, w = h.world, g = document.getElementById('c').getContext('2d');
    const time = (f, n) => { const t = performance.now(); for (let i = 0; i < n; i++) { f(); g.getImageData(0, 0, 1, 1); } return +((performance.now() - t) / n).toFixed(2); };
    h.cam.x = 1300; h.cam.y = 1300;
    const full = time(() => h.draw(), 20);
    const al = w.alive.slice(); w.alive.fill(0);
    const noSheep = time(() => h.draw(), 20);
    w.alive.set(al);
    const pos = w.dogs.map(d => [d.x, d.y]); w.dogs.forEach(d => { d.x = -5000; });
    const noDogs = time(() => h.draw(), 20);
    w.dogs.forEach((d, i) => { d.x = pos[i][0]; });
    const pp = w.pens.map(p => p.x); w.pens.forEach(p => { p.x = -9000; });
    const noPens = time(() => h.draw(), 20);
    w.pens.forEach((p, i) => { p.x = pp[i]; });
    let vis = 0; const k = h.cam.k, W = innerWidth / k / 2, H = innerHeight / k / 2;
    for (let i = 0; i < w.n; i++) if (Math.abs(w.x[i] - 1300) < W && Math.abs(w.y[i] - 1300) < H) vis++;
    return { k: h.cam.k, visibleSheep: vis, full, noSheep, noDogs, noPens };
  });
  console.log(name, JSON.stringify(r));
}
await b.close();
