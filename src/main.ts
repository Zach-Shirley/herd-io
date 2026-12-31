import './style.css';
import { newAi, createWorld, step, standings, scorePens, LEVELS, MAPS, type MapId, ROUND_TIME, barkWait, learn, TRICKS, TRICK_AT, type Trick, SIZE, PEN_D, DOG_SPEED, type Level, type Mode, type World, type Event } from './sim';
import { botThink, pupsThink } from './bots';
import { Scene, drawDog, COAT_SWATCH } from './render';
import { isMuted, setMuted, sounds } from './audio';
import { ACHIEVEMENTS, loadProfile, saveProfile, unlockedCoats, unlockedCollars, whoGives } from './store';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const profile = loadProfile();

type State = 'menu' | 'play' | 'paused' | 'results';
let state: State = 'menu';
let world: World;
let lookCoat = profile.coat, lookCollar = profile.collar;
const canvas = $('c') as unknown as HTMLCanvasElement;
const g = canvas.getContext('2d', { alpha: false })!;
const scene = new Scene(g);
let W = 0, H = 0, dpr = 1;
const cam = { x: SIZE / 2, y: SIZE / 2, k: 0.6 };

/** Highest pixel density we are willing to draw at. Lowered on its own if frames run slow. */
let dprCap = 2;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  cam.k = Math.max(0.36, Math.min(1.5, Math.min(W, H) / 650));
}
window.addEventListener('resize', resize);
resize();

// ---------- round tracking ----------
interface Round { maxPen: number; maxRams: number; maxBark: number; wolves: number; stolen: number; penned: number; ramsPenned: number; start: number; moved: boolean; shownRaidHint: boolean; hintT: number }
let rt: Round;
const fresh = (): Round => ({ maxPen: 0, maxRams: 0, maxBark: 0, wolves: 0, stolen: 0, penned: 0, ramsPenned: 0, start: performance.now(), moved: false, shownRaidHint: false, hintT: 0 });
rt = fresh();
let newlyUnlocked: string[] = [];

function startWorld(level: Level, mode: Mode, demo = false) {
  world = createWorld({ level, mode, map: demo ? 'meadow' : profile.map, look: { coat: lookCoat, collar: lookCollar }, name: 'You', seed: demo ? 7 : undefined });
  rt = fresh();
  newlyUnlocked = [];
  lastFlock = null;
  if (!demo) { showOffer(); paintTricks(); }
}

// ---------- input ----------
const keys = new Set<string>();
let stickId = -1, stickX = 0, stickY = 0, stickVX = 0, stickVY = 0;
let mouseDown = false, mouseX = 0, mouseY = 0;
let barkQueued = false;
/** Test hook: lets the bot brain drive the player's dog. */
let autopilot = false;

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleMute(); return; }
  if (state === 'play' && (k === 'escape' || k === 'p')) { pause(); return; }
  if (state === 'paused' && (k === 'escape' || k === 'p')) { resume(); return; }
  if (state === 'play') {
    if (k === ' ' || k === 'b') { barkQueued = true; e.preventDefault(); }
    if (k === 'r' && e.shiftKey) restart();
    if (k === '1' || k === '2' || k === '3') pick(+k - 1);
    keys.add(k);
  } else if (state === 'results' && (k === 'enter' || k === 'r')) restart();
  else if (state === 'menu' && k === 'enter' && document.activeElement === document.body) start();
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('contextmenu', e => e.preventDefault());
function startStick(e: PointerEvent) {
  stickId = e.pointerId; stickX = e.clientX; stickY = e.clientY; stickVX = stickVY = 0;
  const s = $('stick'); s.hidden = false; s.style.left = `${stickX}px`; s.style.top = `${stickY}px`;
  (s.firstElementChild as HTMLElement).style.transform = 'translate(0,0)';
}
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  if (e.pointerType === 'mouse') {
    if (e.button === 2) { barkQueued = true; return; }
    mouseDown = true; mouseX = e.clientX; mouseY = e.clientY;
  } else if (stickId < 0) startStick(e);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { mouseX = e.clientX; mouseY = e.clientY; return; }
  if (e.pointerId !== stickId) return;
  let dx = e.clientX - stickX, dy = e.clientY - stickY;
  const m = Math.hypot(dx, dy), R = 48;
  if (m > R * 1.9) { stickX += (dx / m) * (m - R * 1.9); stickY += (dy / m) * (m - R * 1.9); dx = e.clientX - stickX; dy = e.clientY - stickY; const s = $('stick'); s.style.left = `${stickX}px`; s.style.top = `${stickY}px`; }
  const mm = Math.hypot(dx, dy) || 1;
  const f = Math.min(1, mm / R);
  stickVX = (dx / mm) * f; stickVY = (dy / mm) * f;
  ($('stick').firstElementChild as HTMLElement).style.transform = `translate(${stickVX * 34}px,${stickVY * 34}px)`;
});
const endPointer = (e: PointerEvent) => {
  if (e.pointerType === 'mouse') { mouseDown = false; return; }
  if (e.pointerId === stickId) { stickId = -1; stickVX = stickVY = 0; $('stick').hidden = true; }
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
$('bark').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); barkQueued = true; });

