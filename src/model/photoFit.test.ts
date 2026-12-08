import { describe, expect, it } from 'vitest';
import { fitPhotoToRow, photoFitFactor, photoNeedsFit } from './photoFit';

describe('fitting a sketch photo to a drawn row', () => {
  it('grows the photo when the sketch drew the row too short', () => {
    // 23 spaces at 45 = 1035 long, but the line along the sketch was only 270.
    expect(photoFitFactor(270, 1035)).toBeCloseTo(3.833, 3);
  });

  it('keeps the row start on the same spot of the sketch', () => {
    const bg = { x: 100, y: 50, width: 800, height: 600 };
    const from = { x: 300, y: 250 };
    const out = fitPhotoToRow(bg, from, 200, 400);
    expect(out).toEqual({ x: -100, y: -150, width: 1600, height: 1200 });
    // The point that was 200 to the right of the start on the photo is now 400 to the right.
    const u = (from.x + 200 - bg.x) / bg.width;
    expect(out.x + u * out.width).toBeCloseTo(from.x + 400);
  });

  it('leaves a photo alone when the line is already about right', () => {
    expect(photoNeedsFit(450, 450)).toBe(false);
    expect(photoNeedsFit(460, 450)).toBe(false);
    expect(photoNeedsFit(270, 1035)).toBe(true);
  });

  it('does nothing with a line of no length', () => {
    expect(photoFitFactor(0, 450)).toBe(1);
    expect(photoNeedsFit(0, 450)).toBe(false);
  });
});
