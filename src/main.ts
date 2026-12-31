import './style.css';
import { BALL_R, COURSE, CUP_R, HOLES, MAX_SPEED, MAX_STROKES, PIPE_R, STEP, WALL_T, coursePar, bestShot, bounds, inside, scoreName, segments, spinnerSeg, stepBall, type Ball, type Hole, type Seg, type Zone } from './engine';
import { getPrefs, setMusic, setPlaying, setSfx, sfx, unlock } from './audio';
import { noteFor } from './notes';
import { drawPlants, plants } from './scenery';
import { forget, load, save } from './storage';
import { inPoly } from './shape.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('scene');
const g = cv.getContext('2d')!;
const KEY = 'mini-golf';
const readArr = (k: string): number[] => { try { const v = JSON.parse(load(`${KEY}.${k}`) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const store = {
  // the front nine keeps the keys from before the back nine existed, so old saves carry on
  best(c: number) { return Number(load(`${KEY}.best${c ? '.back' : ''}`)) || 0; },
  setBest(c: number, v: number) { save(`${KEY}.best${c ? '.back' : ''}`, String(v)); },
  get holeBest() { return readArr('holeBest'); },
  set holeBest(v: number[]) { save(`${KEY}.holeBest`, JSON.stringify(v)); },
  round(c: number): number[] | null { const r = readArr(c ? 'round.back' : 'round'); return r.length && r.length < COURSE ? r : null; },
  setRound(c: number, v: number[] | null) { const k = `${KEY}.round${c ? '.back' : ''}`; if (v) save(k, JSON.stringify(v)); else forget(k); },
};

type State = 'menu' | 'play' | 'paused' | 'end';
type Mode = 'round' | 'practice';
let state = 'menu' as State;
let mode = 'round' as Mode;
let hi = 0;                      // hole index (0-17)
let course = 0;                  // 0 front nine, 1 back nine
const first = () => course * COURSE;
let hole: Hole = HOLES[0];
let segs: Seg[] = segments(hole);
let ball: Ball = { x: 0, y: 0, vx: 0, vy: 0, moving: false };
let strokes = 0;
let card: number[] = [];         // strokes per finished hole this round
let prevBest = 0;                // best round before the one just finished
let lastRest = { x: 0, y: 0 };
let aim = 0, power = 0.5;
let holeT = 0, clock = 0, last = performance.now(), acc = 0;
let sinking = -1;                // >= 0 while the ball drops into the cup
let wallCool = 0;
let W = 0, H = 0, dpr = 1, K = 1, ox = 0, oy = 0;
let rot = false, vcx = 0, vcy = 0, bcx = 0, bcy = 0;   // rot: the hole is turned sideways to fit a landscape phone
let advanceLater: (() => void) | null = null;
let drag: { sx: number; sy: number; x: number; y: number } | null = null;
let kbAim = false;
let tooFast = false;             // this putt skipped over the cup
let pending = 0;                 // timer before the next hole
const flash = new Map<number, number>();
const trail: { x: number; y: number }[] = [];
const splash: { x: number; y: number; t: number }[] = [];

function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  layout();
}
function layout() {
  const b = bounds(hole), pad = 18;
  const top = 64, bottom = 64;
  const bw = b.x1 - b.x0 + pad * 2, bh = b.y1 - b.y0 + pad * 2;
  const kUp = Math.min((W - 20) / bw, (H - top - bottom) / bh);
  const kSide = Math.min((W - 20) / bh, (H - top - bottom) / bw);
  rot = bh > bw && kSide > kUp * 1.3;   // a tall hole on a wide, short screen: turn it so the cup points right
  K = rot ? kSide : kUp;
  bcx = (b.x0 + b.x1) / 2; bcy = (b.y0 + b.y1) / 2;
  vcx = W / 2; vcy = top + (H - top - bottom) / 2;
  ox = vcx - bcx * K; oy = vcy - bcy * K;
}
addEventListener('resize', resize);
const dragMax = () => Math.max(110, Math.min(W, H) * 0.3);

// ---------- drawing ----------
function zoneBox(z: Exclude<Zone, { kind: 'mound' }>): [number, number, number, number] {
  if (z.r) return z.r;
  const pts = (z.kind !== 'slope' && z.pts) || [], xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round) as [number, number, number, number];
}
function zonePath(z: Exclude<Zone, { kind: 'mound' }>, r: number) {
  if (z.kind !== 'slope' && z.pts) return poly(z.pts);
  const [x0, y0, x1, y1] = zoneBox(z); roundRect(x0, y0, x1 - x0, y1 - y0, r);
}
function poly(pts: [number, number][]) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cold = hi >= COURSE;
  g.fillStyle = cold ? '#16303c' : '#12301f'; g.fillRect(0, 0, W, H);
  g.translate(vcx, vcy); if (rot) g.rotate(Math.PI / 2); g.scale(K, K); g.translate(-bcx, -bcy);
  const b = bounds(hole);
  drawPlants(g, plants(hole, hi));
  // grass with stripes
  g.save(); poly(hole.outline); g.clip();
  g.fillStyle = '#3fae5a'; g.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  g.fillStyle = '#46b862';
  for (let y = b.y0; y < b.y1; y += 40) g.fillRect(b.x0, y, b.x1 - b.x0, 20);
  g.strokeStyle = 'rgba(16, 84, 44, 0.32)'; g.lineWidth = 30; poly(hole.outline); g.stroke();   // longer grass round the edge
  for (const z of hole.zones || []) {
    if (z.kind === 'mound') {
      const gr = g.createRadialGradient(z.cx, z.cy, 0, z.cx, z.cy, z.rad);
      gr.addColorStop(0, 'rgba(190,255,170,0.55)'); gr.addColorStop(1, 'rgba(190,255,170,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(z.cx, z.cy, z.rad, 0, 7); g.fill();
      g.strokeStyle = 'rgba(20,90,40,0.35)'; g.lineWidth = 2;
      for (const k of [0.98, 0.7, 0.42]) { g.beginPath(); g.arc(z.cx, z.cy, z.rad * k, 0, 7); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + clock * 0.2, r0 = z.rad * 0.45 + ((clock * 18) % 20); chevron(z.cx + Math.cos(a) * r0, z.cy + Math.sin(a) * r0, Math.cos(a), Math.sin(a)); }
      continue;
    }
    const [x0, y0, x1, y1] = zoneBox(z);
    if (z.kind === 'sand') {
      g.save(); zonePath(z, 14); g.fillStyle = '#e9d59a'; g.fill(); g.clip();
      g.strokeStyle = 'rgba(150,108,50,0.45)'; g.lineWidth = 7; zonePath(z, 14); g.stroke();
      g.fillStyle = 'rgba(160,120,60,0.35)';
      for (let i = 0; i < (x1 - x0) * (y1 - y0) / 140; i++) g.fillRect(x0 + ((i * 37) % (x1 - x0)), y0 + ((i * 53) % (y1 - y0)), 2, 2);
      g.restore();
    } else if (z.kind === 'ice') {
      g.save(); zonePath(z, 12); g.fillStyle = '#cfefff'; g.fill(); g.clip();
      g.strokeStyle = 'rgba(120,180,215,0.6)'; g.lineWidth = 6; zonePath(z, 12); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.5;
      for (let i = 0; i < (x1 - x0) * (y1 - y0) / 2600; i++) { const sx = x0 + 10 + ((i * 47) % (x1 - x0 - 20)), sy = y0 + 10 + ((i * 71) % (y1 - y0 - 20)); g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 9, sy - 6); g.lineTo(sx + 14, sy - 3); g.stroke(); }
      g.restore();
    } else if (z.kind === 'water') {
      g.strokeStyle = '#d9c98f'; g.lineWidth = 7; zonePath(z, 10); g.stroke();
      g.save(); zonePath(z, 10); g.fillStyle = '#2f86d0'; g.fill(); g.clip();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
      for (let y = y0 + 12; y < y1 - 6; y += 16) { g.beginPath(); for (let x = x0 + 6; x <= x1 - 6; x += 4) g.lineTo(x, y + Math.sin(x * 0.12 + clock * 3) * 2.5); g.stroke(); }
      if (!cold) for (const [px, py, pr] of [[0.36, 0.38, 7], [0.55, 0.62, 5.5]]) {   // lily pads
        const lx = x0 + (x1 - x0) * px, ly = y0 + (y1 - y0) * py + Math.sin(clock * 1.5 + px * 9);
        g.fillStyle = '#4fae62'; g.beginPath(); g.moveTo(lx, ly); g.arc(lx, ly, pr, 0.5, 6); g.fill();
      }
      g.restore();
    } else {
      g.fillStyle = 'rgba(20, 80, 30, 0.25)'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      const zx = z.ax ?? 0, zy = z.ay ?? 0, len = Math.hypot(zx, zy) || 1, dx = zx / len, dy = zy / len;
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2.5;
      const off = (clock * 20) % 40;
      for (let y = y0 + 20; y < y1; y += 40) for (let x = x0 + 25; x < x1; x += 50) chevron(x + dx * (off - 20), y + dy * (off - 20), dx, dy);
    }
  }
  g.restore();
  for (const o of hole.islands || []) { poly(o); g.fillStyle = cold ? '#1d3d4a' : '#1a4229'; g.fill(); }
  if (hole.islands) drawPlants(g, plants(hole, hi).filter(p => hole.islands!.some(o => inPoly(o, p.x, p.y))));
  // pipes: a dark mouth where the ball goes in, a rim and arrow where it comes out
  for (const p of hole.pipes || []) {
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(p.a.x, p.a.y + 3, PIPE_R + 4, 0, 7); g.fill();
    g.fillStyle = '#5b6b7a'; g.beginPath(); g.arc(p.a.x, p.a.y, PIPE_R + 4, 0, 7); g.fill();
    g.fillStyle = '#10161c'; g.beginPath(); g.arc(p.a.x, p.a.y, PIPE_R, 0, 7); g.fill();
    g.fillStyle = '#5b6b7a'; g.beginPath(); g.arc(p.b.x, p.b.y, PIPE_R, 0, 7); g.fill();
    g.fillStyle = '#93a4b4'; g.beginPath(); g.arc(p.b.x, p.b.y, PIPE_R - 4, 0, 7); g.fill();
    const L = Math.hypot(p.dir[0], p.dir[1]), dx = p.dir[0] / L, dy = p.dir[1] / L;
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2.5; chevron(p.b.x + dx * (20 + (clock * 14) % 10), p.b.y + dy * (20 + (clock * 14) % 10), dx, dy);
    g.setLineDash([3, 7]); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(p.a.x, p.a.y); g.lineTo(p.b.x, p.b.y); g.stroke(); g.setLineDash([]);
  }
  // tee mat
  g.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(hole.tee.x - 16, hole.tee.y - 10, 32, 20, 5); g.fill();
  // cup and flag
  g.fillStyle = '#0a1a10'; g.beginPath(); g.arc(hole.cup.x, hole.cup.y, CUP_R, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.5; g.stroke();
  const near = Math.hypot(ball.x - hole.cup.x, ball.y - hole.cup.y) < 60;
  g.globalAlpha = near ? 0.35 : 1;
  g.save(); g.translate(hole.cup.x, hole.cup.y); if (rot) g.rotate(-Math.PI / 2);   // the flag always stands up on screen
  g.fillStyle = '#f4f1e8'; g.fillRect(-1.5, -46, 3, 46);
  g.fillStyle = '#ff5a4a'; g.beginPath(); g.moveTo(1.5, -46);
  g.lineTo(26, -39 + Math.sin(clock * 4) * 2); g.lineTo(1.5, -32); g.fill();
  g.restore();
  g.globalAlpha = 1;
  // walls
  g.lineCap = 'round'; g.lineJoin = 'round';
  const drawWalls = (color: string, w: number, dy: number) => {
    g.strokeStyle = color; g.lineWidth = w;
    poly(hole.outline.map(([x, y]) => [x, y + dy] as [number, number])); g.stroke();
    for (const o of hole.islands || []) { poly(o.map(([x, y]) => [x, y + dy] as [number, number])); g.stroke(); }
    for (const [x0, y0, x1, y1] of hole.walls || []) { g.beginPath(); g.moveTo(x0, y0 + dy); g.lineTo(x1, y1 + dy); g.stroke(); }
  };
  drawWalls('rgba(0,0,0,0.25)', WALL_T, 3);
  drawWalls('#8a5a32', WALL_T, 0);
  drawWalls('#b07a48', 2.5, -1.5);
  // bumpers
  (hole.bumpers || []).forEach((bp, i) => {
    const f = flash.get(i) || 0, r = bp.r + f * 3;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(bp.x, bp.y + 3, r, 0, 7); g.fill();
    g.fillStyle = f > 0 ? '#ffd166' : '#e8443a'; g.beginPath(); g.arc(bp.x, bp.y, r, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(bp.x, bp.y, r * 0.62, 0, 7); g.fill();
    g.fillStyle = f > 0 ? '#ffd166' : '#e8443a'; g.beginPath(); g.arc(bp.x, bp.y, r * 0.32, 0, 7); g.fill();
  });
  // spinner
  if (hole.spinner) {
    const [x0, y0, x1, y1] = spinnerSeg(hole.spinner, holeT);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = WALL_T; g.beginPath(); g.moveTo(x0, y0 + 3); g.lineTo(x1, y1 + 3); g.stroke();
    g.strokeStyle = '#4aa3ff'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.fillStyle = '#ffd166'; g.beginPath(); g.arc(hole.spinner.cx, hole.spinner.cy, 6, 0, 7); g.fill();
  }
  // splashes
  for (const s of splash) { g.strokeStyle = `rgba(255,255,255,${Math.max(0, 1 - s.t)})`; g.lineWidth = 2; g.beginPath(); g.arc(s.x, s.y, 4 + s.t * 22, 0, 7); g.stroke(); }
  // aim guide
  if (state === 'play' && !ball.moving && sinking < 0 && !pending && (drag || kbAim)) {
    const len = 30 + power * 130, dx = Math.sin(aim), dy = -Math.cos(aim);
    g.strokeStyle = `rgba(255,255,255,${0.5 + power * 0.4})`; g.lineWidth = 3; g.setLineDash([2, 9]);
    g.beginPath(); g.moveTo(ball.x + dx * 12, ball.y + dy * 12); g.lineTo(ball.x + dx * len, ball.y + dy * len); g.stroke(); g.setLineDash([]);
    const ex = ball.x + dx * len, ey = ball.y + dy * len;
    g.fillStyle = power > 0.8 ? '#ff6a4a' : power > 0.5 ? '#ffd166' : '#b6f27a';
    g.beginPath(); g.moveTo(ex + dx * 8, ey + dy * 8); g.lineTo(ex - dy * 6, ey + dx * 6); g.lineTo(ex + dy * 6, ey - dx * 6); g.fill();
  }
  if (showHow()) drawDemo();
  // trail and ball
  for (let i = 0; i < trail.length; i++) { g.fillStyle = `rgba(255,255,255,${(i / trail.length) * 0.25})`; g.beginPath(); g.arc(trail[i].x, trail[i].y, BALL_R * 0.7, 0, 7); g.fill(); }
  const s = sinking >= 0 ? Math.max(0.15, 1 - sinking * 2.2) : 1;
  if (s > 0.15 || sinking < 0) {
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(ball.x + 2, ball.y + 3, BALL_R * s, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ball.x, ball.y, BALL_R * s, 0, 7); g.fill();
    g.fillStyle = '#dfe6e3'; g.beginPath(); g.arc(ball.x + 1.5 * s, ball.y + 1.5 * s, BALL_R * 0.55 * s, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ball.x - 2 * s, ball.y - 2 * s, BALL_R * 0.35 * s, 0, 7); g.fill();
  }
}
/** Before the very first putt: a fingertip pulls back from the ball again and again, and the aim arrow grows. */
const showHow = () => state === 'play' && hi === 0 && strokes === 0 && !store.holeBest[0] && !drag && !kbAim && !ball.moving && !pending;
function drawDemo() {
  const t = clock % 2.6, pull = Math.min(1, Math.max(0, (t - 0.4) / 1.1)), k = pull * pull * (3 - 2 * pull), gone = Math.max(0, (t - 2) / 0.3);
  if (gone >= 1) return;
  const a = aimAtCup(), dx = Math.sin(a), dy = -Math.cos(a), back = 14 + k * 24, len = 20 + k * 90;
  g.globalAlpha = 1 - gone;
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([2, 9]);
  g.beginPath(); g.moveTo(ball.x + dx * 12, ball.y + dy * 12); g.lineTo(ball.x + dx * len, ball.y + dy * len); g.stroke(); g.setLineDash([]);
  const ex = ball.x + dx * len, ey = ball.y + dy * len;
  g.fillStyle = '#ffd166'; g.beginPath(); g.moveTo(ex + dx * 8, ey + dy * 8); g.lineTo(ex - dy * 6, ey + dx * 6); g.lineTo(ex + dy * 6, ey - dx * 6); g.fill();
  const fx = ball.x - dx * back, fy = ball.y - dy * back;
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 5; g.beginPath(); g.moveTo(ball.x, ball.y); g.lineTo(fx, fy); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(fx, fy, 14, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(fx, fy, 9, 0, 7); g.fill();
  g.globalAlpha = 1;
}
function chevron(x: number, y: number, dx: number, dy: number) {
  const px = -dy, py = dx;
  g.beginPath(); g.moveTo(x - dx * 5 + px * 6, y - dy * 5 + py * 6); g.lineTo(x + dx * 3, y + dy * 3); g.lineTo(x - dx * 5 - px * 6, y - dy * 5 - py * 6); g.stroke();
}
function roundRect(x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ---------- loop ----------
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  if (state === 'play') {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP; holeT += STEP;
      if (ball.moving && sinking < 0) {
        const end = stepBall(hole, segs, ball, holeT, onEvent);
        if (end) shotEnded(end.kind);
      }
    }
    if (ball.moving) { trail.push({ x: ball.x, y: ball.y }); if (trail.length > 10) trail.shift(); } else if (trail.length) trail.shift();
    if (sinking >= 0) { sinking += dt; ball.x += (hole.cup.x - ball.x) * 0.3; ball.y += (hole.cup.y - ball.y) * 0.3; }
    if (kbAim && !ball.moving && sinking < 0) keyAim(dt);
  }
  wallCool = Math.max(0, wallCool - dt);
  for (const [k, v] of flash) { const n = v - dt * 4; if (n <= 0) flash.delete(k); else flash.set(k, n); }
  for (const s of splash) s.t += dt * 1.5;
  while (splash.length && splash[0].t > 1) splash.shift();
  const pw = $('power');
  pw.hidden = !(state === 'play' && (drag || kbAim) && !ball.moving && sinking < 0 && !pending);
  (pw.firstElementChild as HTMLElement).style.width = `${power * 100}%`;
  draw();
  requestAnimationFrame(frame);
}
function onEvent(e: string, p: number) {
  if (e === 'wall' && p > 25 && wallCool <= 0) { sfx('wall', p); wallCool = 0.06; }
  if (e === 'bumper') { sfx('bumper'); (hole.bumpers || []).forEach((bp, i) => { if (Math.hypot(ball.x - bp.x, ball.y - bp.y) < bp.r + BALL_R + 2) flash.set(i, 1); }); }
  if (e === 'lip') { sfx('lip'); tooFast = true; }
  if (e === 'pipe') sfx('pipe');
}
function shotEnded(kind: 'sunk' | 'water' | 'rest') {
  if (kind === 'water') {
    sfx('water'); splash.push({ x: ball.x, y: ball.y, t: 0 });
    strokes++; hud(); banner('Splash! +1');
    ball = { x: lastRest.x, y: lastRest.y, vx: 0, vy: 0, moving: false };
    trail.length = 0;
    if (strokes >= MAX_STROKES) holeDone(false);
    return;
  }
  if (kind === 'sunk') {
    ball.moving = false; sinking = 0; sfx('cup');
    const name = scoreName(strokes, hole.par);
    banner(name);
    if (strokes < hole.par) setTimeout(() => sfx('great'), 350);
    holeDone(true);
    return;
  }
  lastRest = { x: ball.x, y: ball.y };
  if (strokes >= MAX_STROKES) { banner('Picked up'); holeDone(false); return; }
  aim = aimAtCup();
  hint();
  tooFast = false;
}
function holeDone(sunk: boolean) {
  const n = Math.min(strokes, MAX_STROKES);
  const hb = store.holeBest;
  if (sunk && (!hb[hi] || n < hb[hi])) { hb[hi] = n; store.holeBest = hb; }
  if (mode === 'round') {
    card.push(n); store.setRound(course, card.length < COURSE ? card : null);
    if (card.length === COURSE) {   // the round is over: save it now, in case the player leaves before the scorecard
      const total = card.reduce((a, b) => a + b, 0);
      prevBest = store.best(course);
      if (!prevBest || total < prevBest) store.setBest(course, total);
    }
  }
  const advance = () => {
    if (mode === 'round' && card.length < COURSE) loadHole(first() + card.length);
    else showEnd(sunk);
  };
  pending = window.setTimeout(() => {
    if (state === 'paused') { advanceLater = advance; return; }   // finish moving on after Resume
    pending = 0;
    if (state === 'play') advance();
  }, 1700);
  hud();
}
function aimAtCup() { return Math.atan2(hole.cup.x - ball.x, -(hole.cup.y - ball.y)); }
function shoot(a: number, p: number) {
  if (state !== 'play' || ball.moving || sinking >= 0 || pending) return;
  p = Math.max(0.05, Math.min(1, p));
  aim = a; power = p;
  lastRest = { x: ball.x, y: ball.y };
  ball.vx = Math.sin(a) * p * MAX_SPEED; ball.vy = -Math.cos(a) * p * MAX_SPEED; ball.moving = true;
  strokes++; sfx('putt', p); hud(); $('hint').hidden = true;
}
function hud() {
  $('h-hole').textContent = mode === 'round' ? `${hi + 1}/${first() + COURSE}` : String(hi + 1);
  $('h-par').textContent = String(hole.par);
  $('h-strokes').textContent = String(strokes);
  const tot = $('p-total');
  tot.hidden = mode !== 'round';
  const played = card.reduce((a, b) => a + b, 0), parSoFar = HOLES.slice(first(), first() + card.length).reduce((a, h) => a + h.par, 0), d = played - parSoFar;
  $('h-total').textContent = d === 0 ? 'Even' : d > 0 ? `+${d}` : String(d);
  tot.classList.toggle('under', d < 0); tot.classList.toggle('over', d > 0);
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
function hint() {
  const h = $('hint');
  const fresh = !store.holeBest[hi];   // only on holes this player hasn't finished yet
  const text = strokes === 0 && hi === 0 ? (matchMedia('(pointer: coarse)').matches ? 'Pull back from the ball and let go' : 'Drag back from the ball and let go (or ← → ↑ ↓ Space)')
    : tooFast && fresh ? 'Too fast! The ball skipped over the cup'
    : strokes === 0 && fresh ? noteFor(hi) : null;
  h.textContent = text ?? ''; h.hidden = !text;
}

// ---------- states ----------
function loadHole(i: number) {
  hi = i; hole = HOLES[i]; segs = segments(hole); layout();
  ball = { x: hole.tee.x, y: hole.tee.y, vx: 0, vy: 0, moving: false };
  lastRest = { ...hole.tee }; strokes = 0; tooFast = false; holeT = 0; acc = 0; sinking = -1; trail.length = 0; drag = null;
  aim = aimAtCup(); power = 0.5;
  hud(); hint();
  banner(`Hole ${i + 1}: ${hole.name}`);
}
function startRound(resume = false, c = course) {
  mode = 'round'; course = c; card = resume ? store.round(c) || [] : []; store.setRound(c, card.length ? card : null);
  begin(first() + card.length);
}
function practice(i: number) { mode = 'practice'; card = []; begin(i); }
function begin(i: number) {
  clearTimeout(pending); pending = 0; advanceLater = null;
  state = 'play'; hideAll(); $('hud').hidden = false; setPlaying(true); sfx('start');
  loadHole(i);
}
function showEnd(sunk: boolean) {
  state = 'end'; setPlaying(false); $('hud').hidden = true; $('hint').hidden = true; drag = null;
  const card2 = $('end-card'), on = mode === 'round' && !course;   // the front nine leads on to the back nine
  $('end-other').hidden = !on; $('end-other').classList.toggle('primary', on); $('end-primary').classList.toggle('primary', !on);
  if (mode === 'round') {
    const par = coursePar(course), holes = HOLES.slice(first(), first() + COURSE);
    const total = card.reduce((a, b) => a + b, 0), d = total - par, prev = prevBest, record = !prev || total < prev;
    $('end-title').textContent = course ? 'Back nine done!' : 'Front nine done!';
    $('end-score').textContent = `${total}`;
    $('end-text').textContent = `${d === 0 ? 'Level with par' : d < 0 ? `${-d} under par` : `${d} over par`} (par ${par}).` + (record && prev ? ` New best round (was ${prev})!` : record ? ' Your first round!' : ` Best round: ${prev}.`);
    card2.innerHTML = `<table class="card"><tr><th>Hole</th>${holes.map((_, i) => `<th>${first() + i + 1}</th>`).join('')}<th>Tot</th></tr>
      <tr><td>Par</td>${holes.map(h => `<td>${h.par}</td>`).join('')}<td>${par}</td></tr>
      <tr class="tot"><td>You</td>${card.map((n, i) => `<td class="${n < holes[i].par ? 'u' : n > holes[i].par ? 'o' : 'e'}">${n}</td>`).join('')}<td>${total}</td></tr></table>`;
    $('end-primary').textContent = 'Play again';
    $('end-secondary').textContent = 'Menu';
  } else {
    $('end-title').textContent = `Hole ${hi + 1}: ${hole.name}`;
    $('end-score').textContent = sunk ? `${strokes}` : '—';
    $('end-text').textContent = sunk ? `${scoreName(strokes, hole.par)} (par ${hole.par}). Best: ${store.holeBest[hi]}.` : `Picked up after ${MAX_STROKES} strokes. Par is ${hole.par}.`;
    card2.innerHTML = '';
    $('end-primary').textContent = 'Try again';
    $('end-secondary').textContent = hi < HOLES.length - 1 ? 'Next hole' : 'Holes';
  }
  show('end');
}
function pause() { if (state !== 'play') return; state = 'paused'; drag = null; setPlaying(false); show('paused'); (document.activeElement as HTMLElement | null)?.blur(); }
function resume() { if (state !== 'paused') return; state = 'play'; hideAll(); setPlaying(true); last = performance.now(); acc = 0; if (advanceLater) { const a = advanceLater; advanceLater = null; pending = 0; a(); } }
const OVERLAYS = ['menu', 'holes', 'how', 'paused', 'end'];
function show(id: string) { for (const o of OVERLAYS) $(o).hidden = o !== id; $(id).querySelector<HTMLElement>('.btn.primary, .level')?.focus({ preventScroll: true }); }
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() { const p = getPrefs(); $('music-btn').setAttribute('aria-pressed', String(p.music)); $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); }
function openMenu() {
  clearTimeout(pending); pending = 0; advanceLater = null;
  state = 'menu'; setPlaying(false); $('hud').hidden = true; $('hint').hidden = true; drag = null;
  hi = 0; hole = HOLES[0]; segs = segments(hole); layout(); ball = { x: hole.tee.x, y: hole.tee.y, vx: 0, vy: 0, moving: false }; sinking = -1;
  for (const c of [0, 1]) {
    const r = store.round(c), b = $(c ? 'continue-back' : 'continue');
    b.hidden = !r; if (r) b.textContent = `Continue ${c ? 'back' : 'front'} nine (hole ${c * COURSE + r.length + 1})`;
  }
  const hb = store.holeBest.filter(Boolean).length, bests = [0, 1].map(c => store.best(c) ? `${c ? 'Back' : 'Front'} nine best ${store.best(c)} (par ${coursePar(c)})` : '').filter(Boolean);
  $('records').textContent = bests.length ? bests.join(' · ') : hb ? `${hb} holes practised` : '';
  syncToggles(); show('menu');
}
/** A small map of a hole for the picker. */
function miniMap(h: Hole) {
  const path = (o: [number, number][]) => `M${o.map(p => p.map(Math.round).join(' ')).join('L')}Z`, col: Record<string, string> = { sand: '#e9d59a', water: '#3f97e0', ice: '#cfefff', slope: '#2f8a48' };
  const id = `m${HOLES.indexOf(h)}`;
  const zones = (h.zones || []).map(z => z.kind === 'mound' ? `<circle cx="${z.cx}" cy="${z.cy}" r="${z.rad}" fill="#8ed68a"/>` : z.r ? `<rect x="${z.r[0]}" y="${z.r[1]}" width="${z.r[2] - z.r[0]}" height="${z.r[3] - z.r[1]}" fill="${col[z.kind]}"/>` : `<path d="${path((z.kind !== 'slope' && z.pts) || [])}" fill="${col[z.kind]}"/>`).join('');
  const walls = [...(h.walls || []).map(w => `M${w[0]} ${w[1]}L${w[2]} ${w[3]}`), ...(h.islands || []).map(path)].join('');
  return `<svg class="map" viewBox="36 28 308 528" aria-hidden="true"><clipPath id="${id}"><path d="${path(h.outline)}"/></clipPath><path d="${path(h.outline)}" fill="#46b862"/><g clip-path="url(#${id})">${zones}</g><path d="${path(h.outline)}${walls}" fill="none" stroke="#c08a58" stroke-width="13" stroke-linejoin="round"/>${(h.bumpers || []).map(p => `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="#e8443a"/>`).join('')}<circle cx="${h.cup.x}" cy="${h.cup.y}" r="17" fill="#0a1a10"/><circle cx="${h.tee.x}" cy="${h.tee.y}" r="14" fill="#fff"/></svg>`;
}
function openHoles() {
  const hb = store.holeBest;
  $('hole-grid').innerHTML = HOLES.map((h, i) => `${i % COURSE ? '' : `<h3 class="nine">${i ? 'Back nine' : 'Front nine'}</h3>`}<button class="level" type="button" data-i="${i}">${miniMap(h)}<b>${i + 1}</b><span>${h.name}</span><em>par ${h.par}</em><span class="best">${hb[i] ? `best ${hb[i]}` : '—'}</span></button>`).join('');
  $('hole-grid').querySelectorAll<HTMLButtonElement>('.level').forEach(b => b.addEventListener('click', () => { unlock(); sfx('click'); practice(Number(b.dataset.i)); }));
  show('holes');
}

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('play', () => startRound(false, 0));
click('play-back', () => startRound(false, 1));
click('continue', () => startRound(true, 0));
click('continue-back', () => startRound(true, 1));
click('practice-btn', openHoles);
click('holes-back', openMenu);
click('how-btn', () => show('how'));
click('how-close', openMenu);
click('pause', pause);
click('resume', resume);
click('retry', () => { if (mode === 'round') { card = card.slice(0, hi - first()); } begin(hi); });
click('quit', openMenu);
click('end-primary', () => (mode === 'round' ? startRound(false) : practice(hi)));
click('end-other', () => startRound(true, 1));   // carries on with a back nine left half played
click('end-secondary', () => (mode === 'round' ? openMenu() : hi < HOLES.length - 1 ? practice(hi + 1) : openHoles()));
click('music-btn', () => { setMusic(!getPrefs().music); syncToggles(); });
click('sfx-btn', () => { setSfx(!getPrefs().sfx); syncToggles(); });

// ---------- input: pull back and let go ----------
const canShoot = () => state === 'play' && !ball.moving && sinking < 0 && !pending;
cv.addEventListener('pointerdown', e => {
  unlock();
  if (!canShoot()) return;
  drag = { sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY }; kbAim = false;
  try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
});
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  drag.x = e.clientX; drag.y = e.clientY;
  const dx = drag.sx - drag.x, dy = drag.sy - drag.y, d = Math.hypot(dx, dy);
  if (d > 6) { aim = Math.atan2(dx, -dy) - (rot ? Math.PI / 2 : 0); power = Math.min(1, d / dragMax()); }
});
const endDrag = () => {
  if (!drag) return;
  const d = Math.hypot(drag.sx - drag.x, drag.sy - drag.y);
  drag = null;
  if (d >= 14 && canShoot()) shoot(aim, power);
};
cv.addEventListener('pointerup', endDrag);

