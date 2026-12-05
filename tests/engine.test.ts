import { describe, it, expect } from 'vitest';
import { HOLES, MAX_SPEED, SINK_SPEED, simulate, segments, stepBall, inside, scoreName, type Hole } from '../src/engine';

const box: Hole = { name: 'box', par: 2, outline: [[0, 0], [200, 0], [200, 400], [0, 400]], tee: { x: 100, y: 350 }, cup: { x: 100, y: 50 } };

describe('mini golf physics', () => {
  it('every hole: tee and cup inside the walls, pars between 2 and 4', () => {
    for (const h of HOLES) {
      expect(inside(h, h.tee)).toBe(true); expect(inside(h, h.cup)).toBe(true);
      expect(h.par).toBeGreaterThanOrEqual(2); expect(h.par).toBeLessThanOrEqual(4);
    }
  });
  it('a gentle straight putt drops in the cup; a very hard one skips over it', () => {
    expect(simulate(box, box.tee, 0, 0.62).end.kind).toBe('sunk');
    const long: Hole = { ...box, outline: [[0, -900], [200, -900], [200, 400], [0, 400]] };   // no back wall to bounce off
    const hard = simulate(long, long.tee, 0, 1);
    expect(hard.end.kind).toBe('rest'); expect(hard.y).toBeLessThan(0);
  });
  it('the ball bounces off walls and stays inside', () => {
    const r = simulate(box, { x: 100, y: 200 }, Math.PI / 2, 1);
    expect(r.end.kind).toBe('rest'); expect(inside(box, r)).toBe(true);
    expect(r.x).toBeLessThan(200); expect(r.x).toBeGreaterThan(0);
  });
  it('sand slows the ball much more than grass', () => {
    const sandy: Hole = { ...box, zones: [{ kind: 'sand', r: [0, 0, 200, 300] }], cup: { x: 10, y: 10 } };
    const grass = simulate({ ...box, cup: { x: 10, y: 10 } }, { x: 100, y: 350 }, 0, 0.5);
    const sand = simulate(sandy, { x: 100, y: 350 }, 0, 0.5);
    expect(350 - sand.y).toBeLessThan((350 - grass.y) * 0.6);
  });
  it('rolling into water ends the shot in the water', () => {
    const wet: Hole = { ...box, zones: [{ kind: 'water', r: [0, 150, 200, 200] }] };
    expect(simulate(wet, wet.tee, 0, 0.8).end.kind).toBe('water');
  });
  it('a slope pushes a resting ball downhill', () => {
    const hill: Hole = { ...box, zones: [{ kind: 'slope', r: [0, 100, 200, 300], ax: 0, ay: 150 }] };
    const b = { x: 100, y: 200, vx: 0, vy: 0, moving: true };
    for (let i = 0; i < 240; i++) stepBall(hill, segments(hill), b, i / 240);
    expect(b.y).toBeGreaterThan(220);
  });
  it('bumpers bounce the ball back faster than a wall would', () => {
    const bump: Hole = { ...box, bumpers: [{ x: 100, y: 200, r: 18 }] };
    const b = { x: 100, y: 260, vx: 0, vy: -200, moving: true };
    for (let i = 0; i < 60 && b.vy < 0; i++) stepBall(bump, segments(bump), b, 0);
    expect(b.vy).toBeGreaterThan(150);
  });
  it('the sink speed is below a full-power shot', () => { expect(SINK_SPEED).toBeLessThan(MAX_SPEED); });
  it('score names', () => {
    expect(scoreName(1, 3)).toBe('Hole in one!'); expect(scoreName(2, 3)).toBe('Birdie!'); expect(scoreName(3, 3)).toBe('Par'); expect(scoreName(4, 3)).toBe('Bogey');
  });
});