function playerVector(): [number, number] {
  let x = 0, y = 0;
  if (keys.has('arrowleft') || keys.has('a')) x -= 1;
  if (keys.has('arrowright') || keys.has('d')) x += 1;
  if (keys.has('arrowup') || keys.has('w')) y -= 1;
  if (keys.has('arrowdown') || keys.has('s')) y += 1;
  if (x || y) { const m = Math.hypot(x, y); return [x / m, y / m]; }
  if (stickId >= 0) return [stickVX, stickVY];
  if (mouseDown) {
    const dx = mouseX - W / 2, dy = mouseY - H / 2;
    const m = Math.hypot(dx, dy);
    if (m > 14) { const f = Math.min(1, m / 90); return [(dx / m) * f, (dy / m) * f]; }
  }
  return [0, 0];
}

// ---------- screens ----------
const overlays = ['menu', 'wardrobe', 'trophies', 'paused', 'results'];
function show(id: string | null) { for (const o of overlays) $(o).hidden = o !== id; }
const LEVEL_KEYS: Level[] = ['easy', 'normal', 'hard'];

/** Best result for a setting. Older saves kept one per level, which was the Meadow. */
function bestOf(mode: Mode, level: Level, map: MapId): number {
  return profile.best[`${mode}-${level}-${map}`] ?? (map === 'meadow' ? profile.best[`${mode}-${level}`] : undefined) ?? 0;
}

function segments() {
  $('level-seg').replaceChildren(...LEVEL_KEYS.map(l => {
    const b = document.createElement('button');
    b.innerHTML = `${LEVELS[l].name}<small>${LEVELS[l].bots} dogs</small>`;
    b.setAttribute('aria-pressed', String(profile.level === l));
    b.addEventListener('click', () => { profile.level = l; saveProfile(profile); segments(); });
    return b;
  }));
  $('mode-seg').replaceChildren(...(['timed', 'endless'] as Mode[]).map(m => {
    const b = document.createElement('button');
    b.textContent = m === 'timed' ? 'Timed · 3:00' : 'Endless';
    b.setAttribute('aria-pressed', String(profile.mode === m));
    b.addEventListener('click', () => { profile.mode = m; saveProfile(profile); segments(); });
    return b;
  }));
  $('map-seg').replaceChildren(...(Object.keys(MAPS) as MapId[]).map(m => {
    const b = document.createElement('button');
    b.textContent = MAPS[m].name;
    b.setAttribute('aria-pressed', String(profile.map === m));
    b.addEventListener('click', () => { profile.map = m; saveProfile(profile); segments(); });
    return b;
  }));
  const best = bestOf(profile.mode, profile.level, profile.map);
  $('best').textContent = best ? (profile.mode === 'timed' ? `Best score here: ${best} sheep` : `Best peak here: ${best} sheep`) : '';
  $('trophy-count').textContent = `${Object.keys(profile.unlocked).length}/${ACHIEVEMENTS.length}`;
}

/** Leaving a round early (Menu or Restart) still keeps the sheep penned and, in Endless, the best peak. */
function bankRound() {
  if (state !== 'play' && state !== 'paused') return;
  scorePens(world);
  checkLive();
  profile.totalPenned += world.dogs[0].penned;
  if (world.mode === 'endless' && rt.maxPen > bestOf(world.mode, world.level, world.map)) profile.best[`${world.mode}-${world.level}-${world.map}`] = rt.maxPen;
  saveProfile(profile);
}

