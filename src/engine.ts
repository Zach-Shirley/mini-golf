// Mini Golf rules and ball physics, seen from above.
// A hole is a walled green with a tee and a cup. It can also have bumpers, sand, water,
// slopes, a mound and a spinning bar. Hit the ball by choosing a direction and a power,
// and sink it in as few strokes as you can.

import { arc, blob, inPoly, lane, round, type P } from './shape.ts';

export type V = { x: number; y: number };
export type Seg = [number, number, number, number];
export type Zone =
  | { kind: 'sand' | 'water' | 'ice'; r?: [number, number, number, number]; pts?: P[]; ax?: undefined; ay?: undefined }   // a rectangle, or any closed shape
  | { kind: 'slope'; r: [number, number, number, number]; ax: number; ay: number }
  | { kind: 'mound'; cx: number; cy: number; rad: number; s: number };
export interface Bumper { x: number; y: number; r: number }
/** A one-way pipe: a ball rolling over `a` drops in and comes out of `b`, heading the way `dir` points. */
export interface Pipe { a: V; b: V; dir: [number, number] }
export interface Spinner { cx: number; cy: number; len: number; speed: number }
export interface Hole {
  name: string; par: number;
  outline: [number, number][];   // closed wall polygon
  walls?: Seg[];                  // extra walls inside
  islands?: [number, number][][]; // closed walls with planting inside: the ball goes round
  bumpers?: Bumper[];
  zones?: Zone[];
  spinner?: Spinner;
  pipes?: Pipe[];
  tee: V; cup: V;
}

export const BALL_R = 7;
export const CUP_R = 11;
export const WALL_T = 8;            // drawn wall thickness; the ball collides with its edge
export const MAX_SPEED = 430;       // speed of a full-power shot
export const FRICTION = 90;         // rolling slow-down on grass, per second
export const SAND_FRICTION = 520;
export const ICE_FRICTION = 22;      // ice: the ball barely slows
export const PIPE_R = 12;
export const SINK_SPEED = 175;      // faster than this and the ball lips out
export const STEP = 1 / 240;
const REST = 0.72;                  // wall bounce

