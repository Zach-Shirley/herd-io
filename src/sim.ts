// Herd.io simulation. Pure: no DOM, so it also runs headless for balance tests.
// World units: a sheep is 14 across, a dog 20, a pen 240 x 190, the pasture 3200 square.

export type Rng = () => number;
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SIZE = 2600;
export const CENTER = SIZE / 2;
export const PEN_W = 240, PEN_D = 190, GATE = 120, GATE_VISUAL = 120;
export const SHEEP_R = 7, DOG_R = 10;
export const BASE_SCARE = 190, BARK_SCARE = 440, BARK_TIME = 0.45, BARK_COOLDOWN = 3;
export const DOG_SPEED = 235;
const CELL = 80;
const GRID = Math.ceil(SIZE / CELL);

export type Level = 'easy' | 'normal' | 'hard';
export type Mode = 'timed' | 'endless';
export type MapId = 'meadow' | 'hedges' | 'ring';
export const MAPS: Record<MapId, { name: string; blurb: string }> = {
  meadow: { name: 'Meadow', blurb: 'Open grass' },
  hedges: { name: 'Hedgerows', blurb: 'Hedges to steer round' },
  ring: { name: 'Stone ring', blurb: 'Walls and narrow gaps' },
};
export const LEVELS: Record<Level, { bots: number; speed: number; retarget: number; aim: number; raid: number; bark: number; wolf: number; guard: number; lazy: number; name: string }> = {
  easy: { name: 'Easy', bots: 20, speed: 0.6, retarget: 2.0, aim: 130, raid: 0, bark: 0.1, wolf: 0.25, guard: 0.15, lazy: 0.5 },
  normal: { name: 'Normal', bots: 30, speed: 0.8, retarget: 0.8, aim: 45, raid: 0.15, bark: 0.5, wolf: 0.6, guard: 0.5, lazy: 0.25 },
  hard: { name: 'Hard', bots: 40, speed: 1, retarget: 0.3, aim: 8, raid: 0.4, bark: 0.9, wolf: 0.95, guard: 0.9, lazy: 0 },
};
export const ROUND_TIME = 180;

/** Tricks: pick one of three each time your pen first holds this many sheep. Rivals (not on Easy) learn one step later. */
export type Trick = 'pup' | 'paws' | 'bark' | 'clover' | 'gate';
export const TRICKS: Record<Trick, { icon: string; name: string; tell: string; max: number }> = {
  pup: { icon: '🐕', name: 'Helper pup', tell: 'A pup leads sheep home for you', max: 2 },
  paws: { icon: '🐾', name: 'Fast paws', tell: 'You run faster', max: 2 },
  bark: { icon: '📣', name: 'Big bark', tell: 'Scares further, ready sooner', max: 2 },
  clover: { icon: '🍀', name: 'Clover', tell: 'Sheep near your pen wander in', max: 2 },
  gate: { icon: '🔒', name: 'Strong gate', tell: 'Raiders scare your sheep less', max: 1 },
};
export const TRICK_AT = [4, 18, 32, 48, 70];
const TRICK_IDS = Object.keys(TRICKS) as Trick[];
const CLOVER_R = 400;

export interface Look { coat: string; collar: string }
export interface Dog {
  id: number;
  name: string;
  hue: number;
  look: Look;
  x: number; y: number; vx: number; vy: number;
  angle: number;
  pen: number;
  isPlayer: boolean;
  /** Desired movement, each -1..1 (length up to 1). */
  mx: number; my: number;
  wantBark: boolean;
  barkT: number;
  barkCd: number;
  speed: number;
  stolen: number;
  penned: number;
  wolves: number;
  tricks: Record<Trick, number>;
  /** Three tricks waiting for the player to pick one. */
  offer: Trick[] | null;
  /** How many steps of TRICK_AT this dog has used. */
  rung: number;
  ai: Ai;
}
export interface Ai {
  t: number;
  tx: number; ty: number;
  mode: 'gather' | 'raid' | 'idle' | 'chase' | 'guard' | 'lead' | 'praise';
  stage: number;
  raidPen: number;
  stuckT: number;
  lx: number; ly: number;
  escape: number;
  /** Sheep this dog has given up on for now (index to time until which it is ignored). */
  ban: Map<number, number>;
  fx: number; fy: number; fDist: number; fT: number;
  cool: number;
  escAngle: number;
  stuck: number;
  side: number;
  /** The sheep a pup is leading home. */
  line: number[];
}
export interface Pen {
  id: number;
  x: number; y: number;
  /** Unit vector pointing out through the gate. */
  ux: number; uy: number;
  walls: [number, number, number, number][];
  score: number;
  count: number;
}
export interface Wolf {
  x: number; y: number; vx: number; vy: number;
  state: 'hunt' | 'flee' | 'eat' | 'leave';
  t: number;
  target: number;
}
export type Event =
  | { t: 'enter'; pen: number; sheep: number; stolen: boolean }
  | { t: 'leave'; pen: number; sheep: number }
  | { t: 'bark'; dog: number; near: number }
  | { t: 'eaten'; sheep: number }
  | { t: 'wolf'; dog: number }
  | { t: 'offer' }
  | { t: 'learn'; dog: number; trick: Trick }
  | { t: 'night'; on: boolean }
  | { t: 'end' };

