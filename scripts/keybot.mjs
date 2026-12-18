// A keyboard-driven tester. The bot brain decides where a player *would* steer; this script
// turns that into held arrow keys and Space presses in a real page, in real time.
// Usage: node scripts/keybot.mjs <folder-with-playwright> [url] [seconds] [level]
import { createRequire } from 'node:module';
import path from 'node:path';
const req = createRequire(path.resolve(process.argv[2] || '.', 'package.json'));
const { chromium } = req('playwright');
const url = process.argv[3] || 'http://127.0.0.1:5452/';
const seconds = Number(process.argv[4] || 60);
const level = process.argv[5] || 'easy';
const b = await chromium.launch({ args: ['--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
p.on('pageerror', e => errors.push(e.message));
await p.goto(url);
await p.waitForSelector('#menu:not([hidden])');
await p.evaluate(l => { window.__herd.profile.level = l; window.__herd.profile.mode = 'timed'; }, level);
await p.click('#play-btn');
// The shadow dog: a copy of the player's dog that the bot brain steers, whose wishes we turn into keys.
await p.evaluate(() => { const h = window.__herd; const d = h.world.dogs[0]; window.__shadow = { ...d, ai: h.newAi(), speed: 1 }; });
const held = new Set();
const set = async (key, on) => { if (on && !held.has(key)) { held.add(key); await p.keyboard.down(key); } else if (!on && held.has(key)) { held.delete(key); await p.keyboard.up(key); } };
const t0 = Date.now();
let barks = 0;
while (Date.now() - t0 < seconds * 1000) {
  const m = await p.evaluate(() => {
    const h = window.__herd, w = h.world, d = w.dogs[0], s = window.__shadow;
    Object.assign(s, { x: d.x, y: d.y, vx: d.vx, vy: d.vy, angle: d.angle, barkCd: d.barkCd, wantBark: false });
    h.botThink(w, s, 0.1, 'hard');
    return { x: s.mx, y: s.my, bark: s.wantBark, state: h.state };
  });
  if (m.state !== 'play') break;
  await set('ArrowLeft', m.x < -0.35); await set('ArrowRight', m.x > 0.35);
  await set('ArrowUp', m.y < -0.35); await set('ArrowDown', m.y > 0.35);
  if (m.bark) { await p.keyboard.press('Space'); barks++; }
  await p.waitForTimeout(100);
}
for (const k of [...held]) await set(k, false);
const r = await p.evaluate(() => { const w = window.__herd.world; const d = w.dogs[0]; return { time: Math.round(w.time), pen: w.pens[0].score, penned: d.penned, stolen: d.stolen, fps: Math.round(window.__herd.fps) }; });
console.log(`keyboard player, ${level}, real time: ${JSON.stringify(r)} barks ${barks} errors ${errors.length}`);
await b.close();
