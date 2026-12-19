import { createRequire } from 'node:module';
const { chromium } = createRequire('C:/Users/Owner/AppData/Roaming/npm/')('playwright');
const b = await chromium.launch({ args: ['--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })).newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
await p.goto('https://zach-shirley.github.io/herd-io/?' + Date.now()); await p.waitForSelector('#menu:not([hidden])');
await p.click('#play-btn', { force: true }).catch(() => p.tap('#play-btn')); await p.waitForTimeout(600);
console.log(JSON.stringify(await p.evaluate(() => { const w = window.__herd.world, pn = w.pens[0], gx = pn.x + pn.ux * 95, gy = pn.y + pn.uy * 95; const d = []; for (let i = 0; i < 6; i++) d.push(Math.round(Math.hypot(w.x[i] - gx, w.y[i] - gy))); return { first6SheepDistToGate: d, pills: [...document.querySelectorAll('.seg button small')].length }; })), 'errors', errs.length);
await b.close();