function toMenu() {
  bankRound();
  state = 'menu';
  startWorld('easy', 'endless', true);
  show('menu');
  $('hud').hidden = true;
  segments();
}

function start() {
  startWorld(profile.level, profile.mode);
  state = 'play';
  show(null);
  $('hud').hidden = false;
  $('stick').hidden = true;
  keys.clear();
  const p = world.dogs[0];
  cam.x = p.x; cam.y = p.y;
  profile.coat = lookCoat; profile.collar = lookCollar;
  saveProfile(profile);
  $('night').classList.remove('on');
  hudTimer = 0;
}
function restart() { bankRound(); start(); }

function pause() { if (state !== 'play') return; state = 'paused'; show('paused'); stickId = -1; mouseDown = false; $('stick').hidden = true; }
function resume() { if (state !== 'paused') return; state = 'play'; show(null); }

$('play-btn').addEventListener('click', start);
$('again-btn').addEventListener('click', restart);
$('menu-btn').addEventListener('click', toMenu);
$('pause-btn').addEventListener('click', pause);
$('resume-btn').addEventListener('click', resume);
$('restart-btn').addEventListener('click', restart);
$('quit-btn').addEventListener('click', toMenu);
$('finish-btn').addEventListener('click', () => finish());
$('dog-btn').addEventListener('click', () => { show('wardrobe'); wardrobe(); });
$('trophy-btn').addEventListener('click', () => { show('trophies'); trophies(); });
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { profile.coat = lookCoat; profile.collar = lookCollar; saveProfile(profile); world.dogs[0].look = { coat: lookCoat, collar: lookCollar }; show('menu'); segments(); }));
const muteBtn = $('mute-btn');
function toggleMute() { setMuted(!isMuted()); showMute(); }
function showMute() { muteBtn.setAttribute('aria-pressed', String(isMuted())); muteBtn.setAttribute('aria-label', isMuted() ? 'Unmute' : 'Mute'); }
muteBtn.addEventListener('click', toggleMute);
showMute();
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
// on a computer, a round pauses when the window loses focus or the cursor leaves it (say, onto another monitor)
const hasMouse = matchMedia('(any-pointer: fine)').matches;
const pauseAway = () => { if (hasMouse) pause(); };
window.addEventListener('blur', pauseAway);
// the cursor leaving pauses only after a full second outside (brushing the window edge or tab bar doesn't), and never while steering by keyboard
let awayT = 0;
const stopAway = () => { window.clearTimeout(awayT); awayT = 0; };
const keySteer = () => ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'].some(k => keys.has(k));
document.documentElement.addEventListener('mouseleave', () => { stopAway(); if (hasMouse && !keySteer()) awayT = window.setTimeout(() => { awayT = 0; if (!keySteer()) pauseAway(); }, 1000); });
document.documentElement.addEventListener('mouseenter', (e) => { stopAway(); if (e.buttons === 0) mouseDown = false; });
window.addEventListener('mousemove', (e) => { if (awayT && e.clientX >= 0 && e.clientY >= 0 && e.clientX < innerWidth && e.clientY < innerHeight) stopAway(); });
window.addEventListener('blur', stopAway);
// full screen: a button on the menu and pause card where the browser allows it; leaving full screen pauses
const fsBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.fs-btn'));
const paintFs = () => { for (const b of fsBtns) { b.hidden = !document.fullscreenEnabled; b.textContent = document.fullscreenElement ? '⛶ Leave full screen' : '⛶ Full screen'; } };
for (const b of fsBtns) b.onclick = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); b.blur(); };
document.addEventListener('fullscreenchange', () => { paintFs(); if (!document.fullscreenElement) pause(); });
paintFs();

