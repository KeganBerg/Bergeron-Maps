import { describe, expect, it } from 'vitest';
import { arrowsAlong } from './routeArrows';

describe('arrows along a drawn route', () => {
  it('spaces them evenly, pointing the way the line runs, round a corner', () => {
    // 200 px right, then 200 px down.
    const a = arrowsAlong([0, 0, 200, 0, 200, 200], 100);
    expect(a.map(([x, y, r]) => [Math.round(x), Math.round(y), Math.round(r)])).toEqual([
      [50, 0, 0],
      [150, 0, 0],
      [200, 50, 90],
      [200, 150, 90],
    ]);
  });

  it('keeps clear of the end, and draws none on a line too short for one', () => {
    expect(arrowsAlong([0, 0, 120, 0], 100)).toHaveLength(1);
    expect(arrowsAlong([0, 0, 40, 0], 100)).toEqual([]);
    expect(arrowsAlong([0, 0], 100)).toEqual([]);
  });
});
