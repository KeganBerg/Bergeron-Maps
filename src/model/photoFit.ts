import type { BackgroundImage } from './types';

/**
 * Paper sketches are never to scale, so a row drawn along a sketch photo is almost never the right
 * length for the number of spaces written next to it. When the person types the real count, the photo
 * is resized so the line they drew becomes exactly that row's length. Every later row drawn on that
 * photo then guesses its count right, and the map keeps real-size spaces.
 */

/** Below this much difference the photo is left alone: the drawn line already fits. */
const CLOSE_ENOUGH = 0.03;

/** How much bigger (above 1) or smaller the photo must get for `drawnLength` to become `rowLength`. */
export function photoFitFactor(drawnLength: number, rowLength: number): number {
  if (!(drawnLength > 0) || !(rowLength > 0)) return 1;
  return rowLength / drawnLength;
}

/** True when the drawn line is far enough off the row's real length to be worth resizing the photo. */
export function photoNeedsFit(drawnLength: number, rowLength: number): boolean {
  return Math.abs(photoFitFactor(drawnLength, rowLength) - 1) > CLOSE_ENOUGH;
}

/**
 * The photo's new place and size, scaled about `from` (where the row was started), so that point
 * on the sketch stays under the row's first space.
 */
export function fitPhotoToRow(
  bg: Pick<BackgroundImage, 'x' | 'y' | 'width' | 'height'>,
  from: { x: number; y: number },
  drawnLength: number,
  rowLength: number,
): Pick<BackgroundImage, 'x' | 'y' | 'width' | 'height'> {
  const k = photoFitFactor(drawnLength, rowLength);
  return {
    x: from.x + (bg.x - from.x) * k,
    y: from.y + (bg.y - from.y) * k,
    width: bg.width * k,
    height: bg.height * k,
  };
}