function wardrobe() {
  const have = new Set([...unlockedCoats(profile), ...unlockedCollars(profile)]);
  const make = (host: string, ids: string[], pick: (id: string) => void, current: string, swatch: (id: string) => string) => {
    $(host).replaceChildren(...ids.map(id => {
      const b = document.createElement('button');
      const ok = have.has(id);
      b.className = ok ? '' : 'locked';
      b.setAttribute('aria-pressed', String(id === current));
      b.innerHTML = `<span class="sw" style="background:${swatch(id)}"></span>${id}${ok ? '' : ' 🔒'}`;
      b.addEventListener('click', () => {
        if (ok) { pick(id); wardrobe(); return; }
        const a = whoGives(id);
        $('lock-note').textContent = a ? `Unlock: ${a.name}. ${a.desc}` : '';
      });
      return b;
    }));
  };
  const coats = ['border', 'rust', 'snow', 'ember', 'moss', 'midnight', 'aurora'];
  const collars = ['plain', 'red', 'gold', 'neon', 'star', 'crown'];
  make('coats', coats, id => { lookCoat = id; }, lookCoat, id => COAT_SWATCH(id).body);
  make('collars', collars, id => { lookCollar = id; }, lookCollar, id => ({ plain: '#6fd36a', red: '#e53a4b', gold: '#ffc93c', neon: '#37ffa0', star: '#8ad2ff', crown: '#ffc93c' } as Record<string, string>)[id]);
  $('lock-note').textContent = '';
  const pc = $('preview') as unknown as HTMLCanvasElement;
  const pg = pc.getContext('2d')!;
  pg.clearRect(0, 0, pc.width, pc.height);
  drawDog(pg, 112, 82, -0.35, { coat: lookCoat, collar: lookCollar }, 120, 0, 3.1);
}

function trophies() {
  $('trophy-list').replaceChildren(...ACHIEVEMENTS.map(a => {
    const li = document.createElement('li');
    const done = !!profile.unlocked[a.id];
    li.className = done ? 'done' : '';
    const reward = a.coat ? `${a.coat} coat` : a.collar ? `${a.collar} collar` : 'badge';
    li.innerHTML = `<i>${done ? '🏆' : '🔒'}</i><div><b>${a.name}</b><span>${a.desc}</span></div><em>${reward}</em>`;
    return li;
  }));
}

// ---------- achievements ----------
let toastTimer = 0;
const toastQueue: string[] = [];
function toast(text: string) { toastQueue.push(text); if (!toastTimer) nextToast(); }
function nextToast() {
  const t = toastQueue.shift();
  const el = $('toast');
  if (!t) { el.classList.remove('on'); toastTimer = 0; return; }
  el.textContent = t; el.classList.add('on');
  toastTimer = window.setTimeout(nextToast, 2800);
}
function unlock(id: string) {
  if (profile.unlocked[id]) return;
  profile.unlocked[id] = Date.now();
  newlyUnlocked.push(id);
  const a = ACHIEVEMENTS.find(x => x.id === id)!;
  toast(`🏆 ${a.name}${a.coat ? ` — ${a.coat} coat unlocked` : a.collar ? ` — ${a.collar} collar unlocked` : ''}`);
  sounds.unlock();
  saveProfile(profile);
}
function checkLive() {
  const d = world.dogs[0];
  const pen = world.pens[0];
  rt.maxPen = Math.max(rt.maxPen, pen.count);
  let rams = 0;
  for (let i = 0; i < world.n; i++) if (world.alive[i] && world.owner[i] === 0 && world.kind[i] === 1) rams++;
  rt.maxRams = Math.max(rt.maxRams, rams);
  rt.penned = d.penned; rt.stolen = d.stolen; rt.wolves = d.wolves;
  if (d.penned >= 1) unlock('first_flock');
  if (rt.maxPen >= 10) unlock('ten_pen');
  if (rt.maxPen >= 25) unlock('big_fold');
  if (rt.stolen >= 5) unlock('raider');
  if (rt.wolves >= 3) unlock('night_watch');
  if (rt.maxBark >= 25) unlock('stampede');
  if (rt.maxRams >= 3) unlock('ram_wrangler');
  if (profile.totalPenned + d.penned >= 500) unlock('shepherd');
  if (world.mode === 'endless' && world.time >= 600) unlock('endless10');
}

