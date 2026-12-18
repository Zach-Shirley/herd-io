// Takes screenshots and checks for errors. Usage: node scripts/look.mjs <folder-with-playwright> [url]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const req = createRequire(path.resolve(process.argv[2] || '.', 'package.json'));
const { chromium } = req('playwright');
const url = process.argv[3] || 'http://127.0.0.1:5452/';
fs.mkdirSync('test-shots', { recursive: true });
const b = await chromium.launch({ args: ['--mute-audio'] });
for (const [name, opts] of [['phone', { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }], ['desktop', { viewport: { width: 1280, height: 720 } }]]) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(url);
  await p.waitForSelector('#menu:not([hidden])');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `test-shots/${name}-menu.png` });
  await p.click('#play-btn');
  await p.waitForTimeout(800);
  await p.screenshot({ path: `test-shots/${name}-start.png` });
  if (opts.hasTouch) {
    const cdp = await ctx.newCDPSession(p);
    const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await t('touchStart', 120, 650);
    for (let i = 0; i < 20; i++) { await t('touchMove', 120 + i * 3, 650 - i * 4); await p.waitForTimeout(60); }
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `test-shots/${name}-moving.png` });
    await t('touchEnd');
  } else {
    await p.keyboard.down('ArrowUp');
    await p.waitForTimeout(2500);
    await p.keyboard.up('ArrowUp');
    await p.screenshot({ path: `test-shots/${name}-moving.png` });
  }
  console.log(name, 'fps', await p.evaluate(() => Math.round(window.__herd.fps)), 'errors', errors);
  await ctx.close();
}
await b.close();
