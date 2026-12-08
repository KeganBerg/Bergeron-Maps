import { ASSET_BY_KEY, shapeSourceFor } from '../assets/library';
import { spaceOutline, spaceSkew } from '../assets/catalog/spaces';
import { insideRings, isShaped, localOutline, toLocal, type Ring } from './shape';
import type { MapObject } from './types';

/**
 * The outline a click has to land in to be on the object, in its own
 * coordinates, or null when that is its whole box. It matches what the map
 * draws as the object's clickable area (render/MapObjects.tsx): an angled
 * space is a parallelogram, and a shaped piece (a bend, an L, rounded or cut)
 * is its outline. Their boxes are much bigger: an angled stall's box reaches
 * over one or two of its neighbours.
 */
export function hitOutline(o: MapObject): Ring[] | null {
  if (o.kind === 'space') {
    return o.variant === 'angled' ? [spaceOutline('angled', o.width, o.height, spaceSkew(o))] : null;
  }
  if (o.kind === 'asset' && !o.imageSrc) {
    const src = shapeSourceFor(ASSET_BY_KEY[o.assetKey], o);
    return isShaped(src) ? localOutline(src) : null;
  }
  return null;
}

/** Is the world point on the object as drawn (not just inside its box)? */
export function onObject(o: MapObject, x: number, y: number): boolean {
  const [lx, ly] = toLocal(o, x, y);
  if (lx < 0 || ly < 0 || lx > o.width || ly > o.height) return false;
  const rings = hitOutline(o);
  return !rings || insideRings(rings, lx, ly);
}

/**
 * Ground that parking is painted on: roads, drive lanes, lots, grass, canopies.
 * Not walls or other things that block the way.
 */
export function isGround(o: MapObject): boolean {
  if (o.kind !== 'asset') return false;
  const def = ASSET_BY_KEY[o.assetKey];
  return def?.layer === 'structure' && def.walk !== 'block';
}

/**
 * The parking space a press at (x, y) means when Konva found ground on top
 * there. A stall is what people point at, even where a drive lane's box was
 * moved or stretched over it, or sits on a higher layer: clicking A5 used to
 * pick the lane below the row. Where spaces overlap, the last in the list
 * wins; `canPick` leaves out hidden and locked ones.
 */
export function spaceUnderGround(
  hit: MapObject | undefined,
  objects: MapObject[],
  x: number,
  y: number,
  canPick: (o: MapObject) => boolean,
): MapObject | undefined {
  if (!hit || !isGround(hit)) return undefined;
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    if (o.kind === 'space' && canPick(o) && onObject(o, x, y)) return o;
  }
  return undefined;
}
