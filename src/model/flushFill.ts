/**
 * Ground pieces placed by eye stop a few pixels short of the road, crosswalk
 * or parking row beside them, and the thin strip of whatever lies underneath
 * shows as a seam. This grows a piece (a grass median, a lawn, a sidewalk)
 * across such narrow gaps so it meets its neighbour flush. Only gaps between
 * the piece and a neighbour are filled: the piece's own shape is left alone
 * everywhere else, and nothing is ever drawn over the neighbour.
 */
import ClipperLib from 'clipper-lib';
import { boolean, fromInt, offset, SCALE, toInt, type IntPath, type Ring } from './shape';

/** Gaps up to this wide (map px) between a ground piece and its neighbour are filled. */
export const FLUSH_GAP = 12;

const area = (paths: IntPath[]) =>
  Math.abs(paths.reduce((s, p) => s + ClipperLib.Clipper.Area(p), 0)) / (SCALE * SCALE);

/** Bounding box of rings, as [x1, y1, x2, y2]. */
function boundsOf(rings: Ring[]): number[] {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of rings)
    for (let i = 0; i < r.length; i += 2) {
      b[0] = Math.min(b[0], r[i]);
      b[1] = Math.min(b[1], r[i + 1]);
      b[2] = Math.max(b[2], r[i]);
      b[3] = Math.max(b[3], r[i + 1]);
    }
  return b;
}

/** The neighbour rings whose bounding boxes come within `d` of the piece's (a map can have thousands). */
function nearby(piece: Ring[], neighbours: Ring[], d: number): Ring[] {
  if (!piece.length) return [];
  const [x1, y1, x2, y2] = boundsOf(piece);
  return neighbours.filter((r) => {
    const [a, b, c, e] = boundsOf([r]);
    return a <= x2 + d && c >= x1 - d && b <= y2 + d && e >= y1 - d;
  });
}

/**
 * The strips that fill narrow gaps (up to `gap` wide) between `piece` and
 * `neighbours`, all in world rings. Empty when the piece already meets them
 * or sits too far away.
 */
export function gapFill(piece: Ring[], neighbours: Ring[], gap = FLUSH_GAP): Ring[] {
  const near = nearby(piece, neighbours, gap);
  if (!piece.length || !near.length) return [];
  const miter = ClipperLib.JoinType.jtMiter;
  const own = boolean(piece.map(toInt), [], ClipperLib.ClipType.ctUnion);
  const hard = boolean(near.map(toInt), [], ClipperLib.ClipType.ctUnion);
  const both = boolean([...own, ...hard], [], ClipperLib.ClipType.ctUnion);
  // Closing (grow, then shrink back) fills every gap narrower than `gap`. Square
  // corners keep inside corners exactly as they were; round ones end a gap that
  // widens past `gap` in a smooth curve instead of a step. Both together: neither.
  const close = (join: number) => offset(offset(both, gap / 2, join), -gap / 2, join);
  const closed = boolean(close(miter), close(ClipperLib.JoinType.jtRound), ClipperLib.ClipType.ctIntersection);
  let fill = boolean(closed, both, ClipperLib.ClipType.ctDifference);
  fill = boolean(fill, offset(own, gap, miter), ClipperLib.ClipType.ctIntersection);
  // Keep only strips lying between the piece and a neighbour (touching both).
  const touches = (p: IntPath, other: IntPath[]) =>
    area(boolean(offset([p], 0.5, miter), other, ClipperLib.ClipType.ctIntersection)) > 0.05;
  return fill.filter((p) => area([p]) > 0.5 && touches(p, own) && touches(p, hard)).map(fromInt);
}

/**
 * The thin slivers (up to `gap` thick) where `piece` runs a little over
 * `neighbours`: a median laid a few pixels into the road, hiding its edge
 * line. Taking them away makes the piece end flush at the neighbour's edge.
 * Thick overlaps are left alone, as a median laid on a road is meant to be there.
 */
export function thinOverlaps(piece: Ring[], neighbours: Ring[], gap = FLUSH_GAP): Ring[] {
  const near = nearby(piece, neighbours, 0);
  if (!piece.length || !near.length) return [];
  const miter = ClipperLib.JoinType.jtMiter;
  const over = boolean(piece.map(toInt), near.map(toInt), ClipperLib.ClipType.ctIntersection);
  if (!over.length) return [];
  // Opening (shrink, then grow back) keeps only the parts thicker than `gap`.
  const thick = offset(offset(over, -gap / 2, miter), gap / 2, miter);
  return boolean(over, thick, ClipperLib.ClipType.ctDifference)
    .filter((p) => area([p]) > 0.5)
    .map(fromInt);
}
