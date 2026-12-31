import { CENTER, GATE_VISUAL, PEN_D, PEN_W, SIZE, heightAt, inPen, type Dog, type Look, type World, isFull } from './sim';

// ---------- terrain, painted once ----------
export function makeTerrain(): HTMLCanvasElement {
  const N = 1280;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const wx = (i / N) * SIZE, wy = (j / N) * SIZE;
      const h = heightAt(wx, wy);
      const t = Math.max(0, Math.min(1, (h + 1.7) / 3.4));
      // valley green to sunlit hill
      let r = 44 + t * 78, gg = 92 + t * 82, b = 52 + t * 22;
      const band = (h * 5) % 1;
      if (band > 0 && band < 0.07) { r -= 14; gg -= 16; b -= 10; }
      const n = ((i * 73856093) ^ (j * 19349663)) & 15;
      const k = (i + j) * 4 + (j * (N - 1)) * 4 - (j * 4) + 0;
      const o = (j * N + i) * 4;
      img.data[o] = r + n - 6; img.data[o + 1] = gg + n - 6; img.data[o + 2] = b + n - 6; img.data[o + 3] = 255;
      void k;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function makeGrass(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(20,50,20,0.55)';
  g.lineWidth = 1.6;
  let s = 7;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 70; i++) {
    const x = r() * 128, y = r() * 128;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 4 - r() * 4); g.stroke();
  }
  g.strokeStyle = 'rgba(200,235,140,0.35)';
  for (let i = 0; i < 40; i++) {
    const x = r() * 128, y = r() * 128;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 4); g.stroke();
  }
  return c;
}

// ---------- sprites ----------
function sprite(draw: (g: CanvasRenderingContext2D) => void, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.translate(size / 2, size / 2);
  draw(g);
  return c;
}
function wool(g: CanvasRenderingContext2D, base: string, shade: string, r: number) {
  g.fillStyle = shade;
  g.beginPath(); g.ellipse(1.5, 2.5, r * 1.02, r * 0.9, 0, 0, 6.283); g.fill();
  g.fillStyle = base;
  for (const [dx, dy, rr] of [[0, 0, 1], [-0.55, -0.3, 0.7], [0.55, -0.3, 0.7], [-0.4, 0.45, 0.65], [0.45, 0.4, 0.65], [0, -0.6, 0.6]] as const) {
    g.beginPath(); g.arc(dx * r * 0.7, dy * r * 0.7, rr * r * 0.62, 0, 6.283); g.fill();
  }
}
// Each sheep sprite has its head baked in, one per heading (16 of them), so a sheep is one drawImage.
const HEADINGS = 16;
type Kind = 'calm' | 'panic' | 'ram' | 'ramPanic';
function baseDraw(kind: Kind, g: CanvasRenderingContext2D) {
  if (kind === 'calm') wool(g, '#fbf8ee', '#b9b6a4', 15);
  else if (kind === 'panic') wool(g, '#fff0e2', '#d1a690', 15);
  else {
    wool(g, kind === 'ram' ? '#9a9a9a' : '#b09c98', kind === 'ram' ? '#5c5c5c' : '#6a5a58', 17);
    g.strokeStyle = '#d8c9a0'; g.lineWidth = 3.2; g.lineCap = 'round';
    g.beginPath(); g.arc(-12, -6, 6, 0.5, 4.8); g.stroke(); g.beginPath(); g.arc(12, -6, 6, -1.7, 2.6); g.stroke();
  }
}
function headed(kind: Kind): HTMLCanvasElement[] {
  const ram = kind === 'ram' || kind === 'ramPanic';
  const k = 48 / (ram ? 26 : 22);   // sprite pixels per world unit
  const out: HTMLCanvasElement[] = [];
  for (let h = 0; h < HEADINGS; h++) {
    const a = (h / HEADINGS) * 6.283185;
    out.push(sprite(g => {
      baseDraw(kind, g);
      g.fillStyle = ram ? '#2f2a2a' : '#3b3430';
      g.beginPath(); g.arc(Math.cos(a) * 8 * k, Math.sin(a) * 8 * k, (ram ? 4.4 : 3.8) * k, 0, 6.283); g.fill();
    }, 48));
  }
  return out;
}
export const SPRITES: Record<Kind, HTMLCanvasElement[]> = {
  calm: headed('calm'), panic: headed('panic'), ram: headed('ram'), ramPanic: headed('ramPanic'),
};