export const HOLES: Hole[] = [
  { name: 'Straight start', par: 2, outline: round([[132, 525], [132, 215], [95, 165], [95, 42, 70], [285, 42, 70], [285, 165], [248, 215], [248, 525]], 45), tee: { x: 190, y: 470 }, cup: { x: 190, y: 105 } },
  { name: 'Corner', par: 3, outline: round([[60, 540], [60, 60, 150], [325, 60, 60], [325, 205, 60], [175, 205, 25], [175, 540]], 35), tee: { x: 117, y: 490 }, cup: { x: 270, y: 132 } },
  { name: 'Bumper alley', par: 3, outline: round([[125, 542], [125, 455], [55, 380], [55, 185], [120, 115], [120, 40], [260, 40], [260, 115], [325, 185], [325, 380], [255, 455], [255, 542]], 40), bumpers: [{ x: 125, y: 300, r: 18 }, { x: 255, y: 300, r: 18 }, { x: 190, y: 210, r: 18 }], tee: { x: 190, y: 490 }, cup: { x: 190, y: 92 } },
  { name: 'Sand trap', par: 3, outline: round([[110, 542], [65, 440], [60, 300], [95, 215], [65, 120], [120, 42], [265, 42], [320, 130], [292, 225], [322, 330], [305, 450], [265, 542]], 70), zones: [{ kind: 'sand', pts: blob(155, 285, 78, 44, 0.16, 1) }, { kind: 'sand', pts: blob(190, 72, 44, 13, 0.1) }], tee: { x: 190, y: 490 }, cup: { x: 190, y: 120 } },
  { name: 'The hill', par: 3, outline: round([[80, 542], [80, 405], [128, 378], [128, 222], [72, 185], [72, 42], [308, 42], [308, 185], [252, 222], [252, 378], [300, 405], [300, 542]], 50), zones: [{ kind: 'slope', r: [72, 222, 308, 378], ax: 0, ay: 150 }], tee: { x: 190, y: 490 }, cup: { x: 190, y: 108 } },
  { name: 'Water crossing', par: 3, outline: round([[50, 542], [50, 310], [115, 215], [115, 45], [330, 45], [330, 290], [265, 375], [265, 542]], 60), zones: [{ kind: 'water', pts: blob(105, 300, 52, 40, 0.14, 2) }, { kind: 'water', pts: blob(280, 290, 48, 42, 0.14, 0.5) }], tee: { x: 115, y: 490 }, cup: { x: 258, y: 112 } },
  { name: 'Zigzag', par: 3, outline: lane([[115, 545], [115, 410], [262, 280], [118, 160], [285, 88]], 94, 26), tee: { x: 115, y: 495 }, cup: { x: 258, y: 100 } },
  { name: 'Spinner gate', par: 3, outline: [...arc(190, 418, 122, -68, 248), ...arc(190, 162, 122, 112, 428)], spinner: { cx: 190, cy: 290, len: 32, speed: 1.5 }, tee: { x: 190, y: 480 }, cup: { x: 190, y: 120 } },
  { name: 'Volcano', par: 3, outline: [[122, 542], ...arc(190, 172, 132, 121, 419), [258, 542]], zones: [{ kind: 'mound', cx: 190, cy: 160, rad: 85, s: 230 }], bumpers: [{ x: 128, y: 365, r: 16 }, { x: 252, y: 365, r: 16 }], tee: { x: 190, y: 490 }, cup: { x: 190, y: 160 } },
  // the back nine: ice that barely slows the ball, and pipes that carry it somewhere else
  { name: 'Ice rink', par: 3, outline: round([[125, 542], [125, 455], [55, 425, 90], [55, 140, 90], [125, 112], [125, 42], [255, 42], [255, 112], [325, 140, 90], [325, 425, 90], [255, 455], [255, 542]], 30), zones: [{ kind: 'ice', pts: blob(190, 280, 112, 126, 0) }], tee: { x: 190, y: 495 }, cup: { x: 190, y: 92 } },
  { name: 'Slippery slope', par: 3, outline: lane([[140, 545], [140, 400], [235, 220], [235, 42]], 150, 55), zones: [{ kind: 'ice', r: [50, 210, 330, 400] }, { kind: 'slope', r: [50, 210, 330, 400], ax: 90, ay: 0 }], tee: { x: 140, y: 490 }, cup: { x: 205, y: 105 } },
  { name: 'Dogleg', par: 3, outline: lane([[258, 545], [258, 300], [118, 165], [118, 42]], 124, 50), zones: [{ kind: 'sand', pts: blob(238, 268, 52, 30, 0.12, 1) }], tee: { x: 258, y: 490 }, cup: { x: 118, y: 100 } },
  { name: 'Down the pipe', par: 3, outline: round([[55, 542], [55, 360], [115, 292, 14], [55, 225], [55, 95], [122, 42], [190, 82, 24], [258, 42], [325, 95], [325, 225], [265, 292, 14], [325, 360], [325, 542]], 48), walls: [[113, 292, 267, 292]], pipes: [{ a: { x: 112, y: 375 }, b: { x: 262, y: 225 }, dir: [0, -1] }], tee: { x: 232, y: 490 }, cup: { x: 132, y: 118 } },
  { name: 'Spin cycle', par: 3, outline: [[248, 542], ...arc(190, 285, 132, 64, -64), ...round([[248, 42], [132, 42]], 0), ...arc(190, 285, 132, 244, 116), [132, 542]], zones: [{ kind: 'ice', pts: blob(190, 350, 112, 52, 0) }], walls: [[58, 285, 145, 285], [235, 285, 322, 285]], spinner: { cx: 190, cy: 285, len: 38, speed: 2 }, tee: { x: 190, y: 495 }, cup: { x: 190, y: 98 } },
  { name: 'Pipe or putt', par: 3, outline: round([[55, 542], [55, 42], [325, 42], [325, 542]], 110), islands: [round([[128, 385], [128, 215], [238, 215], [238, 385]], 40)], walls: [[55, 300, 128, 300]], bumpers: [{ x: 262, y: 175, r: 14 }], pipes: [{ a: { x: 92, y: 350 }, b: { x: 92, y: 250 }, dir: [0.5, -1] }], tee: { x: 190, y: 490 }, cup: { x: 205, y: 108 } },
  { name: 'Frozen pond', par: 3, outline: round([[60, 542], [48, 400], [88, 290], [48, 180], [80, 42], [300, 42], [332, 180], [292, 290], [332, 400], [320, 542]], 60), zones: [{ kind: 'water', pts: blob(112, 290, 44, 48, 0.12, 1) }, { kind: 'water', pts: blob(268, 290, 44, 48, 0.12, 2.5) }, { kind: 'ice', pts: blob(190, 290, 36, 62, 0.06) }], tee: { x: 120, y: 490 }, cup: { x: 255, y: 110 } },
  { name: 'Bumper rink', par: 3, outline: round([[130, 545], [52, 410], [52, 170], [130, 38], [250, 38], [328, 170], [328, 410], [250, 545]], 16), zones: [{ kind: 'ice', pts: blob(190, 290, 118, 135, 0) }], bumpers: [{ x: 120, y: 360, r: 16 }, { x: 260, y: 360, r: 16 }, { x: 190, y: 270, r: 18 }, { x: 110, y: 200, r: 14 }, { x: 270, y: 200, r: 14 }], tee: { x: 190, y: 495 }, cup: { x: 190, y: 100 } },
  { name: 'Summit', par: 4, outline: round([[48, 542], [48, 368], [232, 352, 12], [232, 318, 12], [105, 300], [48, 225], [48, 100], [115, 40], [265, 40], [332, 100], [332, 542]], 60), zones: [{ kind: 'mound', cx: 190, cy: 150, rad: 80, s: 230 }, { kind: 'water', pts: blob(292, 405, 34, 24, 0.1) }, { kind: 'ice', pts: blob(150, 412, 88, 26, 0.05) }], pipes: [{ a: { x: 92, y: 462 }, b: { x: 288, y: 285 }, dir: [-1, -1] }], tee: { x: 165, y: 502 }, cup: { x: 190, y: 150 } },
];
export const COURSE = 9;           // holes 1-9 are the front nine, 10-18 the back nine
export const courseHoles = (c: number) => HOLES.slice(c * COURSE, c * COURSE + COURSE);
export const coursePar = (c: number) => courseHoles(c).reduce((a, h) => a + h.par, 0);
export const TOTAL_PAR = coursePar(0);

