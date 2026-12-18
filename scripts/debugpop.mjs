import { createRequire } from 'node:module';
const { chromium } = createRequire('C:/Users/Owner/AppData/Roaming/npm/')('playwright');
const b = await chromium.launch({ args: ['--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('http://127.0.0.1:5452/'); await p.waitForSelector('#menu:not([hidden])');
await p.evaluate(() => { window.__herd.profile.level = 'easy'; });
await p.click('#play-btn', { force: true }).catch(() => p.tap('#play-btn')); await p.waitForTimeout(500);
await p.evaluate(() => { window.__herd.autopilot = true; });
let shot = false;
for (let i = 0; i < 400 && !shot; i++) {
  await p.waitForTimeout(250);
  const n = await p.evaluate(() => window.__herd.scene.floaters.length);
  if (n > 0) { await p.waitForTimeout(150); await p.screenshot({ path: 'C:/Users/Owner/AppData/Local/Temp/claude/s/663475505146/scratchpad/pop.png' }); shot = true; console.log('floaters', n, 'at', i * 0.25, 's'); }
  if (i % 40 === 39) await p.evaluate(() => window.__herd.skip(20));
}
console.log('shot', shot, 'errors', errs.length);
await b.close();
