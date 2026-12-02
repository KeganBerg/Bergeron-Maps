/**
 * Edge-to-edge snapping for turned pieces. Box snapping (snapping.ts) lines up
 * the square box around each object, which says nothing about where a turned
 * road or median really is, so pieces laid along a slanted road end up a few
 * pixels apart or overlapping. This snaps the real edges of the pieces being
 * dragged onto the real edges of their neighbours: first the closest edge,
 * flush, then (sliding along that edge) a second edge across it, so a median
 * can sit tight against a road and a crosswalk at once. A single piece a few
 * degrees off its neighbour is also turned to match.
 */
import type { Placed } from './shape';

/** A placed rectangle: centre, size and rotation in degrees. */
export type Placement = Placed;

/** How far (degrees) a single dragged piece may be turned to sit parallel to a neighbour. */
export const TURN_TOLERANCE = 4;
/** Edges this close to parallel (degrees) count as parallel without turning anything. */
const PARALLEL = 0.5;
/** Edges must run beside each other for at least this share of the shorter one (or 8 px). */
const MIN_OVERLAP = 0.2;

interface Edge {
  a: [number, number];
  b: [number, number];
  /** Unit direction a to b. */
  t: [number, number];
  /** Unit normal. */
  n: [number, number];
  len: number;
  /** Direction in degrees, 0 to 180. */
  angle: number;
  /** Index of the moving piece it belongs to (moving edges only). */
  piece: number;
}

const RAD = Math.PI / 180;

function corners(p: Placement, turn = 0): [number, number][] {
  const a = (p.rotation + turn) * RAD;
  const c = Math.cos(a),
    s = Math.sin(a);
  const hw = p.width / 2,
    hh = p.height / 2;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => [p.x + x * c - y * s, p.y + x * s + y * c]);
}

function edge(a: [number, number], b: [number, number], piece: number): Edge {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const t: [number, number] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const angle = (((Math.atan2(t[1], t[0]) / RAD) % 180) + 180) % 180;
  return { a, b, t, n: [-t[1], t[0]], len, angle, piece };
}

function edgesOf(p: Placement, piece: number, turn = 0, dx = 0, dy = 0): Edge[] {
  const c = corners(p, turn).map(([x, y]): [number, number] => [x + dx, y + dy]);
  return c.map((pt, i) => edge(pt, c[(i + 1) % 4], piece));
}

/** Signed angle (degrees, -90 to 90) that turns direction `from` onto direction `to`, as lines. */
function angleTo(from: number, to: number): number {
  let d = (((to - from) % 180) + 180) % 180;
  if (d > 90) d -= 180;
  return d;
}

/** Edges running along neither axis: box snapping already handles level and upright ones. */
const turned = (e: Edge) => Math.min(e.angle % 90, 90 - (e.angle % 90)) > PARALLEL;

/** How far `m` runs beside `o`, measured along `o`. */
function overlap(m: Edge, o: Edge): number {
  const proj = (p: [number, number]) => (p[0] - o.a[0]) * o.t[0] + (p[1] - o.a[1]) * o.t[1];
  const m1 = proj(m.a),
    m2 = proj(m.b);
  return Math.min(Math.max(m1, m2), o.len) - Math.max(Math.min(m1, m2), 0);
}

/** Signed distance from `o`'s line to the middle of `m`. */
const gap = (m: Edge, o: Edge) => ((m.a[0] + m.b[0]) / 2 - o.a[0]) * o.n[0] + ((m.a[1] + m.b[1]) / 2 - o.a[1]) * o.n[1];

const runsBeside = (m: Edge, o: Edge) => overlap(m, o) > Math.min(8, MIN_OVERLAP * Math.min(m.len, o.len));

export interface EdgeSnap {
  dx: number;
  dy: number;
  /** Degrees to add to the dragged piece's rotation (single piece only). */
  turn: number;
}

/**
 * Snaps a drag of `moving` (at its start positions, moved by dx, dy) so its
 * edges sit flush on the nearest edges of `others`. Returns null when no
 * turned edge is within `threshold`, so the caller can fall back to box
 * snapping. Only a single piece is ever turned.
 */
export function snapEdges(
  moving: Placement[],
  others: Placement[],
  dx: number,
  dy: number,
  threshold: number,
): EdgeSnap | null {
  if (!moving.length || !others.length) return null;
  const canTurn = moving.length === 1;
  const reach = threshold + 1;
  const near = others.filter((o) => {
    const r = Math.hypot(o.width, o.height) / 2 + reach;
    return moving.some((m) => Math.hypot(m.x + dx - o.x, m.y + dy - o.y) <= r + Math.hypot(m.width, m.height) / 2);
  });
  if (!near.length) return null;
  const fixed = near.flatMap((o) => edgesOf(o, -1));

  // First: the closest edge pair, turning a single piece by up to TURN_TOLERANCE to make them parallel.
  let best: { score: number; turn: number; o: Edge; d: number } | null = null;
  for (let i = 0; i < moving.length; i++) {
    const piece = moving[i];
    const level = edgesOf(piece, i, 0, dx, dy);
    for (let k = 0; k < 4; k++) {
      const m = level[k];
      for (const o of fixed) {
        if (!turned(m) && !turned(o)) continue;
        const turn = angleTo(m.angle, o.angle);
        if (Math.abs(turn) > (canTurn ? TURN_TOLERANCE : PARALLEL)) continue;
        const t = canTurn && Math.abs(turn) > 0.01 ? turn : 0;
        const me = t ? edgesOf(piece, i, t, dx, dy)[k] : m;
        if (!runsBeside(me, o)) continue;
        const d = gap(me, o);
        if (Math.abs(d) > threshold) continue;
        const score = Math.abs(d) + Math.abs(turn) * 0.5;
        if (!best || score < best.score) best = { score, turn: t, o, d };
      }
    }
  }
  if (!best) return null;
  let x = dx - best.d * best.o.n[0],
    y = dy - best.d * best.o.n[1];

  // Then: slide along that edge until a second edge across it sits flush too.
  const along = best.o.t;
  let slide: { s: number } | null = null;
  for (const m of moving.flatMap((p, i) => edgesOf(p, i, best.turn, x, y)))
    for (const o of fixed) {
      if (o === best.o) continue;
      const across = along[0] * o.n[0] + along[1] * o.n[1];
      if (Math.abs(across) < 0.3 || Math.abs(angleTo(m.angle, o.angle)) > PARALLEL || !runsBeside(m, o)) continue;
      const s = -gap(m, o) / across;
      if (Math.abs(s) <= threshold && (!slide || Math.abs(s) < Math.abs(slide.s))) slide = { s };
    }
  if (slide) {
    x += slide.s * along[0];
    y += slide.s * along[1];
  }
  return { dx: x, dy: y, turn: best.turn };
}
