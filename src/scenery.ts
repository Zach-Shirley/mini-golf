// What grows around each hole: trees, bushes and flowers on the front nine, snowy pines on the back nine.
// Placed by a fixed recipe, so a hole always looks the same, and never on or close to the course.
import { COURSE, bounds, inside, rng, segments, type Hole } from './engine';

type Plant = { x: number; y: number; r: number; kind: 'tree' | 'bush' | 'flower' | 'pine' | 'rock'; hue: number };
const cache = new Map<Hole, Plant[]>();

export function plants(h: Hole, index: number): Plant[] {
  const had = cache.get(h); if (had) return had;
  const b = bounds(h), segs = segments(h), next = rng(index * 7919 + 13), out: Plant[] = [], cold = index >= COURSE;
  for (let n = 0; n < 2200 && out.length < 240; n++) {
    // close to the course first, then further out along it: wide screens turn the hole sideways
    const reach = n < 600 ? 70 : 460, x = b.x0 - 100 + next() * (b.x1 - b.x0 + 200), y = b.y0 - reach + next() * (b.y1 - b.y0 + reach * 2), pick = next();
    const kind: Plant['kind'] = cold ? (pick < 0.72 ? 'pine' : pick < 0.86 ? 'rock' : 'bush') : pick < 0.4 ? 'tree' : pick < 0.68 ? 'bush' : 'flower';
    const r = kind === 'tree' ? 15 + next() * 11 : kind === 'pine' ? 12 + next() * 10 : kind === 'flower' ? 4 : 8 + next() * 5, hue = next();
    let gap = inside(h, { x, y }) ? -1 : Infinity;
    for (const [x0, y0, x1, y1] of segs) {
      const dx = x1 - x0, dy = y1 - y0, u = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
      gap = Math.min(gap, Math.hypot(x - x0 - dx * u, y - y0 - dy * u));
    }
    if (gap < r + 9 || out.some(p => Math.hypot(p.x - x, p.y - y) < p.r + r + 3)) continue;
    out.push({ x, y, r, kind, hue });
  }
  for (const o of h.islands || []) {   // a few plants on the island itself
    const cx = o.reduce((a, p) => a + p[0], 0) / o.length, cy = o.reduce((a, p) => a + p[1], 0) / o.length;
    out.push({ x: cx - 12, y: cy - 34, r: 20, kind: cold ? 'pine' : 'tree', hue: 0.3 }, { x: cx + 16, y: cy + 8, r: 17, kind: cold ? 'pine' : 'tree', hue: 0.7 }, { x: cx - 14, y: cy + 40, r: 11, kind: cold ? 'rock' : 'bush', hue: 0.5 });
  }
  out.sort((p, q) => p.y - q.y);
  cache.set(h, out); return out;
}

export function drawPlants(g: CanvasRenderingContext2D, list: Plant[]) {
  const disc = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  for (const { x, y, r, kind, hue } of list) {
    if (kind === 'flower') {
      const c = hue < 0.35 ? '#ff8fb0' : hue < 0.7 ? '#ffe08a' : '#d9c2ff';
      for (let k = 0; k < 5; k++) disc(x + Math.cos(k * 1.257 + hue) * 3.4, y + Math.sin(k * 1.257 + hue) * 3.4, 2.4, c);
      disc(x, y, 1.9, '#fff4cf'); continue;
    }
    disc(x + 3, y + 5, r, 'rgba(0,0,0,0.28)');
    if (kind === 'rock') { disc(x, y, r, '#5d6d7c'); disc(x - r * 0.2, y - r * 0.25, r * 0.68, '#8496a5'); disc(x - r * 0.25, y - r * 0.4, r * 0.4, '#e6f2fa'); continue; }
    if (kind === 'pine') {   // seen from above: stacked stars, snow on the top
      for (const [k, c] of [[1, '#1c4a42'], [0.72, '#28635a'], [0.42, '#e3f1f7']] as [number, string][]) {
        g.fillStyle = c; g.beginPath();
        for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + hue * 3 + k, q = r * k * (i % 2 ? 0.72 : 1); g.lineTo(x + Math.cos(a) * q, y - (1 - k) * 4 + Math.sin(a) * q); }
        g.closePath(); g.fill();
      }
      continue;
    }
    const [d, m, l] = kind === 'bush' ? ['#1f5a34', '#2c7742', '#43975a'] : hue < 0.16 ? ['#a8553a', '#cc7348', '#e79a63'] : ['#1b5230', '#287042', '#3d9257'];
    for (let k = 0; k < 6; k++) disc(x + Math.cos(k * 1.047 + hue * 6) * r * 0.52, y + Math.sin(k * 1.047 + hue * 6) * r * 0.52, r * 0.55, d);
    disc(x, y, r * 0.72, m); disc(x - r * 0.2, y - r * 0.25, r * 0.42, l);
  }
}