export function segments(h: Hole): Seg[] {
  const s: Seg[] = [];
  for (const o of [h.outline, ...(h.islands || [])]) for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if (a[0] !== b[0] || a[1] !== b[1]) s.push([a[0], a[1], b[0], b[1]]); }
  return s.concat(h.walls || []);
}
export function spinnerSeg(sp: Spinner, t: number): Seg {
  const a = sp.speed * t, c = Math.cos(a) * sp.len, s = Math.sin(a) * sp.len;
  return [sp.cx - c, sp.cy - s, sp.cx + c, sp.cy + s];
}
export function bounds(h: Hole) {
  const xs = h.outline.map(p => p[0]), ys = h.outline.map(p => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
const boxes = new WeakMap<P[], [number, number, number, number]>();
/** Is a point in a drawn shape? The box round it is checked first, which settles most cases. */
function inShape(pts: P[], p: V) {
  let b = boxes.get(pts);
  if (!b) { const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]); boxes.set(pts, b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]); }
  return inRect(p, b) && inPoly(pts, p.x, p.y);
}
const inRect = (p: V, r: number[]) => p.x >= r[0] && p.x <= r[2] && p.y >= r[1] && p.y <= r[3];
export function inside(h: Hole, p: V) {
  return inPoly(h.outline, p.x, p.y) && !(h.islands || []).some(o => inPoly(o, p.x, p.y));
}
export function zoneAt(h: Hole, p: V) {
  let sand = false, water = false, ice = false, ax = 0, ay = 0;
  for (const z of h.zones || []) {
    if (z.kind === 'mound') {
      const dx = p.x - z.cx, dy = p.y - z.cy, d = Math.hypot(dx, dy);
      if (d < z.rad && d > CUP_R + 2) { const k = z.s * (1 - d / z.rad * 0.4) / d; ax += dx * k; ay += dy * k; }
    } else if (z.r ? inRect(p, z.r) : z.kind !== 'slope' && z.pts ? inShape(z.pts, p) : false) {
      if (z.kind === 'sand') sand = true;
      else if (z.kind === 'water') water = true;
      else if (z.kind === 'ice') ice = true;
      else { ax += z.ax!; ay += z.ay!; }
    }
  }
  return { sand, water, ice, ax, ay };
}