cv.addEventListener('pointercancel', () => { drag = null; });

const held = new Set<string>();
function keyAim(dt: number) {
  if (held.has('ArrowLeft') || held.has('KeyA')) aim -= (held.has('ShiftLeft') ? 0.25 : 1.1) * dt;
  if (held.has('ArrowRight') || held.has('KeyD')) aim += (held.has('ShiftLeft') ? 0.25 : 1.1) * dt;
  if (held.has('ArrowUp') || held.has('KeyW')) power = Math.min(1, power + 0.7 * dt);
  if (held.has('ArrowDown') || held.has('KeyS')) power = Math.max(0.05, power - 0.7 * dt);
}
const AIM_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
addEventListener('keydown', e => {
  unlock();
  if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') return pause(); if (state === 'paused') return resume(); if (!$('how').hidden || !$('holes').hidden) return openMenu(); }
  if (state !== 'play') { if (state === 'end' && e.code === 'Enter' && document.activeElement === document.body) $('end-primary').click(); return; }
  if (AIM_KEYS.includes(e.code)) {
    e.preventDefault(); held.add(e.code); if (!kbAim) { kbAim = true; $('hint').hidden = true; }
    if (!e.repeat && canShoot()) {   // a quick tap still nudges the aim or power a little
      const fine = held.has('ShiftLeft') ? 0.3 : 1;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') aim -= 0.035 * fine;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') aim += 0.035 * fine;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') power = Math.min(1, power + 0.04);
      if (e.code === 'ArrowDown' || e.code === 'KeyS') power = Math.max(0.05, power - 0.04);
    }
  }
  if (e.code === 'ShiftLeft') held.add(e.code);
  if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); if (canShoot()) { kbAim = true; shoot(aim, power); } }
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => { held.clear(); pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
(window as unknown as Record<string, unknown>).__golf = {
  get state() { return state; }, get hole() { return hi; }, get ball() { return ball; }, get strokes() { return strokes; }, get card() { return card; },
  get layout() { return { K, ox, oy, rot, dragMax: dragMax() }; }, toScreen: (x: number, y: number) => { const dx = (x - bcx) * K, dy = (y - bcy) * K; return rot ? { x: vcx - dy, y: vcy + dx } : { x: vcx + dx, y: vcy + dy }; }, rotAngle: () => (rot ? Math.PI / 2 : 0), get holeT() { return holeT; }, get busy() { return !canShoot(); },
  bestShot: () => bestShot(hole, ball, holeT), inside: (x: number, y: number) => inside(hole, { x, y }),
};

resize();
openMenu();
requestAnimationFrame(frame);
