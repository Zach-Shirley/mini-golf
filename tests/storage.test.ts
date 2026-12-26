import { describe, it, expect, afterEach, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); });
describe('storage', () => {
  it('a browser that blocks storage never stops the game', async () => {
    const no = () => { throw new Error('blocked'); };
    vi.stubGlobal('localStorage', { getItem: no, setItem: no, removeItem: no });
    const s = await import('../src/storage');
    expect(s.load('a')).toBe(null);
    expect(() => s.save('a', '1')).not.toThrow();
    expect(() => s.forget('a')).not.toThrow();
    vi.stubGlobal('document', { addEventListener() {} });
    const { getPrefs, setMusic } = await import('../src/audio');
    expect(getPrefs()).toEqual({ music: true, sfx: true });
    setMusic(false); expect(getPrefs().music).toBe(false);
  });
});