export interface World {
  rng: Rng;
  level: Level;
  mode: Mode;
  time: number;
  duration: number;
  over: boolean;
  n: number;
  x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array; panic: Float32Array;
  kind: Uint8Array; // 0 sheep, 1 ram
  alive: Uint8Array;
  owner: Int16Array; // pen the sheep stands in, or -1
  prevPen: Int16Array;
  prevT: Float32Array;
  enterT: Float32Array;
  lastIn: Int16Array;
  respawn: Float32Array;
  dogs: Dog[];
  /** Helper pups. Each works for the dog whose pen it carries, and is not in the standings. */
  pups: Dog[];
  pens: Pen[];
  /** Loose walls and hedges that block sheep, dogs and wolves: x1, y1, x2, y2. */
  walls: [number, number, number, number][];
  map: MapId;
  wolves: Wolf[];
  night: boolean;
  dark: number;
  nights: number;
  events: Event[];
  head: Int32Array; next: Int32Array;
  tick: number;
}

export const weight = (w: World, i: number) => (w.kind[i] ? 3 : 1);

// ---- the hills: only used to nudge loose sheep downhill, and drawn by the renderer ----
export function heightAt(x: number, y: number): number {
  return Math.sin(x * 0.0023 + 1.3) * Math.cos(y * 0.0027) + 0.5 * Math.sin((x * 0.7 + y) * 0.004 + 2) + 0.35 * Math.cos(x * 0.0071 - y * 0.0053);
}
function slope(x: number, y: number, out: number[]) {
  const a = x * 0.0023 + 1.3, b = y * 0.0027, c = (x * 0.7 + y) * 0.004 + 2, d = x * 0.0071 - y * 0.0053;
  out[0] = Math.cos(a) * 0.0023 * Math.cos(b) + 0.5 * Math.cos(c) * 0.0028 - 0.35 * Math.sin(d) * 0.0071;
  out[1] = -Math.sin(a) * Math.sin(b) * 0.0027 + 0.5 * Math.cos(c) * 0.004 + 0.35 * Math.sin(d) * 0.0053;
}

const NAMES = ['Biscuit', 'Pip', 'Juniper', 'Moss', 'Tansy', 'Rook', 'Bramble', 'Clover', 'Nettle', 'Sorrel', 'Fennel', 'Hazel', 'Ember', 'Wren', 'Thistle', 'Maple',
  'Bracken', 'Skye', 'Pebble', 'Dash', 'Flint', 'Sage', 'Rusty', 'Mabel', 'Ziggy', 'Olive', 'Gus', 'Poppy', 'Tuck', 'Lark', 'Basil', 'Nutmeg', 'Dot', 'Ash', 'Briar', 'Cobb', 'Dill', 'Fig', 'Gorse', 'Heath'];
export const COATS = ['border', 'rust', 'snow', 'ember', 'moss', 'midnight', 'aurora'];
export const COLLARS = ['plain', 'red', 'gold', 'neon', 'star', 'crown'];

function penWalls(x: number, y: number, ux: number, uy: number): [number, number, number, number][] {
  const vx = -uy, vy = ux;
  const P = (u: number, v: number): [number, number] => [x + ux * u + vx * v, y + uy * u + vy * v];
  const hu = PEN_D / 2, hv = PEN_W / 2, g = GATE / 2;
  const seg = (a: [number, number], b: [number, number]): [number, number, number, number] => [a[0], a[1], b[0], b[1]];
  return [
    seg(P(-hu, -hv), P(-hu, hv)), seg(P(-hu, -hv), P(hu, -hv)), seg(P(-hu, hv), P(hu, hv)),
    seg(P(hu, -hv), P(hu, -g)), seg(P(hu, g), P(hu, hv)),
  ];
}

/** Pen slots on three rings round the middle, gates facing in. */
export function penLayout(n: number, rng: Rng): { x: number; y: number }[] {
  const rings = [{ r: 560, cap: 11 }, { r: 860, cap: 18 }, { r: 1120, cap: 23 }];
  const take = [Math.min(11, Math.ceil(n * 0.22)), 0, 0];
  take[1] = Math.min(18, Math.ceil(n * 0.36));
  take[2] = n - take[0] - take[1];
  if (take[2] > 23) { take[1] += take[2] - 23; take[2] = 23; }
  const out: { x: number; y: number }[] = [];
  rings.forEach((ring, k) => {
    const phase = rng() * Math.PI * 2;
    for (let i = 0; i < take[k]; i++) {
      const a = phase + (i / take[k]) * Math.PI * 2;
      out.push({ x: CENTER + Math.cos(a) * ring.r, y: CENTER + Math.sin(a) * ring.r });
    }
  });
  return out;
}

export interface Options { level: Level; mode: Mode; map?: MapId; seed?: number; look?: Look; name?: string; /** Test knob: number of bot dogs, instead of the level's usual. */ bots?: number }

