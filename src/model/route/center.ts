import type { AssetDef } from '../../assets/defs';
import { localOutline, toWorld } from '../shape';
import type { AssetObject, MapObject } from '../types';
import { type Grid, cellAt } from './cells';

/**
 * Walking directions: each straight stretch of a route moved to the exact
 * middle of the gap it passes through (between a room and an open office,
 * say). The search works on squares several px across, so on its own a line
 * can sit half a square or more to one side; people read a directions line
 * like a GPS line and expect it dead center. Entry point: src/model/route.ts.
 */

/** Gaps up to this wide (map px, about 40 ft) have a middle worth keeping to; past it the line is in the open. */
const MAX_GAP = 200;
/** The most a stretch is moved (map px). The search already keeps near the middle; this only finishes the job. */
const MAX_SHIFT = 30;
/** Stretches shorter than this many squares are corners and joins, not lines that pass between things. */
const MIN_RUN = 4;

/**
 * The outline of everything a route keeps clear of, as flat [x1, y1, x2, y2]
 * edges in map px: what the line is centered between.
 */
export function outlineEdges(objects: { o: MapObject; def?: AssetDef }[]): Float64Array {
  const out: number[] = [];
  for (const { o, def } of objects) {
    const a = o as AssetObject;
    const outline = def?.outline && def.outline !== 'rect' ? def.outline : undefined;
    const rings = localOutline({
      width: o.width,
      height: o.height,
      outline,
      band: a.band ?? def?.band,
      cuts: o.cuts,
      curve: outline === 'arc' ? a.curve : undefined,
    });
    for (const r of rings)
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const [x1, y1] = toWorld(o, r[j], r[j + 1]);
        const [x2, y2] = toWorld(o, r[i], r[i + 1]);
        out.push(x1, y1, x2, y2);
      }
  }
  return Float64Array.from(out);
}

/** How far (map px) a ray from (px, py) along (dx, dy) goes before it meets one of `edges`; Infinity if it doesn't. */
function rayHit(edges: number[], px: number, py: number, dx: number, dy: number): number {
  let best = Infinity;
  for (let k = 0; k < edges.length; k += 4) {
    const ex = edges[k + 2] - edges[k],
      ey = edges[k + 3] - edges[k + 1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const wx = edges[k] - px,
      wy = edges[k + 1] - py;
    const t = (wx * ey - wy * ex) / den;
    const s = (wx * dy - wy * dx) / den;
    if (t > 1e-6 && s >= 0 && s <= 1 && t < best) best = t;
  }
  return best;
}

/** Where the line through (px, py) along (ux, uy) meets the line through (ax, ay) along (vx, vy); null if they're near parallel. */
function meet(px: number, py: number, ux: number, uy: number, ax: number, ay: number, vx: number, vy: number) {
  const den = ux * vy - uy * vx;
  if (Math.abs(den) < 0.2) return null;
  const t = ((ax - px) * vy - (ay - py) * vx) / den;
  return [px + ux * t, py + uy * t];
}

/** Nothing solid and no wall under the straight line between two points. */
function walkable(g: Grid, cost: Uint8Array, ax: number, ay: number, bx: number, by: number): boolean {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / (g.cell * 0.5));
  for (let s = 0; s <= steps; s++) {
    const i = cellAt(g, ax + ((bx - ax) * s) / Math.max(1, steps), ay + ((by - ay) * s) / Math.max(1, steps));
    if (i < 0 || cost[i] === 0 || g.wall[i] || g.spaceOnly[i]) return false;
  }
  return true;
}

/**
 * Moves each straight stretch between two corners of `p` (flat x, y points)
 * to the middle of the narrowest gap along it, keeping the stretches either
 * side on their own lines. The first and last stretches stay put: they start
 * and end on the places themselves. A move is kept only when the line stays
 * walkable and comes no closer to anything than before, except toward a middle.
 */
