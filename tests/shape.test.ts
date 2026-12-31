import { describe, it, expect } from 'vitest';
import { BALL_R, HOLES, WALL_T, inside, segments, zoneAt } from '../src/engine';
import { inPoly, round } from '../src/shape';
import { plants } from '../src/scenery';

const gap = (i: number, x: number, y: number) => Math.min(...segments(HOLES[i]).map(([x0, y0, x1, y1]) => {
  const dx = x1 - x0, dy = y1 - y0, u = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - dx * u, y - y0 - dy * u);
}));

describe('hole shapes', () => {
  it('no hole is a plain rectangle, and no two share an outline', () => {
    for (const h of HOLES) expect(h.outline.length, h.name).toBeGreaterThan(8);
    expect(new Set(HOLES.map(h => JSON.stringify(h.outline))).size).toBe(HOLES.length);
  });
  it('the tee, cup and pipe ends are clear of walls, water and sand', () => {
    HOLES.forEach((h, i) => { for (const p of [h.tee, h.cup, ...(h.pipes || []).map(q => q.b)]) {
      expect(inside(h, p), h.name).toBe(true);
      expect(gap(i, p.x, p.y), h.name).toBeGreaterThan(BALL_R + WALL_T / 2 + 4);
      const z = zoneAt(h, p); expect(z.water || z.sand, h.name).toBe(false);
    } });
  });
  it('rounding keeps the corner inside the original shape', () => {
    const sq: [number, number][] = [[0, 0], [100, 0], [100, 100], [0, 100]], r = round(sq, 30);
    expect(inPoly(r, 3, 3)).toBe(false); expect(inPoly(r, 50, 3)).toBe(true); expect(inPoly(r, 20, 20)).toBe(true);
  });
  it('nothing grows on the course', () => {
    HOLES.forEach((h, i) => { for (const p of plants(h, i)) expect(inPoly(h.outline, p.x, p.y) && !(h.islands || []).some(o => inPoly(o, p.x, p.y)), h.name).toBe(false); });
  });
});
