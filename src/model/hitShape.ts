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
