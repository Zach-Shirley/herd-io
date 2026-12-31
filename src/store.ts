// The player's profile: unlocked cosmetics, achievements and lifetime numbers.
import type { Level, MapId, Mode } from './sim';

export interface Achievement { id: string; name: string; desc: string; coat?: string; collar?: string }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_flock', name: 'First flock', desc: 'Pen your first sheep.', coat: 'rust' },
  { id: 'ten_pen', name: 'Full fold', desc: 'Have 10 sheep in your pen at once.', coat: 'snow' },
  { id: 'big_fold', name: 'Overflowing', desc: 'Have 25 sheep in your pen at once.' },
  { id: 'raider', name: 'Gate crasher', desc: 'Steal 5 sheep out of rival pens in one round.', coat: 'ember' },
  { id: 'night_watch', name: 'Night watch', desc: 'Scare off 3 wolves in one round.', coat: 'moss' },
  { id: 'round_win', name: 'Top dog', desc: 'Finish first in a timed round.', coat: 'midnight' },
  { id: 'hard_win', name: 'Best in the valley', desc: 'Finish first in a Hard timed round.', coat: 'aurora' },
  { id: 'veteran', name: 'Veteran', desc: 'Play 10 rounds.', collar: 'red' },
  { id: 'stampede', name: 'Stampede', desc: 'Bark with 25 sheep in range.', collar: 'gold' },
  { id: 'ram_wrangler', name: 'Ram wrangler', desc: 'Have 3 rams in your pen at once.', collar: 'neon' },
  { id: 'shepherd', name: 'Shepherd', desc: 'Pen 500 sheep in total.', collar: 'star' },
  { id: 'endless10', name: 'Long haul', desc: 'Last 10 minutes in Endless.', collar: 'crown' },
];

export interface Profile {
  v: 1;
  coat: string;
  collar: string;
  unlocked: Record<string, number>;
  rounds: number;
  wins: number;
  totalPenned: number;
  best: Record<string, number>;
  level: Level;
  mode: Mode;
  map: MapId;
  seenHints: Record<string, boolean>;
}

const KEY = 'herd-io.profile';
export function loadProfile(): Profile {
  // A first visit starts on Easy; a saved profile keeps the level it had.
  const base: Profile = { v: 1, coat: 'border', collar: 'plain', unlocked: {}, rounds: 0, wins: 0, totalPenned: 0, best: {}, level: 'easy', mode: 'timed', map: 'meadow', seenHints: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') return { ...base, ...raw, unlocked: { ...raw.unlocked }, best: { ...raw.best }, seenHints: { ...raw.seenHints } };
  } catch { /* corrupt save: start fresh */ }
  return base;
}
export function saveProfile(p: Profile) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage blocked */ }
}

export const unlockedCoats = (p: Profile) => ['border', ...ACHIEVEMENTS.filter(a => a.coat && p.unlocked[a.id]).map(a => a.coat!)];
export const unlockedCollars = (p: Profile) => ['plain', ...ACHIEVEMENTS.filter(a => a.collar && p.unlocked[a.id]).map(a => a.collar!)];
export const whoGives = (item: string) => ACHIEVEMENTS.find(a => a.coat === item || a.collar === item);