export type Event = 'wall' | 'bumper' | 'sand' | 'lip' | 'pipe';
export interface Ball { x: number; y: number; vx: number; vy: number; moving: boolean; still?: { x: number; y: number; t: number } }
export type ShotEnd = { kind: 'sunk' } | { kind: 'water' } | { kind: 'rest' };

/** Advance the ball by one fixed step. Returns how the shot ended, if it did. */
export function stepBall(h: Hole, segs: Seg[], b: Ball, t: number, events?: (e: Event, power: number) => void): ShotEnd | null {
  const z = zoneAt(h, b);
  const sp = Math.hypot(b.vx, b.vy);
  const fr = z.sand ? SAND_FRICTION : z.ice ? ICE_FRICTION : FRICTION;
  b.vx += z.ax * STEP; b.vy += z.ay * STEP;
  const sp2 = Math.hypot(b.vx, b.vy);
  if (sp2 > 0) { const k = Math.max(0, sp2 - fr * STEP) / sp2; b.vx *= k; b.vy *= k; }
  b.x += b.vx * STEP; b.y += b.vy * STEP;
  // walls (and the spinning bar)
  const all = h.spinner ? segs.concat([spinnerSeg(h.spinner, t)]) : segs;
  const rad = BALL_R + WALL_T / 2;
  for (let n = 0; n < all.length; n++) {
    const [x0, y0, x1, y1] = all[n];
    if ((b.x < x0 - rad && b.x < x1 - rad) || (b.x > x0 + rad && b.x > x1 + rad) || (b.y < y0 - rad && b.y < y1 - rad) || (b.y > y0 + rad && b.y > y1 + rad)) continue;   // nowhere near
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
    const u = Math.max(0, Math.min(1, ((b.x - x0) * dx + (b.y - y0) * dy) / (L2 || 1)));
    const px = x0 + dx * u, py = y0 + dy * u;
    let nx = b.x - px, ny = b.y - py; const d = Math.hypot(nx, ny);
    if (d >= rad || d === 0) continue;
    nx /= d; ny /= d;
    b.x = px + nx * rad; b.y = py + ny * rad;
    let ux = 0, uy = 0;
    if (h.spinner && n === all.length - 1) { // the bar's own motion pushes the ball
      const w = h.spinner.speed, rx = px - h.spinner.cx, ry = py - h.spinner.cy;
      ux = -w * ry; uy = w * rx;
    }
    const rvx = b.vx - ux, rvy = b.vy - uy, vn = rvx * nx + rvy * ny;
    if (vn < 0) { b.vx -= (1 + REST) * vn * nx; b.vy -= (1 + REST) * vn * ny; events?.('wall', -vn); }
  }
  for (const bp of h.bumpers || []) {
    let nx = b.x - bp.x, ny = b.y - bp.y; const d = Math.hypot(nx, ny), r = bp.r + BALL_R;
    if (d >= r || d === 0) continue;
    nx /= d; ny /= d; b.x = bp.x + nx * r; b.y = bp.y + ny * r;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { const kick = Math.min(1.25, 1 + 40 / Math.max(40, -vn)); b.vx -= (1 + kick * 0.85) * vn * nx; b.vy -= (1 + kick * 0.85) * vn * ny; events?.('bumper', -vn); }
  }
  // pipes: in at a, out at b, keeping most of the speed
  for (const p of h.pipes || []) if (Math.hypot(b.x - p.a.x, b.y - p.a.y) < PIPE_R) {
    const sp0 = Math.max(90, Math.hypot(b.vx, b.vy) * 0.9), L = Math.hypot(p.dir[0], p.dir[1]);
    b.x = p.b.x; b.y = p.b.y; b.vx = p.dir[0] / L * sp0; b.vy = p.dir[1] / L * sp0;
    events?.('pipe', sp0); break;
  }
  // the cup
  const cx = b.x - h.cup.x, cy = b.y - h.cup.y, cd = Math.hypot(cx, cy);
  const speed = Math.hypot(b.vx, b.vy);
  if (cd < CUP_R) {
    if (speed < SINK_SPEED) return { kind: 'sunk' };
    // too fast: the ball skips over the lip, slowed and nudged a little
    if (cd < CUP_R * 0.6 && !(b as Ball & { lipped?: boolean }).lipped) { b.vx *= 0.82; b.vy *= 0.82; (b as Ball & { lipped?: boolean }).lipped = true; events?.('lip', speed); }
  } else (b as Ball & { lipped?: boolean }).lipped = false;
  if (zoneAt(h, b).water) return { kind: 'water' };
  // stop when slow and the ground isn't steep enough to keep it rolling
  const za = zoneAt(h, b), acc = Math.hypot(za.ax, za.ay);
  if (speed < 5 && acc <= (za.sand ? SAND_FRICTION : za.ice ? ICE_FRICTION : FRICTION)) { b.vx = 0; b.vy = 0; b.moving = false; b.still = undefined; return { kind: 'rest' }; }
  // a slope can hold the ball against a wall: it is also at rest when it hasn't moved for a second
  if (!b.still || Math.hypot(b.x - b.still.x, b.y - b.still.y) > 1) b.still = { x: b.x, y: b.y, t: 0 };
  else if ((b.still.t += STEP) >= 1) { b.vx = 0; b.vy = 0; b.moving = false; b.still = undefined; return { kind: 'rest' }; }
  void sp;
  return null;
}

