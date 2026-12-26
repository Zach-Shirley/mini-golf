import { describe, it, expect } from 'vitest';
import { HOLES, MAX_SPEED, SINK_SPEED, coursePar, simulate, segments, stepBall, inside, scoreName, type Ball, type Hole } from '../src/engine';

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

describe('back nine hazards', () => {
  it('ice lets the ball roll much further than grass', () => {
    const long: Hole = { ...box, outline: [[0, -2000], [200, -2000], [200, 400], [0, 400]], cup: { x: 10, y: -1990 } };
    const grass = simulate(long, long.tee, 0, 0.3), ice = simulate({ ...long, zones: [{ kind: 'ice', r: [0, -2000, 200, 400] }] }, long.tee, 0, 0.3);
    expect(350 - ice.y).toBeGreaterThan((350 - grass.y) * 2);
  });
  it('a ball held against the wall by the icy slope comes to rest, and can be hit again', () => {
    const h = HOLES[10], segs = segments(h), b: Ball = { x: 250, y: 300, vx: 60, vy: 0, moving: true };
    const roll = () => { for (let i = 0; i < 30 * 240; i++) { const e = stepBall(h, segs, b, 0); if (e) return e.kind; } return 'still moving'; };
    expect(roll()).toBe('rest'); expect(b.moving).toBe(false); expect(b.x).toBeGreaterThan(275);
    b.vx = -300; b.moving = true;
    for (let i = 0; i < 60; i++) stepBall(h, segs, b, 0);
    expect(b.x).toBeLessThan(240);
    expect(roll()).toBe('rest');
  });
  it('a pipe carries the ball to its other end and sends it the way it points', () => {
    const piped: Hole = { ...box, cup: { x: 10, y: 10 }, pipes: [{ a: { x: 100, y: 250 }, b: { x: 150, y: 100 }, dir: [1, 0] }] };
    const r = simulate(piped, { x: 100, y: 350 }, 0, 0.4);
    expect(r.y).toBeLessThan(130); expect(r.x).toBeGreaterThan(150);
  });
  it('18 holes: front nine par 26, back nine par 28', () => {
    expect(HOLES.length).toBe(18); expect(coursePar(0)).toBe(26); expect(coursePar(1)).toBe(28);
  });
});