const COAT: Record<string, { body: string; mark: string; ear: string }> = {
  border: { body: '#25252d', mark: '#f4f1ea', ear: '#15151b' },
  rust: { body: '#b4602b', mark: '#f1dcc0', ear: '#7a3d17' },
  snow: { body: '#eeeef3', mark: '#a9adb8', ear: '#8a8e9b' },
  ember: { body: '#df4f1d', mark: '#ffd27a', ear: '#8e2a0c' },
  moss: { body: '#5a7b38', mark: '#e9e2b8', ear: '#38501f' },
  midnight: { body: '#1b2a5a', mark: '#a7c4ff', ear: '#0e1738' },
  aurora: { body: '#2fb9a0', mark: '#c18bff', ear: '#1c7e8c' },
};
export const COAT_SWATCH = (id: string) => COAT[id] ?? COAT.border;

export function drawDog(g: CanvasRenderingContext2D, x: number, y: number, angle: number, look: Look, hue: number, speedPhase: number, big = 1) {
  const c = COAT[look.coat] ?? COAT.border;
  g.save();
  g.translate(x, y);
  g.scale(big, big);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath(); g.ellipse(2, 5, 17, 10, angle, 0, 6.283); g.fill();
  g.rotate(angle);
  const wag = Math.sin(speedPhase * 2) * 0.35;
  // tail
  g.strokeStyle = c.body; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-14, 0); g.quadraticCurveTo(-24, wag * 14, -29, wag * 22); g.stroke();
  g.strokeStyle = c.mark; g.lineWidth = 3;
  g.beginPath(); g.moveTo(-26, wag * 17); g.lineTo(-29, wag * 22); g.stroke();
  // body
  g.fillStyle = c.body;
  g.beginPath(); g.ellipse(-2, 0, 17, 9.5, 0, 0, 6.283); g.fill();
  g.fillStyle = c.mark;
  g.beginPath(); g.ellipse(4, 0, 8, 4.2, 0, 0, 6.283); g.fill();
  // collar
  collar(g, look.collar, hue);
  // head
  g.fillStyle = c.body;
  g.beginPath(); g.arc(14, 0, 8.4, 0, 6.283); g.fill();
  g.fillStyle = c.ear;
  g.beginPath(); g.ellipse(10.5, -7.4, 4.6, 2.9, -0.5, 0, 6.283); g.fill();
  g.beginPath(); g.ellipse(10.5, 7.4, 4.6, 2.9, 0.5, 0, 6.283); g.fill();
  g.fillStyle = c.mark;
  g.beginPath(); g.ellipse(18.5, 0, 4.4, 3.2, 0, 0, 6.283); g.fill();
  g.fillStyle = '#111';
  g.beginPath(); g.arc(22, 0, 1.9, 0, 6.283); g.fill();
  g.beginPath(); g.arc(15, -3.4, 1.3, 0, 6.283); g.arc(15, 3.4, 1.3, 0, 6.283); g.fill();
  g.restore();
}

function collar(g: CanvasRenderingContext2D, id: string, hue: number) {
  if (id === 'plain') { g.strokeStyle = `hsl(${hue} 60% 55%)`; g.lineWidth = 2.2; }
  else if (id === 'red') { g.strokeStyle = '#e53a4b'; g.lineWidth = 3.4; }
  else if (id === 'gold') { g.strokeStyle = '#ffc93c'; g.lineWidth = 3.4; }
  else if (id === 'neon') { g.strokeStyle = '#37ffa0'; g.lineWidth = 3.6; g.shadowColor = '#37ffa0'; g.shadowBlur = 7; }
  else { g.strokeStyle = '#8ad2ff'; g.lineWidth = 3.4; }
  g.beginPath(); g.ellipse(9, 0, 3.2, 9, 0, 0, 6.283); g.stroke();
  g.shadowBlur = 0;
  if (id === 'star') {
    g.fillStyle = '#ffe36b';
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -1.57 + i * 0.628, r = i % 2 ? 2.2 : 5; g.lineTo(9 + Math.cos(a) * r + 1, 9.5 + Math.sin(a) * r); }
    g.fill();
  } else if (id === 'crown') {
    g.fillStyle = '#ffc93c';
    g.beginPath(); g.moveTo(10, -3); g.lineTo(11, -9); g.lineTo(14, -5); g.lineTo(17, -9); g.lineTo(18, -3); g.closePath(); g.fill();
  }
}

