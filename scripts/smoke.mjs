// Plays the built game in a muted headless browser. Usage: node scripts/smoke.mjs <folder-with-playwright> [url]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const req = createRequire(path.resolve(process.argv[2] || '.', 'package.json'));
const { chromium } = req('playwright');
const url = process.argv[3] || 'http://127.0.0.1:5452/';
fs.mkdirSync('test-shots', { recursive: true });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const b = await chromium.launch({ args: ['--mute-audio'] });

const sizes = [
  ['phone', { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }],
  ['desktop', { viewport: { width: 1280, height: 720 } }],
  ['small', { viewport: { width: 360, height: 560 }, hasTouch: true, isMobile: true }],
];
for (const [name, opts] of sizes) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const press = sel => (opts.hasTouch ? p.tap(sel) : p.click(sel));
  const h = fn => p.evaluate(fn);
  const pos = () => p.evaluate(() => { const d = window.__herd.world.dogs[0]; return [d.x, d.y]; });

  await p.goto(url);
  await p.waitForSelector('#menu:not([hidden])');
  const overflow = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  check(!(await overflow()), `${name}: menu fits, no sideways scroll`);
  const playBox = await p.locator('#play-btn').boundingBox();
  check(playBox.y + playBox.height <= (opts.viewport.height), `${name}: Play button on screen`);

  // one tap starts a round
  await press('#play-btn');
  check(await p.isHidden('#menu') && (await h(() => window.__herd.state)) === 'play', `${name}: one tap starts`);
  const before = await pos();
  if (opts.hasTouch) {
    const cdp = await ctx.newCDPSession(p);
    const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await t('touchStart', 100, 500);
    for (let i = 0; i < 12; i++) { await t('touchMove', 100 + i * 4, 500 - i * 8); await p.waitForTimeout(50); }
    await p.waitForTimeout(500);
    check(await p.isVisible('#stick'), `${name}: joystick shows while dragging`);
    await t('touchEnd');
  } else {
    await p.keyboard.down('d'); await p.waitForTimeout(700); await p.keyboard.up('d');
  }
  const after = await pos();
  check(Math.hypot(after[0] - before[0], after[1] - before[1]) > 40, `${name}: steering moves the dog`);
  if (opts.hasTouch) await press('#bark'); else await p.keyboard.press('Space');
  await p.waitForTimeout(150);
  check((await h(() => window.__herd.world.dogs[0].barkCd)) > 0, `${name}: bark works`);
  check(await p.isVisible('#hint') && (await p.textContent('#hint')).length > 10, `${name}: a hint tells you what to do`);
  await p.screenshot({ path: `test-shots/${name}-play.png` });

  // pause and resume
  await press('#pause-btn');
  check(await p.isVisible('#paused'), `${name}: pause`);
  const t0 = await h(() => window.__herd.world.time);
  await p.waitForTimeout(400);
  check((await h(() => window.__herd.world.time)) === t0, `${name}: the world is frozen while paused`);
  await press('#resume-btn');

  // a full timed round with the bot brain driving, to the results screen
  await h(() => { window.__herd.autopilot = true; window.__herd.skip(200); });
  await p.waitForSelector('#results:not([hidden])');
  const title = await p.textContent('#res-title');
  const rows = await p.$$eval('#res-board li', e => e.length);
  const stats = await p.$$eval('#res-stats b', e => e.map(x => x.textContent));
  check(rows >= 8, `${name}: results list (${title}; penned ${stats[0]}, stolen ${stats[1]}, wolves ${stats[2]})`);
  await p.screenshot({ path: `test-shots/${name}-results.png` });
  const prof = await h(() => JSON.parse(localStorage.getItem('herd-io.profile')));
  check(prof.rounds === 1 && Object.keys(prof.unlocked).length >= 1, `${name}: profile saved with an achievement (${Object.keys(prof.unlocked).join(', ')})`);

  // instant restart, then reload keeps the profile and the dog
  await press('#again-btn');
  check((await h(() => window.__herd.state)) === 'play' && (await h(() => window.__herd.world.time)) < 1, `${name}: instant restart`);
  await p.reload();
  await p.waitForSelector('#menu:not([hidden])');
  check((await h(() => window.__herd.profile.rounds)) === 1, `${name}: profile survives reload`);

  // wardrobe: unlocked coat can be picked, locked one cannot
  await press('#dog-btn');
  await p.waitForSelector('#wardrobe:not([hidden])');
  const locked = await p.$$eval('#coats button.locked', e => e.length);
  check(locked >= 1, `${name}: wardrobe shows locked coats (${locked})`);
  await p.tap?.call(p, '#coats button:nth-child(2)').catch(() => {});
  if (!opts.hasTouch) await p.click('#coats button:nth-child(2)');
  await p.screenshot({ path: `test-shots/${name}-wardrobe.png` });
  await press('#wardrobe [data-back]');
  await press('#trophy-btn');
  check((await p.$$eval('#trophy-list li', e => e.length)) === 12, `${name}: trophy list`);
  await press('#trophies [data-back]');

  // endless and the other levels start
  for (const [lvl, mode, map] of [['easy', 'endless', 'meadow'], ['hard', 'timed', 'hedges'], ['normal', 'timed', 'ring']]) {
    await p.evaluate(([l, m, mp]) => { window.__herd.profile.level = l; window.__herd.profile.mode = m; window.__herd.profile.map = mp; }, [lvl, mode, map]);
    await press('#play-btn');
    await h(() => window.__herd.skip(20));
    const info = await h(() => ({ dogs: window.__herd.world.dogs.length, n: window.__herd.world.n, mode: window.__herd.world.mode, map: window.__herd.world.map, walls: window.__herd.world.walls.length }));
    check(info.mode === mode && info.map === map && info.dogs === (lvl === 'easy' ? 21 : lvl === 'hard' ? 41 : 31), `${name}: ${lvl}/${mode}/${map} starts (${info.dogs} dogs, ${info.n} sheep, ${info.walls} walls)`);
    if (name === 'phone' && map !== 'meadow') { await p.evaluate(() => { const w = window.__herd.world; const d = w.dogs[0]; window.__herd.cam.x = 1300; window.__herd.cam.y = 1300; d.x = 1300; d.y = 1300; }); await p.waitForTimeout(400); await p.screenshot({ path: `test-shots/${name}-${map}.png` }); }
    await press('#pause-btn'); await press('#quit-btn');
  }

  await p.waitForSelector('#menu:not([hidden])');
  await press('#mute-btn').catch(() => {});
  check(errors.length === 0, `${name}: no console errors ${errors.join(' | ')}`);
  await ctx.close();
}
// A save from the first release (no map, one best score per level) must still load and keep its progress.
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    if (!localStorage.getItem('herd-io.profile')) {
      localStorage.setItem('herd-io.profile', JSON.stringify({ v: 1, coat: 'rust', collar: 'plain', unlocked: { first_flock: 1 }, rounds: 3, wins: 0, totalPenned: 40, best: { 'timed-normal': 12 }, level: 'normal', mode: 'timed', seenHints: {} }));
    }
  });
  await p.goto(url);
  await p.waitForSelector('#menu:not([hidden])');
  check((await p.textContent('#best')).includes('12'), `old save: first-release best score still shown (${await p.textContent('#best')})`);
  check((await p.textContent('#trophy-count')) === '1/12', 'old save: trophies kept');
  await p.click('#play-btn');
  check((await p.evaluate(() => window.__herd.world.dogs[0].look.coat)) === 'rust' && (await p.evaluate(() => window.__herd.world.map)) === 'meadow', 'old save: coat kept, map defaults to Meadow');
  check(errors.length === 0, 'old save: no errors');
  await ctx.close();
}
await b.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
