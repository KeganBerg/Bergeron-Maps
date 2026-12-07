import { dedupe } from './search';

/**
 * Walking directions: the corners of a drawn route rounded into curves, the
 * way a car's map draws a road. Entry point and overview: src/model/route.ts.
 */

/** Corner radius of the drawn route, in map px. */
export const BEND = 30;

/**
 * Rounds every corner of a line with a curve of up to `radius` px (never more
 * than half of either side, so two curves never overlap). The ends stay put.
 * `fits` can turn a curve down (it then tries a tighter one, and at last
 * keeps the sharp corner): a curve cuts the inside of the bend, which is
 * where a row's corner or a wall end usually is.
 */
export function roundCorners(
  p: number[],
  radius = BEND,
  fits?: (curve: number[], corner: [number, number]) => boolean,
): number[] {
  const n = p.length / 2;
  if (n < 3) return p.slice();
  const out = [p[0], p[1]];
  for (let k = 1; k < n - 1; k++) {
    const ax = p[2 * k - 2],
      ay = p[2 * k - 1],
      bx = p[2 * k],
      by = p[2 * k + 1],
      cx = p[2 * k + 2],
      cy = p[2 * k + 3];
    const l1 = Math.hypot(ax - bx, ay - by),
      l2 = Math.hypot(cx - bx, cy - by);
    if (l1 < 0.5 || l2 < 0.5) {
      out.push(bx, by);
      continue;
    }
    const u1x = (ax - bx) / l1,
      u1y = (ay - by) / l1,
      u2x = (cx - bx) / l2,
      u2y = (cy - by) / l2;
    // Nearly straight on: nothing to round.
    if (u1x * u2x + u1y * u2y < -0.998) {
      out.push(bx, by);
      continue;
    }
    let curve: number[] | null = null;
    // Widest first, like a road on a car's map: up to twice `radius` where the corner has the room.
    for (const f of [2, 1.5, 1, 0.6, 0.35, 0.18]) {
      const r = Math.min(radius * f, l1 / 2, l2 / 2);
      const sx = bx + u1x * r,
        sy = by + u1y * r,
        ex = bx + u2x * r,
        ey = by + u2y * r;
      const N = 14;
      const c: number[] = [];
      for (let s = 0; s <= N; s++) {
        const t = s / N,
          m = 1 - t;
        c.push(m * m * sx + 2 * m * t * bx + t * t * ex, m * m * sy + 2 * m * t * by + t * t * ey);
      }
      if (!fits || fits(c, [bx, by])) {
        curve = c;
        break;
      }
    }
    if (curve) out.push(...curve);
    else out.push(bx, by);
  }
  out.push(p[2 * n - 2], p[2 * n - 1]);
  return dedupe(out);
}
