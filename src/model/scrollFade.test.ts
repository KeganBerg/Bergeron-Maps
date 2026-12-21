import { describe, expect, it } from 'vitest';
import { moreSide } from './scrollFade';

describe('moreSide', () => {
  it('is null when everything fits', () => {
    expect(moreSide(0, 300, 300)).toBeNull();
  });
  it('points to the end at the start of a long row', () => {
    expect(moreSide(0, 300, 500)).toBe('end');
  });
  it('points both ways in the middle', () => {
    expect(moreSide(100, 300, 500)).toBe('both');
  });
  it('points back to the start once scrolled to the end, allowing for a fractional position', () => {
    expect(moreSide(199.5, 300, 500)).toBe('start');
  });
  it('reads a right-to-left row the same way', () => {
    expect(moreSide(-100, 300, 500)).toBe('both');
  });
});
