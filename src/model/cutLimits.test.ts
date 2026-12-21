import { describe, expect, it } from 'vitest';
import {
  limitCuts,
  limitDocumentCuts,
  MAX_CUT_POINTS,
  MAX_CUT_POINTS_PER_FLOOR,
  MAX_CUT_POINTS_PER_OBJECT,
  thinRing,
} from './cutLimits';
import { localOutline } from './shape';

/** A wobbly ring of `n` corners inside the unit square, like a long freehand stroke. */
const ring = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = 0.3 + 0.05 * Math.sin(i * 7);
    return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)];
  }).flat();
/** A scribble that crosses itself everywhere: the slowest kind of cut to draw. */
const scribble = (n: number, seed: number) => {
  let x = seed;
  return Array.from({ length: n * 2 }, () => {
    x = (x * 16807) % 2147483647;
    return (x % 1000) / 1000;
  });
};
const corners = (cuts: number[][] | undefined) => (cuts ?? []).reduce((n, c) => n + c.length / 2, 0);

describe('cut limits', () => {
  it('leaves a real cut exactly as drawn', () => {
    const cut = ring(300);
    expect(limitCuts([cut, ring(40)])).toEqual([cut, ring(40)]);
  });

  it('thins an oversized cut evenly instead of dropping it', () => {
    const big = ring(200_000);
    const thinned = thinRing(big, MAX_CUT_POINTS);
    expect(thinned.length / 2).toBe(MAX_CUT_POINTS);
    expect(thinned.slice(0, 2)).toEqual(big.slice(0, 2));
    expect(corners(limitCuts([big]))).toBe(MAX_CUT_POINTS);
  });

  it('keeps all of one object’s cuts under the object limit, each at least a triangle', () => {
    const cuts = limitCuts([ring(500), ring(500), ring(500), [0, 0, 0.1, 0, 0, 0.1]]);
    expect(corners(cuts)).toBeLessThanOrEqual(MAX_CUT_POINTS_PER_OBJECT);
    expect(cuts).toHaveLength(4);
    for (const c of cuts!) expect(c.length).toBeGreaterThanOrEqual(6);
  });

  it('drops rings that are not a list of finite corners', () => {
    expect(limitCuts('x')).toBeUndefined();
    expect(limitCuts([[0, 0, 1], [0, 0, 1, Number.NaN, 1, 1], 'y'])).toBeUndefined();
  });

  it('fixes every object of a stored map and keeps each floor under the floor limit', () => {
    const many = Array.from({ length: 40 }, () => ({ cuts: [ring(1000)] }));
    const doc = { floors: [{ objects: [...many, { cuts: 'x' }, {}] as object[] }] };
    limitDocumentCuts(doc);
    const objects = doc.floors[0].objects as { cuts?: number[][] }[];
    expect(objects.slice(0, 40).reduce((n, o) => n + corners(o.cuts), 0)).toBeLessThanOrEqual(MAX_CUT_POINTS_PER_FLOOR);
    expect(objects.slice(0, 40).every((o) => corners(o.cuts) > 0)).toBe(true);
    expect('cuts' in objects[40]).toBe(false);
    expect('cuts' in objects[41]).toBe(false);
  });

  it('keeps the worst floor a limited map can carry quick to draw', () => {
    const doc = { floors: [{ objects: Array.from({ length: 30 }, (_, k) => ({ cuts: [scribble(5000, k + 3)] })) }] };
    limitDocumentCuts(doc);
    const start = performance.now();
    for (const o of doc.floors[0].objects) localOutline({ width: 400, height: 300, cuts: o.cuts });
    // Without the limits one of these objects took minutes and ran the browser out of memory.
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