// ---------- the scene ----------
export interface Camera { x: number; y: number; k: number }

export class Scene {
  terrain = makeTerrain();
  grass = makeGrass();
  grassPattern: CanvasPattern | null = null;
  phase = 0;
  /** Little +1 / -1 pops over your own pen. */
  floaters: { x: number; y: number; at: number; txt: string; col: string }[] = [];
  barkRings: { x: number; y: number; t: number; r: number }[] = [];

  constructor(private g: CanvasRenderingContext2D) {
    this.grassPattern = g.createPattern(this.grass, 'repeat');
  }

  draw(w: World, cam: Camera, W: number, H: number, dpr: number, now: number, showNames: boolean) {
    const g = this.g;
    const k = cam.k * dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#16301d';
    g.fillRect(0, 0, W * dpr, H * dpr);
    g.setTransform(k, 0, 0, k, (W / 2) * dpr - cam.x * k, (H / 2) * dpr - cam.y * k);
    const vx0 = cam.x - W / 2 / cam.k, vy0 = cam.y - H / 2 / cam.k, vx1 = cam.x + W / 2 / cam.k, vy1 = cam.y + H / 2 / cam.k;
    // terrain, only the part that is on screen
    const sx0 = Math.max(0, vx0), sy0 = Math.max(0, vy0), sx1 = Math.min(SIZE, vx1), sy1 = Math.min(SIZE, vy1);
    if (sx1 > sx0 && sy1 > sy0) {
      const f = this.terrain.width / SIZE;
      g.imageSmoothingEnabled = false;   // the terrain is rendered near screen resolution; smoothing it costs ~9 ms per frame
      g.drawImage(this.terrain, sx0 * f, sy0 * f, (sx1 - sx0) * f, (sy1 - sy0) * f, sx0, sy0, sx1 - sx0, sy1 - sy0);
      g.imageSmoothingEnabled = true;
      if (this.grassPattern && cam.k > 0.85) { g.globalAlpha = 0.5; g.fillStyle = this.grassPattern; g.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0); g.globalAlpha = 1; }
    }
    g.strokeStyle = '#4a3a22'; g.lineWidth = 10;
    g.strokeRect(0, 0, SIZE, SIZE);

