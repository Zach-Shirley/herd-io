import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it('loads and can be muted when the browser blocks storage', async () => {
  const blocked = () => { throw new Error('storage blocked'); };
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
  const audio = await import('../src/audio');
  expect(audio.isMuted()).toBe(false);
  audio.setMuted(true);
  expect(audio.isMuted()).toBe(true);
});

it('still remembers a saved mute', async () => {
  vi.stubGlobal('localStorage', { getItem: () => '1', setItem: () => {} });
  expect((await import('../src/audio')).isMuted()).toBe(true);
});
