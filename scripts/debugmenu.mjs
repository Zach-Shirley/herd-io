import { createRequire } from 'node:module';
const { chromium } = createRequire('C:/Users/Owner/AppData/Roaming/npm/')('playwright');
const b = await chromium.launch({ args: ['--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await p.goto('http://127.0.0.1:5452/'); await p.waitForSelector('#menu:not([hidden])');
await p.screenshot({ path: 'C:/Users/Owner/AppData/Local/Temp/claude/s/663475505146/scratchpad/menu.png' });
await p.click('#play-btn', { force: true }); await p.waitForTimeout(500); await p.keyboard.press('p'); await p.waitForTimeout(400);
console.log('paused text:', (await p.textContent('#paused')).replace(/\s+/g, ' ').trim());
await b.close();
