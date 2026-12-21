/**
 * Size limits for cut-outs (the holes drawn with the Cut tool).
 *
 * The shape engine's work grows with the square of a cut's corners, and faster still when a cut
 * crosses itself. In the 2026-12-21 pen test one cut of 40,000 corners took 10 seconds to draw and
 * one of 200,000 ran the browser out of memory. A map is shared, so one oversized cut, from a
 * damaged or hostile map file or a doc written straight to the database, would freeze the editor
 * and every phone that opens the public link.
 *
 * With these limits the worst a floor can hold (scribbled cuts that cross themselves everywhere)
 * draws in about a second; a real cut, even a long freehand one, still looks the same. Anything
 * over a limit is thinned to fit, never thrown away.
 */

/** Most corners one cut keeps. A freehand cut is a corner every 2 screen pixels, so 500 still traces it closely. */
export const MAX_CUT_POINTS = 500;
/** Most cuts one object keeps (nobody draws this many; it bounds a damaged file). */
export const MAX_CUTS_PER_OBJECT = 50;
/** Most corners all of one object's cuts keep together (a scribble this size takes about 0.1 s). */
export const MAX_CUT_POINTS_PER_OBJECT = 1000;
/** Most corners all the cuts on one floor keep together. */
export const MAX_CUT_POINTS_PER_FLOOR = 10_000;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Keeps at most `maxPoints` corners of a flat [x, y, x, y, …] ring, evenly spread along it. */
export function thinRing(ring: number[], maxPoints: number): number[] {
  const n = ring.length / 2;
  if (n <= maxPoints) return ring;
  const out: number[] = [];
  for (let k = 0; k < maxPoints; k++) {
    const i = Math.floor((k * n) / maxPoints);
    out.push(ring[i * 2], ring[i * 2 + 1]);
  }
  return out;
}

const corners = (rings: number[][]) => rings.reduce((n, c) => n + c.length / 2, 0);

/** Thins every ring to the same share of its corners, keeping at least a triangle each. */
const thinBy = (rings: number[][], share: number) =>
  rings.map((c) => thinRing(c, Math.max(3, Math.floor((c.length / 2) * share))));

/** Thins rings by one shared share so they keep at most `max` corners together. */
const thinAll = (rings: number[][], max: number) =>
  corners(rings) <= max ? rings : thinBy(rings, max / corners(rings));

/**
 * An object's cuts made safe to draw: rings that aren't a list of at least three finite corners
 * are dropped, and the rest are thinned to the limits above. Undefined when no cut is left.
 */
export function limitCuts(cuts: unknown): number[][] | undefined {
  if (!Array.isArray(cuts)) return undefined;
  const rings = cuts
    .filter((c): c is number[] => Array.isArray(c) && c.length >= 6 && c.length % 2 === 0 && c.every(finite))
    .slice(0, MAX_CUTS_PER_OBJECT)
    .map((c) => thinRing(c, MAX_CUT_POINTS));
  return rings.length ? thinAll(rings, MAX_CUT_POINTS_PER_OBJECT) : undefined;
}

/** Applies limitCuts to every object of a document, then keeps each floor's cuts under the floor limit. In place. */
export function limitDocumentCuts(doc: { floors: { objects: object[] }[] }) {
  for (const f of doc.floors) {
    const cut: { cuts: number[][] }[] = [];
    for (const o of f.objects as { cuts?: unknown }[]) {
      if (!('cuts' in o)) continue;
      const cuts = limitCuts(o.cuts);
      if (cuts) cut.push(Object.assign(o, { cuts }));
      else delete o.cuts;
    }
    const total = cut.reduce((n, o) => n + corners(o.cuts), 0);
    if (total <= MAX_CUT_POINTS_PER_FLOOR) continue;
    // Same share for every cut on the floor, so no object loses more of its shape than another.
    for (const o of cut) o.cuts = thinBy(o.cuts, MAX_CUT_POINTS_PER_FLOOR / total);
  }
}