/** Simulate a whole shot from a resting ball. Returns where it ended. */
export function simulate(h: Hole, from: V, angle: number, power: number, t0 = 0, maxT = 14) {
  const segs = segments(h);
  const b: Ball = { x: from.x, y: from.y, vx: Math.sin(angle) * power * MAX_SPEED, vy: -Math.cos(angle) * power * MAX_SPEED, moving: true };
  let t = t0;
  for (let i = 0; i < maxT / STEP; i++) {
    t += STEP;
    const e = stepBall(h, segs, b, t);
    if (e) return { end: e, x: b.x, y: b.y, t: t - t0 };
  }
  return { end: { kind: 'rest' } as ShotEnd, x: b.x, y: b.y, t: maxT };
}

/** Walking distance to the cup around the walls, on an 8px grid (for the bot). */
export function distanceField(h: Hole) {
  const C = 8, bb = bounds(h), W = Math.ceil((bb.x1 - bb.x0) / C) + 1, H = Math.ceil((bb.y1 - bb.y0) / C) + 1;
  const segs = segments(h).concat(h.spinner ? [] : []);
  const free = new Uint8Array(W * H);
  const clearR = BALL_R + WALL_T / 2 - 1;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = { x: bb.x0 + i * C, y: bb.y0 + j * C };
    if (!inside(h, p) || zoneAt(h, p).water) continue;
    let ok = true;
    for (const [x0, y0, x1, y1] of segs) {
      const dx = x1 - x0, dy = y1 - y0, u = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.y - y0) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(p.x - x0 - dx * u, p.y - y0 - dy * u) < clearR) { ok = false; break; }
    }
    for (const bp of h.bumpers || []) if (Math.hypot(p.x - bp.x, p.y - bp.y) < bp.r + BALL_R) ok = false;
    if (ok) free[j * W + i] = 1;
  }
  const dist = new Float64Array(W * H).fill(Infinity);
  const ci = Math.round((h.cup.x - bb.x0) / C), cj = Math.round((h.cup.y - bb.y0) / C);
  const q: number[] = [cj * W + ci]; dist[cj * W + ci] = 0;
  // simple Dijkstra-ish relaxation with a queue (good enough on a small grid)
  const relax = () => { while (q.length) {
    const k = q.shift()!, i = k % W, j = (k - i) / W;
    for (const [di, dj, w] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nk = nj * W + ni; if (!free[nk]) continue;
      const nd = dist[k] + w * C; if (nd < dist[nk]) { dist[nk] = nd; q.push(nk); }
    }
  } };
  relax();
  // a pipe's mouth is as close to the cup as the place it comes out
  for (let pass = 0; pass < 2; pass++) for (const p of h.pipes || []) {
    const bi = Math.round((p.b.x - bb.x0) / C), bj = Math.round((p.b.y - bb.y0) / C), via = dist[bj * W + bi];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (Math.hypot(bb.x0 + i * C - p.a.x, bb.y0 + j * C - p.a.y) < PIPE_R && via < dist[j * W + i]) { dist[j * W + i] = via; q.push(j * W + i); }
    relax();
  }
  return (p: V) => {
    const i = Math.round((p.x - bb.x0) / C), j = Math.round((p.y - bb.y0) / C);
    let best = Infinity;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      best = Math.min(best, dist[nj * W + ni] + Math.hypot(p.x - (bb.x0 + ni * C), p.y - (bb.y0 + nj * C)));
    }
    return best;
  };
}

