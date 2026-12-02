/** Which pieces a drag snaps edge to edge against (see model/edgeSnap.ts). */
import { ASSET_BY_KEY } from '../assets/library';
import type { Placement } from '../model/edgeSnap';
import type { MapObject } from '../model/types';

/** Edge snapping looks at every edge of the dragged pieces; past this many it is left to box snapping. */
const EDGE_SNAP_LIMIT = 12;

/** Ground pieces (roads, grass, sidewalks, crosswalks...) and parking spaces: what a map is built from. */
const isGround = (o: MapObject) =>
  o.kind === 'space' || (o.kind === 'asset' && ASSET_BY_KEY[o.assetKey]?.layer === 'structure');

/**
 * The pieces a small drag of ground pieces can snap flush against: other
 * ground pieces it could also box-snap to (not trees or signs standing on them).
 */
export function edgeTargets(moving: MapObject[], all: MapObject[], usable: (o: MapObject) => boolean) {
  if (!moving.length || moving.length > EDGE_SNAP_LIMIT || !moving.every(isGround)) return undefined;
  const pick = ({ x, y, width, height, rotation }: MapObject): Placement => ({ x, y, width, height, rotation });
  return { moving: moving.map(pick), others: all.filter((o) => usable(o) && isGround(o)).map(pick) };
}