export function newAi(): Ai {
  return { t: 0, tx: 0, ty: 0, mode: 'idle', stage: 0, raidPen: -1, stuckT: 0, lx: 0, ly: 0, escape: 0, ban: new Map(), fx: 0, fy: 0, fDist: 0, fT: 0, cool: 0, escAngle: 0, stuck: 0, side: 1, line: [] };
}

export function createWorld(o: Options): World {
  const rng = mulberry32(o.seed ?? ((Math.random() * 2 ** 31) | 0));
  const cfg = LEVELS[o.level];
  const nd = (o.bots ?? cfg.bots) + 1;
  const total = nd * 12;
  const slots = penLayout(nd, rng);
  // Shuffle so the player does not always sit in the same place; the player takes a middle ring slot.
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  const mid = slots.findIndex(s => Math.abs(Math.hypot(s.x - CENTER, s.y - CENTER) - 860) < 5);
  if (mid > 0) [slots[0], slots[mid]] = [slots[mid], slots[0]];
  const pens: Pen[] = slots.map((s, id) => {
    const d = Math.hypot(CENTER - s.x, CENTER - s.y);
    const ux = (CENTER - s.x) / d, uy = (CENTER - s.y) / d;
    return { id, x: s.x, y: s.y, ux, uy, walls: penWalls(s.x, s.y, ux, uy), score: 0, count: 0 };
  });
  const names = NAMES.slice();
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const dogs: Dog[] = pens.map((p, id) => {
    const isPlayer = id === 0;
    const botLook: Look = { coat: COATS[Math.floor(rng() * 3)], collar: 'plain' };
    return {
      id, name: isPlayer ? (o.name || 'You') : names[(id - 1) % names.length], hue: (id * 137.5) % 360,
      look: isPlayer ? (o.look ?? { coat: 'border', collar: 'plain' }) : botLook,
      x: p.x + p.ux * 150, y: p.y + p.uy * 150, vx: 0, vy: 0, angle: Math.atan2(p.uy, p.ux), pen: id, isPlayer,
      mx: 0, my: 0, wantBark: false, barkT: 0, barkCd: 0,
      speed: isPlayer ? 1 : cfg.speed * (0.94 + rng() * 0.12), stolen: 0, penned: 0, wolves: 0, tricks: { pup: 0, paws: 0, bark: 0, clover: 0, gate: 0 }, offer: null, rung: 0, ai: newAi(),
    };
  });
  const w: World = {
    rng, level: o.level, mode: o.mode, time: 0, duration: o.mode === 'timed' ? ROUND_TIME : Infinity, over: false, n: total,
    x: new Float32Array(total), y: new Float32Array(total), vx: new Float32Array(total), vy: new Float32Array(total),
    panic: new Float32Array(total), kind: new Uint8Array(total), alive: new Uint8Array(total).fill(1),
    owner: new Int16Array(total).fill(-1), prevPen: new Int16Array(total).fill(-1), prevT: new Float32Array(total), enterT: new Float32Array(total), lastIn: new Int16Array(total).fill(-1),
    respawn: new Float32Array(total), dogs, pups: [], pens, walls: [], map: o.map ?? 'meadow', wolves: [], night: false, dark: 0, nights: 0, events: [],
    head: new Int32Array(GRID * GRID), next: new Int32Array(total), tick: 0,
  };
  w.walls = buildWalls(w);
  // Flocks of 6-16 on open ground.
  let i = 0;
  while (i < total) {
    const flock = Math.min(total - i, 6 + Math.floor(rng() * 11));
    let c = openSpot(w, 1020);
    // The first flock grazes just outside your own gate, so the first minute shows the whole loop.
    if (i === 0) {
      // Nearest free spot within reach of the gate: fan out from straight ahead.
      const p0 = w.pens[0], gx0 = p0.x + p0.ux * (PEN_D / 2), gy0 = p0.y + p0.uy * (PEN_D / 2), base = Math.atan2(p0.uy, p0.ux);
      search: for (const dist of [300, 380, 460, 540]) for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
        const sx = gx0 + Math.cos(base + off) * dist, sy = gy0 + Math.sin(base + off) * dist;
        if (sx < 150 || sx > SIZE - 150 || sy < 150 || sy > SIZE - 150) continue;
        if (!nearPen(w, sx, sy, 170) && w.dogs.every(d => (d.x - sx) ** 2 + (d.y - sy) ** 2 > 110 * 110) && w.walls.every(sg => segDist(sg, sx, sy) > 140)) { c = { x: sx, y: sy }; break search; }
      }
    }
    for (let k = 0; k < flock; k++, i++) {
      const a = rng() * 6.283, r = Math.sqrt(rng()) * 90;
      w.x[i] = c.x + Math.cos(a) * r; w.y[i] = c.y + Math.sin(a) * r;
      w.kind[i] = i % 12 === 0 ? 1 : 0;
    }
  }
  return w;
}

