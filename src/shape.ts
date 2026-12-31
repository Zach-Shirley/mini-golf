// Small tools for drawing a hole's outline: rounded corners, arcs, corridors that bend, and soft blobs for ponds and bunkers.
export type P = [number, number];

/** Rounds the corners of a closed polygon. A third number on a point sets that corner's own radius. */
export function round(pts: (P | [number, number, number])[], r = 30, steps = 5): P[] {
  const out: P[] = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], want = b[2] ?? r;
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const d = Math.min(want, la * 0.48, lc * 0.48);
    if (d < 2) { out.push([b[0], b[1]]); continue; }
    const p: P = [b[0] + (a[0] - b[0]) / la * d, b[1] + (a[1] - b[1]) / la * d], q: P = [b[0] + (c[0] - b[0]) / lc * d, b[1] + (c[1] - b[1]) / lc * d];
    for (let k = 0; k <= steps; k++) { const t = k / steps, u = 1 - t; out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]); }
  }
  return out;
}
/** Points along a circle from one angle to another, in degrees (0 is right, 90 is down). */
export function arc(cx: number, cy: number, r: number, from: number, to: number): P[] {
  const n = Math.max(3, Math.ceil(Math.abs(to - from) / 14)), out: P[] = [];
  for (let k = 0; k <= n; k++) { const a = (from + (to - from) * k / n) * Math.PI / 180; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return out;
}
/** A lane of even width that follows a bent line. */
export function lane(path: P[], w: number, r = 30): P[] {
  const side = (s: number) => path.map((p, i): P => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    const dir = (u: P, v: P) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; };
    const d0 = i ? dir(a, p) : dir(p, b), d1 = i < path.length - 1 ? dir(p, b) : d0;
    const nx = -(d0[1] + d1[1]), ny = d0[0] + d1[0], l = Math.hypot(nx, ny) || 1, k = (w / 2) / ((nx / l) * -d0[1] + (ny / l) * d0[0]);
    return [p[0] + s * nx / l * k, p[1] + s * ny / l * k];
  });
  return round([...side(1), ...side(-1).reverse()], r);
}
/** A soft, slightly uneven oval. */
export function blob(cx: number, cy: number, rx: number, ry: number, wob = 0.1, turn = 0): P[] {
  return Array.from({ length: 28 }, (_, k): P => {
    const a = k / 28 * Math.PI * 2, m = 1 + wob * (Math.sin(a * 2 + turn) * 0.6 + Math.sin(a * 3 + turn * 2) * 0.4);
    return [cx + Math.cos(a) * rx * m, cy + Math.sin(a) * ry * m];
  });
}
export function inPoly(o: P[], x: number, y: number) {
  let c = false;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    const [xi, yi] = o[i], [xj, yj] = o[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
