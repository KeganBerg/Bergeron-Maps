import { ASSET_BY_KEY } from '../assets/library';
import type { Floor, MapObject } from './types';
import { byName } from './adminAccounts';

/**
 * Printed "You are here" QR signs, one per floor. Each sign's code holds a `?from=<object id>`
 * link, so the viewer opens on that floor with "You are here" on the object. This file picks
 * which object each floor's sign stands at and builds the link; the layout is in
 * render/qrSign.ts.
 */

/** A named thing on a floor that a sign can stand at. */
export interface SignSpot {
  id: string;
  name: string;
}

/** What people read for an object on the sign and in the spot list. */
export function spotName(o: MapObject): string {
  if (o.kind === 'space') return `Space ${o.label || '(no number)'}`;
  if (o.kind === 'text') return o.text || 'Text';
  return o.name || o.label || ASSET_BY_KEY[o.assetKey]?.name || 'Object';
}

/**
 * The places on a floor a sign can stand at, best first: the symbols marked as sign spots
 * (elevators, then stairs, then doors), then every other landmark. Spaces, roads, zones and
 * text are left out: nobody stands at "Space 112" to start directions.
 */
export function signSpots(floor: Floor): SignSpot[] {
  const picks: { o: MapObject; name: string; rank: number }[] = [];
  for (const o of floor.objects) {
    const def = o.kind === 'asset' && !o.hidden ? ASSET_BY_KEY[o.assetKey] : undefined;
    if (def && (def.signSpot || def.layer === 'landmarks'))
      picks.push({ o, name: spotName(o), rank: def.signSpot ?? 9 });
  }
  return picks.sort((a, b) => a.rank - b.rank || byName(a.name, b.name)).map(({ o, name }) => ({ id: o.id, name }));
}

/** The spot a floor's sign gets unless someone picks another; null when the floor has no landmarks. */
export const bestSignSpot = (floor: Floor): SignSpot | null => signSpots(floor)[0] ?? null;

export interface SignLinkInput {
  /** The app's address up to the hash, e.g. "https://bergeronmaps.com/app/". */
  base: string;
  mapId: string;
  objectId: string;
  /** Online only: the site's link name. With `isPublic`, the code opens without signing in. */
  siteSlug?: string;
  isPublic?: boolean;
}

/**
 * The link a sign's code holds. A public map gets the site's public link (no sign-in, so
 * visitors can scan it); otherwise the employee link, which asks people to sign in. Either
 * way it names the map, so the right one opens.
 */
export function signUrl({ base, mapId, objectId, siteSlug, isPublic }: SignLinkInput): string {
  const from = `?from=${encodeURIComponent(objectId)}`;
  const route = isPublic && siteSlug ? `${siteSlug}/${mapId}` : mapId;
  return `${base}#/view/${route}${from}`;
}

/** True when the code only opens for people signed in to the site (a private map, online). */
export const signNeedsSignIn = (online: boolean, isPublic?: boolean, siteSlug?: string) =>
  online && !(isPublic && siteSlug);
