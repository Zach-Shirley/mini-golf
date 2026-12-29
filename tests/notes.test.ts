import { describe, it, expect } from 'vitest';
import { HOLES } from '../src/engine';
import { noteFor } from '../src/notes';

describe('notes', () => {
  it('each new thing is explained once, on the first hole that has it', () => {
    const at = HOLES.map((_, i) => noteFor(i)).map((n, i) => (n ? i + 1 : 0)).filter(Boolean);
    expect(at).toEqual([3, 4, 5, 6, 8, 9, 10, 13]);
    const lines = HOLES.map((_, i) => noteFor(i)).filter(Boolean);
    expect(new Set(lines).size).toBe(8);
  });
  it('notes are short enough for one line on a phone', () => {
    for (let i = 0; i < HOLES.length; i++) expect((noteFor(i) ?? '').length).toBeLessThanOrEqual(55);
  });
});
