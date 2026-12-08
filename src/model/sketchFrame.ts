/**
 * The camera guide for photographing a paper sketch (src/home/SketchCamera.tsx). The reader does best
 * with the page shot from straight above, filling the picture, in good light and not blurred, so the
 * camera screen draws a page-shaped frame and says, one thing at a time, what to change. These are
 * the plain checks behind those words, run a few times a second on a small grey copy of the picture.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A letter page, 8.5 by 11 inches. Most sketches are on letter or notebook paper. */
const PAGE_RATIO = 11 / 8.5;
/** Room left around the frame so the edges of the page are easy to line up. */
const MARGIN = 0.08;

/**
 * The page frame inside a view of the given size: portrait when the view is taller than wide, so a
 * landscape sketch is shot by turning the phone sideways.
 */
export function pageFrame(viewWidth: number, viewHeight: number): Rect {
  const portrait = viewHeight >= viewWidth;
  const ratio = portrait ? PAGE_RATIO : 1 / PAGE_RATIO; // height / width
  const maxW = viewWidth * (1 - 2 * MARGIN);
  const maxH = viewHeight * (1 - 2 * MARGIN);
  const width = Math.min(maxW, maxH / ratio);
  const height = width * ratio;
  return { x: (viewWidth - width) / 2, y: (viewHeight - height) / 2, width, height };
}

/**
 * Where a rectangle on screen falls in the camera picture, when the video fills the view and its
 * overflow is cut off evenly (CSS object-fit: cover).
 */
export function screenToVideo(
  rect: Rect,
  view: { width: number; height: number },
  video: { width: number; height: number },
): Rect {
  const scale = Math.max(view.width / video.width, view.height / video.height);
  const offX = (video.width * scale - view.width) / 2;
  const offY = (video.height * scale - view.height) / 2;
  return {
    x: (rect.x + offX) / scale,
    y: (rect.y + offY) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  };
}

/** A small grey picture: one brightness value (0 to 255) per pixel, row by row. */
export interface Grey {
  width: number;
  height: number;
  luma: ArrayLike<number>;
}

/** Turns RGBA pixels (from a canvas) into brightness values. */
export function toGrey(rgba: ArrayLike<number>, width: number, height: number): Grey {
  const luma = new Uint8ClampedArray(width * height);
  for (let i = 0; i < luma.length; i++)
    luma[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return { width, height, luma };
}

export type FrameHint = 'flat' | 'light' | 'closer' | 'still' | 'ready';

/** What the camera screen says for each hint. */
export const FRAME_HINTS: Record<FrameHint, string> = {
  flat: 'Hold your phone flat, straight above the page',
  light: 'Find more light',
  closer: 'Move closer so the page fills the frame',
  still: 'Hold still',
  ready: 'Looks good. Take the photo.',
};

/** Phone tilt (degrees from flat) beyond which the page comes out skewed. */
const MAX_TILT = 12;
/** Average brightness of the page area below which pencil is hard to read. */
const MIN_LIGHT = 85;
/** Share of the frame's edge band that must be paper for the page to count as filling the frame. */
const MIN_EDGE_PAPER = 0.6;
/** Average change between two looks (0 to 255) above which the picture is moving. */
const MAX_MOTION = 9;

export interface FrameCheck {
  hint: FrameHint;
  /** Brightness of the frame area, kept to compare with the next look. */
  sample: Uint8ClampedArray;
}

/**
 * Checks one look through the camera. `frame` is the page frame in the grey picture's own pixels;
 * `tilt` is how far the phone is from flat, when the phone reports it; `before` is the previous
 * look's sample, to tell if the picture is moving. The first problem found is the one shown.
 */
export function checkFrame(grey: Grey, frame: Rect, tilt: number | null, before: Uint8ClampedArray | null): FrameCheck {
  const x0 = Math.max(0, Math.floor(frame.x));
  const y0 = Math.max(0, Math.floor(frame.y));
  const x1 = Math.min(grey.width, Math.ceil(frame.x + frame.width));
  const y1 = Math.min(grey.height, Math.ceil(frame.y + frame.height));
  const sample = new Uint8ClampedArray(Math.max(0, (x1 - x0) * (y1 - y0)));
  let k = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sample[k++] = grey.luma[y * grey.width + x];

  const hint = ((): FrameHint => {
    if (tilt !== null && tilt > MAX_TILT) return 'flat';
    if (!sample.length) return 'closer';
    const sorted = Array.from(sample).sort((a, b) => a - b);
    const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
    if (mean < MIN_LIGHT) return 'light';
    // Paper is the brightest thing in the picture; pencil and the table are darker.
    const paper = sorted[Math.floor(sorted.length * 0.9)] * 0.75;
    if (edgePaperShare(sample, x1 - x0, y1 - y0, paper) < MIN_EDGE_PAPER) return 'closer';
    if (before && before.length === sample.length && meanChange(before, sample) > MAX_MOTION) return 'still';
    return 'ready';
  })();
  return { hint, sample };
}

/** Share of pixels in a band just inside the frame's edges that are as bright as paper. */
function edgePaperShare(sample: Uint8ClampedArray, w: number, h: number, paper: number): number {
  const band = Math.max(1, Math.round(Math.min(w, h) * 0.06));
  let bright = 0;
  let total = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x >= band && x < w - band && y >= band && y < h - band) continue;
      total++;
      if (sample[y * w + x] >= paper) bright++;
    }
  return total ? bright / total : 0;
}

function meanChange(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

/** How far the phone is from lying flat, in degrees, from its front-to-back and side-to-side tilt. */
export function tiltFromFlat(beta: number | null, gamma: number | null): number | null {
  if (beta === null || gamma === null) return null;
  // Flat face up is beta 0, gamma 0. Upside down (beta near 180) is not how anyone shoots a page.
  return Math.max(Math.abs(beta), Math.abs(gamma));
}
