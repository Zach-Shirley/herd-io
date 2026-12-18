import { createRequire } from 'node:module';
const { chromium } = createRequire('C:/Users/Owner/AppData/Roaming/npm/')('playwright');
const b = await chromium.launch({ args: ['--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
await p.goto('http://127.0.0.1:5452/'); await p.waitForSelector('#menu:not([hidden])');
await p.click('#play-btn', { force: true }).catch(() => p.tap('#play-btn')); await p.waitForTimeout(500);
console.log(JSON.stringify(await p.evaluate(() => {
  const c = document.getElementById('c'), g = c.getContext('2d'), h = window.__herd;
  const time = (f, n = 30) => { const t = performance.now(); for (let i = 0; i < n; i++) { f(); g.getImageData(0, 0, 1, 1); } return +((performance.now() - t) / n).toFixed(2); };
  const t = h.scene.terrain;
  return { canvas: [c.width, c.height], terrain: [t.width, t.height],
    fill: time(() => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#16301d'; g.fillRect(0, 0, c.width, c.height); }),
    blitSmooth: time(() => { g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, t.width, t.height, 0, 0, c.width, c.height); }),
    blitLow: time(() => { g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low'; g.drawImage(t, 0, 0, t.width, t.height, 0, 0, c.width, c.height); }),
    blitNoSmooth: time(() => { g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, t.width, t.height, 0, 0, c.width, c.height); }),
    full: time(() => h.draw(), 20) };
})));
await b.close();