// ---------- tricks ----------
/** Three cards wait on screen, without stopping the game, until one is picked. */
function showOffer() {
  const box = $('offer'), offer = world.dogs[0].offer;
  box.hidden = !offer;
  $('hint').classList.toggle('away', !!offer);
  if (!offer) { box.replaceChildren(); return; }
  const mouse = matchMedia('(hover: hover)').matches;
  box.replaceChildren(...offer.map((t: Trick, i) => {
    const b = document.createElement('button'), T = TRICKS[t], n = world.dogs[0].tricks[t];
    b.innerHTML = `<i>${T.icon}</i><span><b>${mouse ? `<u>${i + 1}</u>` : ''}${T.name}${n ? ' 2' : ''}</b><small>${n && t === 'pup' ? 'A second pup joins in' : T.tell}</small></span>`;
    b.addEventListener('click', () => pick(i));
    // a drag that happens to start on a card still steers; only a tap picks
    let downX = 0, downY = 0;
    b.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || state !== 'play') return;
      downX = e.clientX; downY = e.clientY;
      if (stickId < 0) { startStick(e); canvas.setPointerCapture(e.pointerId); }
    });
    // a tap while the other thumb steers never becomes a click, so take the finger lifting off the card itself
    b.addEventListener('touchend', e => {
      if (e.cancelable) e.preventDefault();
      const f = e.changedTouches[0];
      if (Math.hypot(f.clientX - downX, f.clientY - downY) < 24) pick(i);
    }, { passive: false });
    return b;
  }));
}
function pick(i: number) {
  const d = world.dogs[0], t = d.offer?.[i];
  if (state !== 'play' || !t) return;
  learn(world, d, t);
  showOffer();
  paintTricks();
}
/** The tricks you know, and how many sheep the next one takes. */
function paintTricks() {
  const d = world.dogs[0], next = TRICK_AT[d.rung];
  $('tricks').innerHTML = (Object.keys(TRICKS) as Trick[]).filter(t => d.tricks[t]).map(t => `<i title="${TRICKS[t].name}">${TRICKS[t].icon}${d.tricks[t] > 1 ? '<sub>2</sub>' : ''}</i>`).join('') + (d.offer ? '' : next ? `<span>New trick at ${next}</span>` : '');
}

// ---------- events ----------
let combo = 0, comboT = 0;
// Sheep a pup walks home while you are busy elsewhere: counted, then told in one line.
let fetched = 0, fetchedT = 0;
function pupNews(i: number) {
  const p = world.dogs[0], x = world.x[i], y = world.y[i];
  if (Math.hypot(p.x - x, p.y - y) < 320 || !world.pups.some(q => Math.hypot(q.x - x, q.y - y) < 260)) return;
  fetched++; fetchedT = 1.6;
}
function pupTick(dt: number) {
  if (world.time < 1) fetched = 0; // nothing carries over from the last round
  if (!fetched || (fetchedT -= dt) > 0) return;
  toast(`🐕 Your pup brought ${fetched === 1 ? 'a sheep' : fetched + ' sheep'} home!`);
  fetched = 0;
}
function handle(e: Event) {
  const p = world.dogs[0];
  switch (e.t) {
    case 'enter':
      if (e.pen === 0) { scene.floaters.push({ x: world.x[e.sheep], y: world.y[e.sheep], at: performance.now(), txt: world.kind[e.sheep] === 1 ? '+3' : '+1', col: '#ffe27a' }); combo = comboT > 0 ? combo + 1 : 0; comboT = 1.2; sounds.penned(combo); if (e.stolen) toast('Stolen from a rival! 🐑'); pupNews(e.sheep); }
      break;
    case 'leave': if (e.pen === 0) { sounds.lost(); scene.floaters.push({ x: world.x[e.sheep], y: world.y[e.sheep], at: performance.now(), txt: '-1', col: '#ff8a7a' }); } break;
    case 'bark': {
      const d = world.dogs[e.dog];
      if (e.dog === 0) { sounds.bark(); rt.maxBark = Math.max(rt.maxBark, e.near); }
      else if ((d.x - p.x) ** 2 + (d.y - p.y) ** 2 < 500 * 500) sounds.bark();
      break;
    }
    case 'offer': sounds.unlock(); showOffer(); paintTricks(); break;
    case 'learn': if (e.dog === 0) toast(`${TRICKS[e.trick].icon} ${TRICKS[e.trick].name}: ${TRICKS[e.trick].tell.toLowerCase()}`); break;
    case 'wolf': if (e.dog === 0) toast('Wolf chased off!'); break;
    case 'night': $('night').classList.toggle('on', e.on); if (e.on) { sounds.howl(); sounds.night(); } else toast('Dawn. The wolves are gone.'); break;
    case 'eaten': break;
    case 'end': if (world.mode === 'timed') finish(true); break;
  }
}