export function centerRuns(g: Grid, cost: Uint8Array, p: number[]): number[] {
  const pts = p.slice();
  const n = pts.length / 2;
  for (let s = 1; s + 2 < n; s++) {
    const a = s * 2,
      b = a + 2;
    const ax = pts[a],
      ay = pts[a + 1],
      bx = pts[b],
      by = pts[b + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < MIN_RUN * g.cell) continue;
    const ux = (bx - ax) / len,
      uy = (by - ay) / len;
    const nx = -uy,
      ny = ux;
    // Only the edges near this stretch.
    const lo = [Math.min(ax, bx) - MAX_GAP, Math.min(ay, by) - MAX_GAP];
    const hi = [Math.max(ax, bx) + MAX_GAP, Math.max(ay, by) + MAX_GAP];
    const near: number[] = [];
    const all = g.edges;
    for (let k = 0; k < all.length; k += 4) {
      const [x1, y1, x2, y2] = [all[k], all[k + 1], all[k + 2], all[k + 3]];
      if (Math.max(x1, x2) < lo[0] || Math.min(x1, x2) > hi[0] || Math.max(y1, y2) < lo[1] || Math.min(y1, y2) > hi[1])
        continue;
      near.push(x1, y1, x2, y2);
    }
    // The gap either side at each point along the stretch (not at its very ends, where it turns).
    const sides: [number, number][] = [];
    const steps = Math.floor(len / (g.cell * 0.5));
    for (let k = 1; k < steps; k++) {
      const t = (k * len) / steps;
      if (t < g.cell || t > len - g.cell) continue;
      const px = ax + ux * t,
        py = ay + uy * t;
      sides.push([rayHit(near, px, py, nx, ny), rayHit(near, px, py, -nx, -ny)]);
    }
    let gap = Infinity,
      shift = 0;
    for (const [l, r] of sides)
      if (l + r <= MAX_GAP && l + r < gap) {
        gap = l + r;
        shift = (l - r) / 2;
      }
    if (!Number.isFinite(gap) || Math.abs(shift) < 0.25 || Math.abs(shift) > MAX_SHIFT) continue;
    // No closer to anything than before, anywhere along it, except to reach the middle of the narrowest gap.
    if (sides.some(([l, r]) => Math.min(l - shift, r + shift) < Math.min(l, r, gap / 2) - 0.01)) continue;
    // The stretch's new ends: where its moved line meets the stretches before and after it.
    const ox = ax + nx * shift,
      oy = ay + ny * shift;
    const pa = meet(ox, oy, ux, uy, pts[a - 2], pts[a - 1], ax - pts[a - 2], ay - pts[a - 1]) ?? [ox, oy];
    const pb = meet(ox, oy, ux, uy, pts[b + 2], pts[b + 3], bx - pts[b + 2], by - pts[b + 3]) ?? [
      bx + nx * shift,
      by + ny * shift,
    ];
    // The stretches either side must still run the way they did.
    const same = (fx: number, fy: number, tx: number, ty: number, qx: number, qy: number) =>
      (qx - fx) * (tx - fx) + (qy - fy) * (ty - fy) > 0 && Math.hypot(qx - fx, qy - fy) >= g.cell * 0.5;
    if (!same(pts[a - 2], pts[a - 1], ax, ay, pa[0], pa[1]) || !same(pts[b + 2], pts[b + 3], bx, by, pb[0], pb[1]))
      continue;
    // Checked from halfway along each stretch either side: their far ends may be at a door or a stall.
    const half = (i: number, q: number[]) => [(pts[i] + q[0]) / 2, (pts[i + 1] + q[1]) / 2];
    const [ha, hb] = [half(a - 2, pa), half(b + 2, pb)];
    if (
      !walkable(g, cost, ha[0], ha[1], pa[0], pa[1]) ||
      !walkable(g, cost, pa[0], pa[1], pb[0], pb[1]) ||
      !walkable(g, cost, pb[0], pb[1], hb[0], hb[1])
    )
      continue;
    pts[a] = pa[0];
    pts[a + 1] = pa[1];
    pts[b] = pb[0];
    pts[b + 1] = pb[1];
  }
  return pts;
}
