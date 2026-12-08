import { describe, expect, it } from 'vitest';
import { checkFrame, pageFrame, screenToVideo, tiltFromFlat, toGrey, type Grey } from './sketchFrame';

/** A 100 x 100 grey picture: a table of `table` brightness with a paper page in `page`. */
function picture(page: { x: number; y: number; w: number; h: number }, table = 60, paper = 220): Grey {
  const luma = new Uint8ClampedArray(100 * 100).fill(table);
  for (let y = page.y; y < page.y + page.h; y++)
    for (let x = page.x; x < page.x + page.w; x++) luma[y * 100 + x] = paper;
  // Some pencil rows across the middle of the page.
  for (let y = 40; y < 44; y++) for (let x = 30; x < 70; x++) luma[y * 100 + x] = 90;
  return { width: 100, height: 100, luma };
}
const FRAME = { x: 20, y: 10, width: 60, height: 80 };

describe('sketch camera guide', () => {
  it('fits a portrait page frame in a portrait phone screen', () => {
    const f = pageFrame(390, 844);
    expect(f.height / f.width).toBeCloseTo(11 / 8.5, 3);
    expect(f.x).toBeCloseTo(390 * 0.08, 1);
    expect(f.y).toBeGreaterThan(0);
  });

  it('turns the frame for a landscape screen', () => {
    const f = pageFrame(1000, 600);
    expect(f.width).toBeGreaterThan(f.height);
    expect(f.y).toBeCloseTo(600 * 0.08, 1);
  });

  it('maps the frame on screen into the camera picture when the video is cropped to fill', () => {
    // A 1920 x 1080 picture shown on a 1080 x 1080 square view: the sides are cut off.
    const r = screenToVideo(
      { x: 0, y: 0, width: 1080, height: 1080 },
      { width: 1080, height: 1080 },
      { width: 1920, height: 1080 },
    );
    expect(r).toEqual({ x: 420, y: 0, width: 1080, height: 1080 });
  });

  it('says ready when the page fills the frame, flat, lit and still', () => {
    const g = picture({ x: 18, y: 8, w: 64, h: 84 });
    const first = checkFrame(g, FRAME, 3, null);
    expect(checkFrame(g, FRAME, 3, first.sample).hint).toBe('ready');
  });

  it('asks to move closer when the page is small in the frame', () => {
    expect(checkFrame(picture({ x: 35, y: 30, w: 30, h: 40 }), FRAME, 0, null).hint).toBe('closer');
  });

  it('asks for light in a dark room', () => {
    expect(checkFrame(picture({ x: 18, y: 8, w: 64, h: 84 }, 20, 70), FRAME, 0, null).hint).toBe('light');
  });

  it('asks to hold the phone flat before anything else', () => {
    expect(checkFrame(picture({ x: 18, y: 8, w: 64, h: 84 }), FRAME, 30, null).hint).toBe('flat');
  });

  it('asks to hold still when the picture moved since the last look', () => {
    const a = checkFrame(picture({ x: 18, y: 8, w: 64, h: 84 }), FRAME, 0, null);
    const moved = picture({ x: 10, y: 0, w: 64, h: 84 });
    expect(checkFrame(moved, FRAME, 0, a.sample).hint).not.toBe('ready');
  });

  it('skips the tilt check when the phone does not report it', () => {
    expect(tiltFromFlat(null, 4)).toBeNull();
    expect(tiltFromFlat(-8, 3)).toBe(8);
  });

  it('turns colour pixels into brightness', () => {
    expect(Array.from(toGrey([255, 255, 255, 255, 0, 0, 0, 255], 2, 1).luma)).toEqual([255, 0]);
  });
});