// ---------- results ----------
function finish(timedEnd = false) {
  if (state !== 'play' && state !== 'paused') return;
  state = 'results';
  scorePens(world);
  checkLive();
  const st = standings(world);
  const rank = st.findIndex(s => s.dog.isPlayer) + 1;
  const me = world.dogs[0];
  const mine = world.pens[0].score;
  profile.rounds++;
  profile.totalPenned += me.penned;
  if (world.mode === 'timed' && timedEnd) {
    if (rank === 1) { profile.wins++; unlock('round_win'); if (world.level === 'hard') unlock('hard_win'); }
  }
  if (profile.rounds >= 10) unlock('veteran');
  const key = `${world.mode}-${world.level}-${world.map}`;
  const value = world.mode === 'timed' ? mine : rt.maxPen;
  if (value > bestOf(world.mode, world.level, world.map)) profile.best[key] = value;
  saveProfile(profile);
  if (rank === 1 && world.mode === 'timed') sounds.win(); else sounds.end();

  $('res-title').textContent = world.mode === 'timed' ? (rank === 1 ? 'You won!' : `You finished ${ordinal(rank)}`) : 'Round ended';
  $('res-sub').textContent = `${LEVELS[world.level].name} · ${world.mode === 'endless' ? 'Endless' : 'Timed'} · ${MAPS[world.map].name} · ${world.dogs.length - 1} rival dogs · ${mine} sheep in your pen`;
  const rows: string[] = [];
  const top = st.slice(0, 8);
  top.forEach((s, i) => rows.push(`<li class="${s.dog.isPlayer ? 'me' : ''}"><b>${i + 1}</b><span>${s.dog.name}</span><b>${s.score}</b></li>`));
  if (rank > 8) rows.push(`<li class="me"><b>${rank}</b><span>You</span><b>${mine}</b></li>`);
  $('res-board').innerHTML = rows.join('');
  $('res-stats').innerHTML = `<div><b>${me.penned}</b>sheep penned</div><div><b>${me.stolen}</b>stolen</div><div><b>${me.wolves}</b>wolves scared</div>`;
  // Winning on Easy points the way on, until Normal has been played here.
  const next = rank === 1 && timedEnd && world.level === 'easy' && !bestOf('timed', 'normal', world.map);
  $('res-next').textContent = next ? `Ready for more? Try Normal: ${LEVELS.normal.bots} faster dogs.` : '';
  $('res-unlocks').textContent = newlyUnlocked.length ? `Unlocked: ${newlyUnlocked.map(id => ACHIEVEMENTS.find(a => a.id === id)!.name).join(', ')}` : '';
  $('hud').hidden = true;
  show('results');
}
const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] ?? 'th'}`;

// ---------- hud ----------
let hudTimer = 0;
let lastFlock: { x: number; y: number } | null = null;
const mini = $('mini') as unknown as HTMLCanvasElement;
const mg = mini.getContext('2d')!;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function updateHud() {
  const w = world;
  scorePens(w);
  $('clock').textContent = w.mode === 'timed' ? fmt(Math.max(0, w.duration - w.time)) : fmt(w.time);
  $('mine').textContent = String(w.pens[0].score);
  const st = standings(w);
  const rank = st.findIndex(s => s.dog.isPlayer);
  const rows = st.slice(0, 5).map((s, i) => `<li class="${s.dog.isPlayer ? 'me' : ''}"><b>${i + 1}</b><span>${s.dog.isPlayer ? 'You' : s.dog.name}</span><em>${s.score}</em></li>`);
  if (rank >= 5) rows.push(`<li class="gap">⋮</li><li class="me"><b>${rank + 1}</b><span>You</span><em>${st[rank].score}</em></li>`);
  $('lb').innerHTML = rows.join('');
  // nearest loose flock, for the guide arrow
  const p = w.dogs[0];
  let best = -1, bd = 1e12;
  for (let i = 0; i < w.n; i++) {
    if (!w.alive[i] || w.owner[i] >= 0) continue;
    const d = (w.x[i] - p.x) ** 2 + (w.y[i] - p.y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  lastFlock = best >= 0 ? { x: w.x[best], y: w.y[best] } : null;
  // hints
  const hint = $('hint');
  let text = '';
  if (!profile.seenHints.steer && !rt.moved) text = matchMedia('(hover: hover) and (pointer: fine)').matches ? 'WASD, arrow keys or hold the mouse to steer your dog.' : 'Drag to steer your dog.';
  else if (!profile.unlocked.first_flock && w.time < 80) text = 'Sheep run from you. Get behind a flock and push it into your pen. White arrow: sheep. Yellow arrow: your pen.';
  else if (!profile.seenHints.raid && w.time > 40) text = 'Raid: run through a rival gate, go to the back wall and bark. Their sheep spill out.';
  if (text !== hint.textContent) hint.textContent = text;
  if (rt.moved) profile.seenHints.steer = true;
  if (text && !p.offer) rt.hintT += 0.2; else if (!text) rt.hintT = 0;   // a tip hidden behind the trick cards hasn't been seen yet
  if (profile.unlocked.first_flock && !profile.seenHints.raid && w.time > 52 && rt.hintT > 8) { profile.seenHints.raid = true; saveProfile(profile); }
  // bark cooldown ring
  const cd = Math.max(0, p.barkCd) / barkWait(p);
  ($('bark') as HTMLElement).style.setProperty('--cd', `${cd * 360}deg`);
  checkLive();
}

function drawMini() {
  const w = world;
  const S = mini.width;
  const f = S / SIZE;
  mg.clearRect(0, 0, S, S);
  mg.fillStyle = '#1f4a2b';
  mg.fillRect(0, 0, S, S);
  for (const pen of w.pens) {
    mg.fillStyle = pen.id === 0 ? '#ffe27a' : `hsl(${w.dogs[pen.id].hue} 60% 55%)`;
    const s = pen.id === 0 ? 7 : 5;
    mg.fillRect(pen.x * f - s / 2, pen.y * f - s / 2, s, s);
  }
  mg.fillStyle = '#fff';
  for (let i = 0; i < w.n; i++) if (w.alive[i] && w.owner[i] < 0) mg.fillRect(w.x[i] * f, w.y[i] * f, 1.5, 1.5);
  mg.fillStyle = '#ff5a5a';
  for (const wf of w.wolves) mg.fillRect(wf.x * f - 2, wf.y * f - 2, 4, 4);
  const p = w.dogs[0];
  mg.fillStyle = '#ffe27a';
  for (const q of w.pups) { mg.beginPath(); mg.arc(q.x * f, q.y * f, 3, 0, 6.283); mg.fill(); }
  mg.strokeStyle = '#fff'; mg.lineWidth = 2;
  mg.beginPath(); mg.arc(p.x * f, p.y * f, 4, 0, 6.283); mg.stroke();
  mg.strokeStyle = '#ffffff66'; mg.lineWidth = 1;
  mg.strokeRect((cam.x - W / 2 / cam.k) * f, (cam.y - H / 2 / cam.k) * f, (W / cam.k) * f, (H / cam.k) * f);
}

function arrow(tx: number, ty: number, color: string) {
  const sx = W / 2 + (tx - cam.x) * cam.k, sy = H / 2 + (ty - cam.y) * cam.k;
  const m = 46;
  if (sx > m && sx < W - m && sy > m + 20 && sy < H - m - 40) return;
  const a = Math.atan2(sy - H / 2, sx - W / 2);
  // clamp onto the screen edge along the line from the centre
  const ex = Math.cos(a), ey = Math.sin(a);
  const t = Math.min((W / 2 - m) / Math.abs(ex || 1e-6), (H / 2 - m - 30) / Math.abs(ey || 1e-6));
  const x = W / 2 + ex * t, y = H / 2 + ey * t;
  g.save();
  g.translate(x * dpr, y * dpr); g.rotate(a); g.scale(dpr, dpr);
  g.fillStyle = color; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(14, 0); g.lineTo(-9, -11); g.lineTo(-4, 0); g.lineTo(-9, 11); g.closePath(); g.stroke(); g.fill();
  g.restore();
}

// ---------- main loop ----------
let slowT = 0;
let lastT = performance.now();
let lastDraw = 0;
let fpsAcc = 0, fpsN = 0;
(window as unknown as Record<string, unknown>).__herd = {
  get world() { return world; }, get state() { return state; }, get fps() { return fpsN ? 1000 / (fpsAcc / fpsN) : 0; },
  start, finish, profile, cam, scene, botThink, step,
  set autopilot(v: boolean) { autopilot = v; },
  newAi,
  /** Runs the simulation ahead without drawing, as if `seconds` had passed. */
  skip(seconds: number) {
    for (let t = 0; t < seconds * 60 && state === 'play'; t++) {
      for (let i = 0; i < world.dogs.length; i++) if (i > 0 || autopilot) botThink(world, world.dogs[i], 1 / 60);
      pupsThink(world, 1 / 60);
      step(world, 1 / 60);
      for (const e of world.events) handle(e);
      world.events.length = 0;
    }
    updateHud();
  }, draw: () => scene.draw(world, cam, W, H, dpr, performance.now(), true),
};

function frame(now: number) {
  requestAnimationFrame(frame);
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 0.1) dt = 0.1;
  fpsAcc += dt * 1000; fpsN++;
  if (fpsN > 120) { fpsAcc *= 0.5; fpsN = 60; }
  // Slow for a couple of seconds while playing: draw fewer pixels.
  if (state === 'play' && !document.hidden) {
    slowT = dt > 0.024 ? slowT + dt : Math.max(0, slowT - dt * 2);
    if (slowT > 2 && dprCap > 1) { dprCap = Math.max(1, dpr - 0.25); slowT = 0; resize(); }
  }
  const sdt = Math.min(dt, 1 / 30);

  if (state === 'play') {
    const p = world.dogs[0];
    if (autopilot) { p.speed = 1; botThink(world, p, sdt); rt.moved = true; } else {
      const [vx, vy] = playerVector();
      if (vx || vy) rt.moved = true;
      p.mx = vx; p.my = vy;
    }
    if (barkQueued) { p.wantBark = true; barkQueued = false; }
    for (let i = 1; i < world.dogs.length; i++) botThink(world, world.dogs[i], sdt);
    pupsThink(world, sdt);
    step(world, sdt);
    for (const e of world.events) handle(e);
    world.events.length = 0;
    comboT -= sdt; pupTick(sdt);
    hudTimer -= sdt;
    if (hudTimer <= 0) { hudTimer = 0.2; if (state === 'play') updateHud(); }
    if (world.time % 30 < sdt) sounds.tick();
  } else if (state === 'menu') {
    for (const d of world.dogs) botThink(world, d, sdt);
    step(world, sdt);
    world.events.length = 0;
  }

  // camera
  const p = world.dogs[0];
  const f = Math.min(1, sdt * 7);
  cam.x += (p.x - cam.x) * f; cam.y += (p.y - cam.y) * f;
  if (now - lastDraw < 0) return;
  lastDraw = now;
  scene.draw(world, cam, W, H, dpr, now, state !== 'menu');
  if (state === 'play') {
    const mine = world.pens[0];
    arrow(mine.x + mine.ux * PEN_D / 2, mine.y + mine.uy * PEN_D / 2, '#ffe27a');
    if (lastFlock && !profile.unlocked.first_flock) arrow(lastFlock.x, lastFlock.y, '#ffffff');
    if (Math.floor(now / 100) !== Math.floor((now - dt * 1000) / 100)) drawMini();
    // sheep bleating when the player is near a panic
    if (world.tick % 20 === 0) {
      let near = 0;
      for (let i = 0; i < world.n; i += 3) if (world.panic[i] > 0.6 && (world.x[i] - p.x) ** 2 + (world.y[i] - p.y) ** 2 < 300 * 300) near++;
      if (near > 3) sounds.bleat();
    }
  }
}
void DOG_SPEED; void ROUND_TIME;

toMenu();
requestAnimationFrame(frame);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