/** A bot golfer: tries many directions and powers and takes the shot that ends nearest the cup (by walking distance). */
export function bestShot(h: Hole, from: V, t0 = 0, field = distanceField(h), angleStep = 2) {
  let best = { angle: 0, power: 0.5, score: Infinity, sunk: false };
  const powers = [0.12, 0.18, 0.25, 0.32, 0.4, 0.48, 0.56, 0.65, 0.75, 0.87, 1];
  for (let a = 0; a < 360; a += angleStep) {
    const ang = (a * Math.PI) / 180;
    for (const pw of powers) {
      const r = simulate(h, from, ang, pw, t0);
      let score: number;
      if (r.end.kind === 'sunk') score = -1000 + pw * 10;           // prefer gentle sinks
      else if (r.end.kind === 'water') score = 1e6;
      else score = field({ x: r.x, y: r.y });
      if (score < best.score) best = { angle: ang, power: pw, score, sunk: r.end.kind === 'sunk' };
    }
  }
  return best;
}

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
/** Play a hole with the bot; returns the strokes it needed (capped).
 *  With a random source, every shot is a little off (about ±2° and ±6% power), like a careful human. */
export function botPlay(h: Hole, maxStrokes = 6, noise?: () => number) {
  const field = distanceField(h);
  let pos = { ...h.tee }, t = 0;
  for (let s = 1; s <= maxStrokes; s++) {
    const shot = bestShot(h, pos, t, field);
    let { angle, power } = shot;
    if (noise) { angle += (noise() - 0.5) * 0.07; power = Math.min(1, power * (1 + (noise() - 0.5) * 0.12)); }
    const r = simulate(h, pos, angle, power, t);
    t += r.t + 1;
    if (r.end.kind === 'sunk') return s;
    if (r.end.kind === 'rest') pos = { x: r.x, y: r.y };
  }
  return maxStrokes + 1;
}

export function scoreName(strokes: number, par: number) {
  if (strokes === 1) return 'Hole in one!';
  const d = strokes - par;
  return d <= -2 ? 'Eagle!' : d === -1 ? 'Birdie!' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : d === 2 ? 'Double bogey' : `+${d}`;
}
export const MAX_STROKES = 8;