/** Distance from a point to a segment. */
function segDist(s: [number, number, number, number], x: number, y: number): number {
  const dx = s[2] - s[0], dy = s[3] - s[1];
  let t = ((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - (s[0] + dx * t), y - (s[1] + dy * t));
}

function buildWalls(w: World): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const clear = (s: [number, number, number, number]) =>
    w.pens.every(p => segDist(s, p.x, p.y) > 215) && out.every(o => segDist(o, s[0], s[1]) > 60 && segDist(o, s[2], s[3]) > 60 && segDist(s, o[0], o[1]) > 60 && segDist(s, o[2], o[3]) > 60);
  if (w.map === 'hedges') {
    for (let tries = 0; tries < 400 && out.length < 12; tries++) {
      const a = w.rng() * 6.283, r = Math.sqrt(w.rng()) * 1000;
      const cx = CENTER + Math.cos(a) * r, cy = CENTER + Math.sin(a) * r;
      const th = w.rng() * 3.1416, len = 170 + w.rng() * 170;
      const s: [number, number, number, number] = [cx - Math.cos(th) * len / 2, cy - Math.sin(th) * len / 2, cx + Math.cos(th) * len / 2, cy + Math.sin(th) * len / 2];
      if (clear(s)) out.push(s);
    }
  } else if (w.map === 'ring') {
    // A broken ring of stone round the middle, eight arcs with gaps between, plus four stubs.
    const R = 330, n = 8;
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * 6.283 + 0.17, a1 = ((k + 1) / n) * 6.283 - 0.17;
      const s: [number, number, number, number] = [CENTER + Math.cos(a0) * R, CENTER + Math.sin(a0) * R, CENTER + Math.cos(a1) * R, CENTER + Math.sin(a1) * R];
      out.push(s);
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * 6.283 + 0.78;
      const s: [number, number, number, number] = [CENTER + Math.cos(a) * 520, CENTER + Math.sin(a) * 520, CENTER + Math.cos(a) * 740, CENTER + Math.sin(a) * 740];
      if (w.pens.every(p => segDist(s, p.x, p.y) > 215)) out.push(s);
    }
  }
  return out;
}

function nearPen(w: World, x: number, y: number, pad: number): boolean {
  for (const p of w.pens) if ((p.x - x) ** 2 + (p.y - y) ** 2 < pad * pad) return true;
  return false;
}
function openSpot(w: World, radius: number): { x: number; y: number } {
  for (let k = 0; k < 60; k++) {
    const a = w.rng() * 6.283, r = Math.sqrt(w.rng()) * radius;
    const x = CENTER + Math.cos(a) * r, y = CENTER + Math.sin(a) * r;
    if (!nearPen(w, x, y, 230) && w.dogs.every(d => (d.x - x) ** 2 + (d.y - y) ** 2 > 250 * 250)) return { x, y };
  }
  return { x: CENTER + (w.rng() - 0.5) * 600, y: CENTER + (w.rng() - 0.5) * 600 };
}

/** Pushes a circle out of a wall segment. Returns the push so velocity can be cancelled. */
function wallPush(px: number, py: number, r: number, s: [number, number, number, number], out: number[]): boolean {
  const dx = s[2] - s[0], dy = s[3] - s[1];
  const l2 = dx * dx + dy * dy;
  let t = ((px - s[0]) * dx + (py - s[1]) * dy) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = s[0] + dx * t, cy = s[1] + dy * t;
  const ex = px - cx, ey = py - cy;
  const d2 = ex * ex + ey * ey;
  if (d2 >= r * r) return false;
  const d = Math.sqrt(d2) || 0.001;
  out[0] = (ex / d) * (r - d); out[1] = (ey / d) * (r - d);
  return true;
}

const tmp = [0, 0];
const grad = [0, 0];

/** Inside the fence. A positive margin makes the pen count as bigger, a negative one smaller. */
export function inPen(p: Pen, x: number, y: number, margin = 0): boolean {
  const dx = x - p.x, dy = y - p.y;
  const u = dx * p.ux + dy * p.uy, v = -dx * p.uy + dy * p.ux;
  return Math.abs(u) < PEN_D / 2 + margin && Math.abs(v) < PEN_W / 2 + margin;
}

export const barkReach = (d: Dog) => BARK_SCARE * (1 + 0.25 * d.tricks.bark);
export const barkWait = (d: Dog) => BARK_COOLDOWN * Math.pow(0.75, d.tricks.bark);
export function scareOf(d: Dog): number {
  return BASE_SCARE + (d.barkT > 0 ? (barkReach(d) - BASE_SCARE) * Math.min(1, d.barkT / (BARK_TIME * 0.5)) : 0);
}

