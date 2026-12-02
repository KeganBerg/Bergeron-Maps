import { describe, expect, it } from 'vitest';
import { gapFill, thinOverlaps } from './flushFill';
import { ringsArea, type Ring } from './shape';

const rect = (x1: number, y1: number, x2: number, y2: number): Ring => [x1, y1, x2, y1, x2, y2, x1, y2];

describe('gapFill', () => {
  it('fills a thin gap between a median and the road beside it', () => {
    const fill = gapFill([rect(0, 0, 100, 40)], [rect(0, 45, 100, 80)]);
    // Less a hair where the strip meets the open ends.
    expect(ringsArea(fill)).toBeGreaterThan(100 * 5 - 6);
    expect(ringsArea(fill)).toBeLessThanOrEqual(100 * 5 + 0.01);
  });

  it('fills the gap at a median end up to a crosswalk', () => {
    const fill = gapFill([rect(0, 0, 100, 40)], [rect(106, -20, 130, 60)]);
    expect(ringsArea(fill)).toBeCloseTo(6 * 40, 0);
    // No fillets bulging past the median's own top and bottom edges.
    expect(Math.min(...fill.flatMap((r) => r.filter((_, i) => i % 2)))).toBeGreaterThanOrEqual(-0.01);
  });

  it('fills a tapering gap where a slanted road meets the median', () => {
    // The road's edge runs from 2 px above the median's top at x = 0 to 10 px above it at x = 100.
    const fill = gapFill([rect(0, 0, 100, 40)], [[0, -2, 100, -10, 100, -60, 0, -60]]);
    expect(ringsArea(fill)).toBeGreaterThan(((2 + 10) / 2) * 100 - 25);
  });

  it('ends a gap that widens past the limit in a curve, not a square step', () => {
    // The gap widens from 2 px to 22 px; only its narrow end is filled.
    const fill = gapFill([rect(0, 0, 100, 40)], [[0, -2, 100, -22, 100, -60, 0, -60]]);
    const xs = fill.flatMap((r) => r.filter((_, i) => i % 2 === 0));
    expect(Math.max(...xs)).toBeLessThan(60);
    expect(ringsArea(fill)).toBeLessThan(0.5 * 50 * 12);
  });

  it('leaves pieces far from their neighbours alone', () => {
    expect(gapFill([rect(0, 0, 100, 40)], [rect(0, 60, 100, 90)])).toEqual([]);
  });

  it('does not change the piece where it already meets or covers its neighbour', () => {
    expect(gapFill([rect(0, 0, 100, 40)], [rect(0, 40, 100, 80)])).toEqual([]);
    expect(gapFill([rect(0, 0, 100, 40)], [rect(0, 30, 100, 80)])).toEqual([]);
  });

  it('never fills inside corners of the piece away from any neighbour', () => {
    const L: Ring = [0, 0, 30, 0, 30, 70, 100, 70, 100, 100, 0, 100];
    expect(gapFill([L], [rect(200, 0, 260, 100)])).toEqual([]);
  });
});

describe('thinOverlaps', () => {
  it('finds a median laid a few pixels into the road', () => {
    expect(ringsArea(thinOverlaps([rect(0, 0, 100, 40)], [rect(0, 36, 100, 80)]))).toBeCloseTo(400, 0);
  });

  it('leaves a median laid on the road alone', () => {
    expect(thinOverlaps([rect(0, 20, 100, 60)], [rect(0, 0, 100, 80)])).toEqual([]);
  });
});
