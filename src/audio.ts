// Small synthesised sounds. Nothing is created until the first sound after a tap.
let ctx: AudioContext | null = null;
let muted = false;
try { muted = localStorage.getItem('herd-io.muted') === '1'; } catch { /* storage blocked */ }
let last: Record<string, number> = {};

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try { localStorage.setItem('herd-io.muted', m ? '1' : '0'); } catch { /* storage blocked */ }
}

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(freq: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', to?: number) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + len + 0.03);
}

/** Skips a sound if the same one played very recently. */
function gate(name: string, ms: number): boolean {
  const n = performance.now();
  if (n - (last[name] ?? -1e9) < ms) return false;
  last[name] = n;
  return true;
}

export const sounds = {
  bark: () => { if (gate('bark', 120)) { tone(520, 0, 0.12, 0.13, 'sawtooth', 260); tone(430, 0.14, 0.14, 0.11, 'sawtooth', 210); } },
  bleat: () => { if (gate('bleat', 350)) tone(300 + Math.random() * 80, 0, 0.28, 0.035, 'sawtooth', 240); },
  penned: (combo = 0) => { if (gate('penned', 60)) tone(520 + Math.min(combo, 8) * 60, 0, 0.14, 0.1, 'triangle'); },
  lost: () => { if (gate('lost', 250)) tone(200, 0, 0.25, 0.08, 'triangle', 120); },
  howl: () => { if (gate('howl', 2000)) tone(300, 0, 1.3, 0.07, 'sine', 560); },
  night: () => tone(180, 0, 1.5, 0.05, 'sine', 130),
  unlock: () => [660, 880, 1320].forEach((f, i) => tone(f, i * 0.09, 0.3, 0.1, 'triangle')),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.5, 0.11, 'triangle')),
  end: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.14, 0.4, 0.09, 'triangle')),
  tick: () => { if (gate('tick', 500)) tone(900, 0, 0.05, 0.05); },
};