/** Hands out tricks to dogs whose pens have reached the next size. */
function checkTricks(w: World) {
  for (const d of w.dogs) {
    const at = TRICK_AT[d.rung + (d.isPlayer ? 0 : 1)];
    if (at === undefined || d.offer || w.pens[d.pen].score < at || (!d.isPlayer && w.level === 'easy')) continue;
    d.rung++;
    const free = TRICK_IDS.filter(t => d.tricks[t] < TRICKS[t].max && (d.isPlayer || t !== 'pup'));
    for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(w.rng() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
    if (!d.isPlayer) { if (free.length) learn(w, d, free[0]); continue; }
    // the pup is always among the first three: it is the one that changes the round most
    if (d.rung === 1) { free.splice(free.indexOf('pup'), 1); free.splice(Math.floor(w.rng() * 3), 0, 'pup'); }
    if (free.length) { d.offer = free.slice(0, 3); w.events.push({ t: 'offer' }); }
  }
}
export function learn(w: World, d: Dog, t: Trick) {
  if (d.tricks[t] >= TRICKS[t].max) return;
  d.tricks[t]++;
  d.offer = null;
  if (t === 'pup') w.pups.push({ ...d, name: '', isPlayer: false, x: d.x - 30 * Math.cos(d.angle), y: d.y - 30 * Math.sin(d.angle), vx: 0, vy: 0, mx: 0, my: 0, wantBark: false, barkT: 0, barkCd: 0, speed: 0.9, tricks: { pup: 0, paws: 0, bark: 0, clover: 0, gate: 0 }, ai: newAi() });
  w.events.push({ t: 'learn', dog: d.id, trick: t });
}

/** A rival's pen takes this many sheep; then loose ones turn away at the gate, so one lucky stampede cannot settle the round. Yours has no limit. */
export const FULL = 60;
export const isFull = (p: Pen) => p.id !== 0 && p.count >= FULL;

/** Picked for the line, still loose, calm enough and close: this sheep trots after the pup. */
export const FOLLOW_R = 130;
export function follows(w: World, pup: Dog, i: number): boolean {
  return pup.ai.mode === 'lead' && w.alive[i] === 1 && w.owner[i] < 0 && w.panic[i] < 0.5 && pup.ai.line.includes(i) && (w.x[i] - pup.x) ** 2 + (w.y[i] - pup.y) ** 2 < FOLLOW_R * FOLLOW_R;
}

export function step(w: World, dt: number): void {
  if (w.over) return;
  w.tick++;
  w.time += dt;
  const ev = w.events;

  // ---- night and wolves ----
  const nightNow = w.mode === 'timed'
    ? w.time >= 60 && w.time < 105
    : w.time % 200 >= 120 && w.time % 200 < 165;
  if (nightNow !== w.night) {
    w.night = nightNow;
    ev.push({ t: 'night', on: nightNow });
    if (nightNow) {
      w.nights++;
      const count = 2 + (w.level === 'easy' ? 0 : w.level === 'normal' ? 1 : 2) + Math.min(3, w.nights - 1);
      for (let k = 0; k < count; k++) {
        const a = w.rng() * 6.283;
        w.wolves.push({ x: CENTER + Math.cos(a) * 1270, y: CENTER + Math.sin(a) * 1270, vx: 0, vy: 0, state: 'hunt', t: 0, target: -1 });
      }
    } else for (const wf of w.wolves) wf.state = 'leave';
  }
  w.dark += ((w.night ? 1 : 0) - w.dark) * Math.min(1, dt * 1.5);

  // ---- dogs ----
  const pack = w.pups.length ? w.dogs.concat(w.pups) : w.dogs;
  for (const d of pack) {
    if (d.barkCd > 0) d.barkCd -= dt;
    if (d.barkT > 0) d.barkT -= dt;
    if (d.wantBark && d.barkCd <= 0) {
      d.barkT = BARK_TIME; d.barkCd = barkWait(d);
      let near = 0;
      const r2 = barkReach(d) ** 2;
      for (let i = 0; i < w.n; i++) if (w.alive[i] && (w.x[i] - d.x) ** 2 + (w.y[i] - d.y) ** 2 < r2) near++;
      ev.push({ t: 'bark', dog: d.id, near });
    }
    d.wantBark = false;
    let mx = d.mx, my = d.my;
    const m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; }
    const sp = DOG_SPEED * d.speed * (1 + 0.12 * d.tricks.paws);
    // Dogs accelerate quickly but not instantly.
    d.vx += (mx * sp - d.vx) * Math.min(1, dt * 9);
    d.vy += (my * sp - d.vy) * Math.min(1, dt * 9);
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (d.vx * d.vx + d.vy * d.vy > 400) d.angle = Math.atan2(d.vy, d.vx);
    for (const p of w.pens) {
      if ((p.x - d.x) ** 2 + (p.y - d.y) ** 2 > 190 * 190) continue;
      for (const s of p.walls) if (wallPush(d.x, d.y, DOG_R, s, tmp)) { d.x += tmp[0]; d.y += tmp[1]; }
    }
    for (const s of w.walls) if (wallPush(d.x, d.y, DOG_R, s, tmp)) { d.x += tmp[0]; d.y += tmp[1]; }
    d.x = d.x < 20 ? 20 : d.x > SIZE - 20 ? SIZE - 20 : d.x;
    d.y = d.y < 20 ? 20 : d.y > SIZE - 20 ? SIZE - 20 : d.y;
  }

  // ---- grid of sheep ----
  w.head.fill(-1);
  for (let i = 0; i < w.n; i++) {
    if (!w.alive[i]) continue;
    const cx = Math.min(GRID - 1, Math.max(0, (w.x[i] / CELL) | 0)), cy = Math.min(GRID - 1, Math.max(0, (w.y[i] / CELL) | 0));
    const c = cy * GRID + cx;
    w.next[i] = w.head[c];
    w.head[c] = i;
  }

  // ---- sheep ----
  const { x, y, vx, vy, panic, kind, alive, owner } = w;
  const dogs = w.dogs, pens = w.pens;
  const nd = dogs.length; // pups lead, they do not scare
  const scares = new Float32Array(nd);
  for (let k = 0; k < nd; k++) scares[k] = scareOf(pack[k]);
  const clover = dogs.filter(d => d.tricks.clover > 0);
  const wolves = w.wolves;
  for (let i = 0; i < w.n; i++) {
    if (!alive[i]) {
      w.respawn[i] -= dt;
      if (w.respawn[i] <= 0) {
        const s = openSpot(w, 1020);
        x[i] = s.x; y[i] = s.y; vx[i] = vy[i] = 0; panic[i] = 0; alive[i] = 1; owner[i] = -1; w.prevPen[i] = -1;
      }
      continue;
    }
    const px = x[i], py = y[i];
    const ram = kind[i] === 1;
    let ax = 0, ay = 0;
    let panicIn = 0;
    let sepX = 0, sepY = 0, cohX = 0, cohY = 0, cohN = 0, alX = 0, alY = 0;
    const gx = (px / CELL) | 0, gy = (py / CELL) | 0;
    for (let cy = gy - 1; cy <= gy + 1; cy++) {
      if (cy < 0 || cy >= GRID) continue;
      for (let cx = gx - 1; cx <= gx + 1; cx++) {
        if (cx < 0 || cx >= GRID) continue;
        for (let j = w.head[cy * GRID + cx]; j !== -1; j = w.next[j]) {
          if (j === i) continue;
          const dx = x[j] - px, dy = y[j] - py;
          const d2 = dx * dx + dy * dy;
          if (d2 > 4900) continue;
          const d = Math.sqrt(d2) || 0.01;
          if (d < 17) { const f = (1 - d / 17); sepX -= (dx / d) * f; sepY -= (dy / d) * f; }
          // A fence keeps a fold apart from the flock outside: no pulling, no shared panic across it.
          if (owner[j] !== owner[i]) continue;
          if (d < 70) { cohX += dx; cohY += dy; cohN++; }
          if (panic[j] > 0.35 && d < 55 && !ram) {
            // The stampede: panic spreads to neighbours, who also pick up the direction of travel.
            // Inside a pen it spreads less, so one spooked sheep does not empty the fold.
            const p = panic[j] * (owner[i] >= 0 ? 0.55 : 0.93);
            if (p > panicIn) panicIn = p;
            alX += vx[j]; alY += vy[j];
          } else if (d < 60) { alX += vx[j] * 0.3; alY += vy[j] * 0.3; }
        }
      }
    }
    ax += sepX * 260; ay += sepY * 260;
    const calm = panic[i] < 0.3;
    if (cohN) {
      const k = calm ? (ram ? 0.2 : 0.55) : 0.1;
      ax += (cohX / cohN) * k; ay += (cohY / cohN) * k;
    }
    ax += alX * 0.9; ay += alY * 0.9;

    // dogs
    let scared = 0;
    const home = owner[i] >= 0 ? pens[owner[i]] : null;
    for (let k = 0; k < nd; k++) {
      const d = pack[k];
      // Fences shield penned sheep: only a dog inside the pen or at its gate can spook them.
      if (home && !inPen(home, d.x, d.y) && (d.x - home.x - home.ux * (PEN_D / 2)) ** 2 + (d.y - home.y - home.uy * (PEN_D / 2)) ** 2 > 50 * 50) continue;
      const dx = px - d.x, dy = py - d.y;
      let r = (ram ? scares[k] * 0.55 : scares[k]) * (home ? 0.5 : 1);
      // A guard bonus: while the owner stands at the gate or inside, rivals spook the fold less.
      if (home && d.pen !== owner[i] && dogs[owner[i]].tricks.gate) r *= 0.5;
      if (home && d.pen !== owner[i]) { const od = dogs[owner[i]]; if (od && (od.x - home.x - home.ux * (PEN_D / 2)) ** 2 + (od.y - home.y - home.uy * (PEN_D / 2)) ** 2 < 140 * 140) r *= 0.6; }
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const dist = Math.sqrt(d2) || 0.01;
      const s = 1 - dist / r;
      ax += (dx / dist) * s * 1500; ay += (dy / dist) * s * 1500;
      const pv = Math.min(1, s * 1.25 + 0.06);
      if (pv > scared) scared = pv;
    }
    // wolves frighten sheep too
    for (const wf of wolves) {
      const dx = px - wf.x, dy = py - wf.y;
      if (dx * dx + dy * dy < 160 * 160) {
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
        ax += (dx / dist) * 900; ay += (dy / dist) * 900;
        if (scared < 0.9) scared = 0.9;
      }
    }
    if (scared > panic[i]) panic[i] = scared;
    else if (panicIn > panic[i]) panic[i] += (panicIn - panic[i]) * Math.min(1, dt * 8);
    else panic[i] -= dt * 0.85;
    if (panic[i] < 0) panic[i] = 0;

    // behind a pup, in a loose line
    let led = false;
    for (const q of w.pups) if (follows(w, q, i)) {
      const tx = q.x - Math.cos(q.angle) * 24 - px, ty = q.y - Math.sin(q.angle) * 24 - py, td = Math.hypot(tx, ty) || 1, k = Math.min(1, td / 30) * 520;
      ax += (tx / td) * k; ay += (ty / td) * k; led = true;
    }

    // grazing wander + hills
    const wob = (w.tick * 0.013 + i * 1.7);
    ax += Math.cos(wob) * 14; ay += Math.sin(wob * 1.3) * 14;
    const o = owner[i];
    if (o >= 0) {
      const p = pens[o];
      // calm sheep in a pen stay in it
      if (panic[i] < 0.25) { ax += (p.x - px) * 0.5; ay += (p.y - py) * 0.5; }
    } else {
      slope(px, py, grad);
      ax -= grad[0] * 1800; ay -= grad[1] * 1800;
      // clover: a calm loose sheep near the pen strolls to the front of the gate, then in
      if (panic[i] < 0.3) for (const d of clover) {
        const p = pens[d.pen], rx = px - p.x, ry = py - p.y;
        if (rx * rx + ry * ry > CLOVER_R * CLOVER_R) continue;
        const u = rx * p.ux + ry * p.uy, v = -rx * p.uy + ry * p.ux, inFront = u > PEN_D / 2 - 10 && Math.abs(v) < GATE / 2 - 12;
        const side = u < PEN_D / 2 + 20 && !inFront ? (v < 0 ? -1 : 1) * (PEN_W / 2 + 40) : 0; // from behind, round the corner first
        const gu = inFront ? 0 : PEN_D / 2 + 60, gx = p.x + p.ux * gu - p.uy * side - px, gy = p.y + p.uy * gu + p.ux * side - py, gd = Math.hypot(gx, gy) || 1;
        ax += (gx / gd) * 75 * d.tricks.clover; ay += (gy / gd) * 75 * d.tricks.clover;
      }
    }

    vx[i] += ax * dt; vy[i] += ay * dt;
    const maxS = Math.max(led ? 118 : 0, (ram ? 26 : 32) + (ram ? 105 : 150) * panic[i]);
    const sp2 = vx[i] * vx[i] + vy[i] * vy[i];
    if (sp2 > maxS * maxS) { const k = maxS / Math.sqrt(sp2); vx[i] *= k; vy[i] *= k; }
    const damp = Math.max(0, 1 - dt * (calm ? 3.2 : 0.9));
    vx[i] *= damp; vy[i] *= damp;
    let nx = px + vx[i] * dt, ny = py + vy[i] * dt;

    // fences
    for (let k = 0; k < pens.length; k++) {
      const p = pens[k];
      const ddx = p.x - nx, ddy = p.y - ny;
      if (ddx * ddx + ddy * ddy > 18000) continue;
      if (o !== k && isFull(p)) { // the gate is shut: back out of the gateway
        const u = -(ddx * p.ux + ddy * p.uy), v = ddx * p.uy - ddy * p.ux, over = PEN_D / 2 + SHEEP_R - u;
        if (over > 0 && over < 24 && Math.abs(v) < GATE / 2) {
          nx += p.ux * over; ny += p.uy * over;
          const vn = vx[i] * p.ux + vy[i] * p.uy;
          if (vn < 0) { vx[i] -= vn * p.ux; vy[i] -= vn * p.uy; }
        }
      }
      for (const s of p.walls) {
        if (wallPush(nx, ny, SHEEP_R, s, tmp)) {
          nx += tmp[0]; ny += tmp[1];
          const l = Math.hypot(tmp[0], tmp[1]) || 1;
          const nxn = tmp[0] / l, nyn = tmp[1] / l;
          const vn = vx[i] * nxn + vy[i] * nyn;
          if (vn < 0) { vx[i] -= vn * nxn; vy[i] -= vn * nyn; }
        }
      }
    }
    for (const s of w.walls) {
      if (wallPush(nx, ny, SHEEP_R, s, tmp)) {
        nx += tmp[0]; ny += tmp[1];
        const l = Math.hypot(tmp[0], tmp[1]) || 1;
        const nxn = tmp[0] / l, nyn = tmp[1] / l;
        const vn = vx[i] * nxn + vy[i] * nyn;
        if (vn < 0) { vx[i] -= vn * nxn; vy[i] -= vn * nyn; }
      }
    }
    if (nx < 12) { nx = 12; vx[i] = Math.abs(vx[i]); } else if (nx > SIZE - 12) { nx = SIZE - 12; vx[i] = -Math.abs(vx[i]); }
    if (ny < 12) { ny = 12; vy[i] = Math.abs(vy[i]); } else if (ny > SIZE - 12) { ny = SIZE - 12; vy[i] = -Math.abs(vy[i]); }
    x[i] = nx; y[i] = ny;

    // which pen are we in?
    let now = -1;
    // A little slack at the gate so a sheep standing on the line does not flicker in and out.
    if (o >= 0 && inPen(pens[o], nx, ny, 9)) now = o;
    else {
      for (let k = 0; k < pens.length; k++) {
        const p = pens[k];
        if ((p.x - nx) ** 2 + (p.y - ny) ** 2 < 15000 && inPen(p, nx, ny, -9)) { now = k; break; }
      }
    }
    if (now !== o) {
      if (o >= 0) {
        // Only a sheep that had settled in a pen counts as taken from it.
        w.prevPen[i] = w.time - w.enterT[i] >= 5 ? o : -1;
        w.prevT[i] = w.time;
        ev.push({ t: 'leave', pen: o, sheep: i });
      }
      owner[i] = now;
      if (o >= 0) pens[o].count--;
      if (now >= 0) pens[now].count++; // counted at once, so a full pen shuts in time
      if (now >= 0) {
        const stolen = w.prevPen[i] >= 0 && w.prevPen[i] !== now && w.time - w.prevT[i] < 45;
        const sinceIn = w.time - w.enterT[i];
        w.enterT[i] = w.time;
        ev.push({ t: 'enter', pen: now, sheep: i, stolen });
        const dog = dogs[now];
        // A sheep coming straight back to the pen it just left is not a new sheep penned.
        if (w.lastIn[i] !== now || sinceIn > 30) { dog.penned++; if (stolen) dog.stolen++; }
        w.lastIn[i] = now;
      }
    }
  }

  // ---- wolves ----
  for (let k = wolves.length - 1; k >= 0; k--) {
    const wf = wolves[k];
    wf.t -= dt;
    // dogs chase wolves off
    let threat: Dog | null = null, td = 150 * 150;
    for (const d of dogs) {
      const dd = (d.x - wf.x) ** 2 + (d.y - wf.y) ** 2;
      if (dd < td) { td = dd; threat = d; }
    }
    if (threat && wf.state !== 'leave' && wf.state !== 'flee') {
      wf.state = 'flee'; wf.t = 3;
      threat.wolves++;
      ev.push({ t: 'wolf', dog: threat.id });
    }
    let tx = 0, ty = 0, speed = 120;
    if (wf.state === 'flee') {
      if (threat) { tx = wf.x - threat.x; ty = wf.y - threat.y; } else { tx = wf.x - CENTER; ty = wf.y - CENTER; }
      speed = 190;
      if (wf.t <= 0) wf.state = w.night ? 'hunt' : 'leave';
    } else if (wf.state === 'leave') {
      tx = wf.x - CENTER; ty = wf.y - CENTER; speed = 150;
      if (Math.hypot(wf.x - CENTER, wf.y - CENTER) > 1400) { wolves.splice(k, 1); continue; }
    } else if (wf.state === 'eat') {
      speed = 0;
      if (wf.t <= 0) wf.state = 'hunt';
    } else {
      if (wf.target < 0 || !alive[wf.target] || owner[wf.target] >= 0) {
        let best = -1, bd = 1e12;
        for (let i = 0; i < w.n; i++) {
          if (!alive[i] || owner[i] >= 0) continue;
          const dd = (x[i] - wf.x) ** 2 + (y[i] - wf.y) ** 2;
          if (dd < bd) { bd = dd; best = i; }
        }
        wf.target = best;
      }
      if (wf.target >= 0) {
        tx = x[wf.target] - wf.x; ty = y[wf.target] - wf.y;
        if (tx * tx + ty * ty < 14 * 14) {
          alive[wf.target] = 0; w.respawn[wf.target] = 30; ev.push({ t: 'eaten', sheep: wf.target });
          wf.state = 'eat'; wf.t = 2.5; wf.target = -1;
        }
      }
    }
    const m = Math.hypot(tx, ty) || 1;
    wf.vx += ((tx / m) * speed - wf.vx) * Math.min(1, dt * 5);
    wf.vy += ((ty / m) * speed - wf.vy) * Math.min(1, dt * 5);
    wf.x += wf.vx * dt; wf.y += wf.vy * dt;
    for (const s of w.walls) if (wallPush(wf.x, wf.y, 13, s, tmp)) { wf.x += tmp[0]; wf.y += tmp[1]; }
    // Pens are safe: wolves cannot get through the fences.
    for (const p of pens) {
      if ((p.x - wf.x) ** 2 + (p.y - wf.y) ** 2 > 200 * 200) continue;
      for (const s of p.walls) if (wallPush(wf.x, wf.y, 13, s, tmp)) { wf.x += tmp[0]; wf.y += tmp[1]; }
      if (inPen(p, wf.x, wf.y)) {
        // Squeezed in through the gate: shove it back out.
        wf.x += p.ux * 6; wf.y += p.uy * 6;
      }
    }
  }

  // ---- scores, end ----
  if (w.tick % 12 === 0) { scorePens(w); checkTricks(w); }
  if (w.time >= w.duration) {
    scorePens(w);
    w.over = true;
    ev.push({ t: 'end' });
  }
}

export function scorePens(w: World) {
  for (const p of w.pens) { p.score = 0; p.count = 0; }
  for (let i = 0; i < w.n; i++) {
    const o = w.owner[i];
    if (w.alive[i] && o >= 0) { w.pens[o].score += weight(w, i); w.pens[o].count++; }
  }
}

export function standings(w: World): { dog: Dog; score: number }[] {
  return w.dogs.map(dog => ({ dog, score: w.pens[dog.pen].score })).sort((a, b) => b.score - a.score || a.dog.id - b.dog.id);
}
