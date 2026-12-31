import { beforeEach, expect, it, vi } from 'vitest';
import { loadProfile, saveProfile } from '../src/store';

beforeEach(() => {
  const kept: Record<string, string> = {};
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v; } });
});

it('a first visit starts on Easy, and a saved profile keeps its level', () => {
  const p = loadProfile();
  expect(p.level).toBe('easy');
  p.level = 'normal'; saveProfile(p);
  expect(loadProfile().level).toBe('normal');
});