    // pens
    const player = w.dogs[0];
    for (const p of w.pens) {
      if (p.x + 200 < vx0 || p.x - 200 > vx1 || p.y + 200 < vy0 || p.y - 200 > vy1) continue;
      const dog = w.dogs[p.id];
      const mine = p.id === player.pen && player.isPlayer;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(Math.atan2(p.uy, p.ux));
      g.fillStyle = `hsla(${dog.hue} 55% 55% / ${mine ? 0.34 : 0.2})`;
      g.fillRect(-PEN_D / 2, -PEN_W / 2, PEN_D, PEN_W);
      g.restore();
      if (mine) {
        // a soft glow round your own pen, without a blur filter
        g.strokeStyle = 'rgba(255,226,122,0.22)'; g.lineWidth = 22; g.lineCap = 'round';
        g.beginPath();
        for (const s of p.walls) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }
        g.stroke();
      }
      g.strokeStyle = mine ? '#ffe27a' : '#6b4a28';
      g.lineWidth = mine ? 7 : 6;
      g.lineCap = 'round';
      g.beginPath();
      for (const s of p.walls) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }
      g.stroke();
      g.strokeStyle = mine ? '#fff4c0' : '#a97c46';
      g.lineWidth = 2.5;
      g.beginPath();
      for (const s of p.walls) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }
      g.stroke();
      // gate marker: two posts in the owner's colour
      const gx = p.x + p.ux * PEN_D / 2, gy = p.y + p.uy * PEN_D / 2;
      g.fillStyle = `hsl(${dog.hue} 70% 58%)`;
      for (const sgn of [-1, 1]) { g.beginPath(); g.arc(gx - p.uy * sgn * (GATE_VISUAL / 2), gy + p.ux * sgn * (GATE_VISUAL / 2), 7, 0, 6.283); g.fill(); }
      if (isFull(p)) { // shut: a bar across the gate, and the word
        const hx = p.uy * GATE_VISUAL / 2, hy = -p.ux * GATE_VISUAL / 2;
        g.strokeStyle = '#a97c46'; g.lineWidth = 6; g.beginPath(); g.moveTo(gx - hx, gy - hy); g.lineTo(gx + hx, gy + hy); g.stroke();
        g.font = '800 17px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.6)';
        g.strokeText('FULL', gx + p.ux * 24, gy + p.uy * 24 + 6); g.fillStyle = '#ffe27a'; g.fillText('FULL', gx + p.ux * 24, gy + p.uy * 24 + 6);
      }
    }

    // loose walls: hedges or stone
    g.lineCap = 'round';
    for (const s of w.walls) {
      const hedge = w.map === 'hedges';
      g.strokeStyle = hedge ? '#1d4a22' : '#5c5f66'; g.lineWidth = hedge ? 18 : 15;
      g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); g.stroke();
      g.strokeStyle = hedge ? '#3f8a3a' : '#9a9da6'; g.lineWidth = hedge ? 11 : 8;
      g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); g.stroke();
    }

    // sheep (feet-first: lower on screen drawn later)
    const wob = now * 0.006;
    for (let i = 0; i < w.n; i++) {
      if (!w.alive[i]) continue;
      const x = w.x[i], y = w.y[i];
      if (x < vx0 - 30 || x > vx1 + 30 || y < vy0 - 30 || y > vy1 + 30) continue;
      const ram = w.kind[i] === 1, pan = w.panic[i] > 0.35;
      const set = ram ? (pan ? SPRITES.ramPanic : SPRITES.ram) : (pan ? SPRITES.panic : SPRITES.calm);
      const vx = w.vx[i], vy = w.vy[i];
      const h = vx * vx + vy * vy > 16 ? Math.round(Math.atan2(vy, vx) / 6.283185 * HEADINGS + HEADINGS) % HEADINGS : (i * 5) % HEADINGS;
      const s = ram ? 26 : 22;
      g.drawImage(set[h], x - s / 2, y - s / 2 + (pan ? Math.sin(wob * 3 + i) * 1.6 : 0), s, s);
    }

    // wolves
    for (const wf of w.wolves) {
      if (wf.x < vx0 - 40 || wf.x > vx1 + 40 || wf.y < vy0 - 40 || wf.y > vy1 + 40) continue;
      const a = Math.atan2(wf.vy, wf.vx);
      g.save(); g.translate(wf.x, wf.y); g.rotate(a);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(0, 5, 18, 8, 0, 0, 6.283); g.fill();
      g.fillStyle = '#5b5f6e';
      g.beginPath(); g.ellipse(-2, 0, 18, 8.5, 0, 0, 6.283); g.fill();
      g.beginPath(); g.arc(15, 0, 7.5, 0, 6.283); g.fill();
      g.beginPath(); g.moveTo(11, -5); g.lineTo(9, -13); g.lineTo(16, -6); g.fill();
      g.beginPath(); g.moveTo(11, 5); g.lineTo(9, 13); g.lineTo(16, 6); g.fill();
      g.strokeStyle = '#5b5f6e'; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-18, 0); g.lineTo(-30, 4); g.stroke();
      g.fillStyle = '#ff5757'; g.beginPath(); g.arc(18, -3, 1.5, 0, 6.283); g.arc(18, 3, 1.5, 0, 6.283); g.fill();
      g.restore();
    }

    // dogs and bark rings
    this.phase = now * 0.012;
    for (const d of w.pups) {
      if (d.x < vx0 - 60 || d.x > vx1 + 60 || d.y < vy0 - 60 || d.y > vy1 + 60) continue;
      g.strokeStyle = 'rgba(255,226,122,0.85)'; g.lineWidth = 2.5; g.setLineDash([6, 5]);
      g.beginPath(); g.arc(d.x, d.y, 15, 0, 6.283); g.stroke(); g.setLineDash([]);
      drawDog(g, d.x, d.y, d.angle, d.look, d.hue, this.phase * (0.3 + Math.hypot(d.vx, d.vy) / 235 * 1.6), 0.68);
    }
    for (const d of w.dogs) {
      if (d.x < vx0 - 60 || d.x > vx1 + 60 || d.y < vy0 - 60 || d.y > vy1 + 60) continue;
      const moving = Math.hypot(d.vx, d.vy) / 235;
      if (d.barkT > 0) {
        const big = 1 + 0.25 * d.tricks.bark, r = (150 + 230 * (1 - Math.max(0, d.barkT) / 0.45)) * big;
        g.strokeStyle = `rgba(255,255,255,${Math.max(0, d.barkT / 0.45) * 0.8})`;
        g.lineWidth = 5; g.beginPath(); g.arc(d.x, d.y, Math.min(r, 380 * big), 0, 6.283); g.stroke();
      }
      g.strokeStyle = d.isPlayer ? 'rgba(255,255,255,0.85)' : `hsla(${d.hue} 70% 60% / 0.7)`;
      g.lineWidth = d.isPlayer ? 3 : 2.5;
      g.beginPath(); g.arc(d.x, d.y, 19, 0, 6.283); g.stroke();
      drawDog(g, d.x, d.y, d.angle, d.look, d.hue, this.phase * (0.3 + moving * 1.2) + d.id);
      if (showNames && cam.k > 0.45) {
        g.font = '600 13px system-ui, sans-serif'; g.textAlign = 'center';
        g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.55)';
        g.strokeText(d.name, d.x, d.y - 26); g.fillStyle = d.isPlayer ? '#fff' : '#f0f0e6'; g.fillText(d.name, d.x, d.y - 26);
      }
    }
    // pen counters on top
    if (cam.k > 0.4) {
      g.font = '700 15px system-ui, sans-serif'; g.textAlign = 'center';
      for (const p of w.pens) {
        if (p.x + 200 < vx0 || p.x - 200 > vx1 || p.y + 200 < vy0 || p.y - 200 > vy1) continue;
        g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.fillStyle = '#fff';
        const tx = p.x - p.ux * (PEN_D / 2 - 22), ty = p.y - p.uy * (PEN_D / 2 - 22) + 5;
        g.strokeText(String(p.score), tx, ty); g.fillText(String(p.score), tx, ty);
        // whose pen is it: your own is labelled, rivals show the owner's name when zoomed in enough
        const own = p.id === player.pen && player.isPlayer;
        if (own || cam.k > 0.7) {
          g.font = own ? '800 12px system-ui, sans-serif' : '600 11px system-ui, sans-serif';
          g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.fillStyle = own ? '#ffe27a' : 'rgba(255,255,255,0.8)';
          const label = own ? 'YOUR PEN' : w.dogs[p.id].name;
          g.strokeText(label, tx, ty - 20); g.fillText(label, tx, ty - 20);
          g.font = '700 15px system-ui, sans-serif'; g.fillStyle = '#fff';
        }
      }
    }

    // score pops
    if (this.floaters.length) {
      g.textAlign = 'center'; g.font = '800 20px system-ui, sans-serif'; g.lineWidth = 4;
      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const f = this.floaters[i], age = (now - f.at) / 900;
        if (age >= 1) { this.floaters.splice(i, 1); continue; }
        g.globalAlpha = 1 - age * age;
        g.strokeStyle = 'rgba(0,0,0,0.6)'; g.fillStyle = f.col;
        g.strokeText(f.txt, f.x, f.y - 14 - age * 46); g.fillText(f.txt, f.x, f.y - 14 - age * 46);
      }
      g.globalAlpha = 1;
    }

    // night
    if (w.dark > 0.01) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      const px = (W / 2 + (player.x - cam.x) * cam.k) * dpr, py = (H / 2 + (player.y - cam.y) * cam.k) * dpr;
      const R = 330 * k;
      const grd = g.createRadialGradient(px, py, R * 0.25, px, py, R);
      grd.addColorStop(0, `rgba(6,10,38,${0.15 * w.dark})`);
      grd.addColorStop(1, `rgba(6,10,38,${0.74 * w.dark})`);
      g.fillStyle = grd;
      g.fillRect(0, 0, W * dpr, H * dpr);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    void CENTER; void inPen;
  }
}
