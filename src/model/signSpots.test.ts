import { describe, expect, it } from 'vitest';
import { createQuickLot } from './quickLot';
import { bestSignSpot, signNeedsSignIn, signSpots, signUrl } from './signSpots';
import type { Floor, MapObject } from './types';

const asset = (id: string, assetKey: string, name?: string, extra: Partial<MapObject> = {}) =>
  ({
    id,
    kind: 'asset',
    assetKey,
    name,
    layerId: 'l',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    ...extra,
  }) as MapObject;
const floor = (objects: MapObject[]): Floor => ({ id: 'f1', name: 'Floor 1', objects }) as unknown as Floor;

describe('where a floor’s QR sign goes', () => {
  it('prefers an elevator, then stairs, then a door, and leaves out spaces and roads', () => {
    const f = floor([
      asset('d', 'ped-entrance', 'Main door'),
      asset('s', 'stairs', 'Stairway 2'),
      asset('r', 'road', 'Drive lane'),
      asset('e2', 'elevator', 'Elevator 10'),
      asset('e1', 'elevator', 'Elevator 2'),
      asset('p', 'pay-station', 'Ticket booth'),
    ]);
    expect(signSpots(f).map((s) => s.name)).toEqual([
      'Elevator 2',
      'Elevator 10',
      'Stairway 2',
      'Main door',
      'Ticket booth',
    ]);
    expect(bestSignSpot(f)?.id).toBe('e1');
  });

  it('skips hidden objects and names unnamed ones by their symbol', () => {
    const f = floor([asset('e', 'elevator', undefined, { hidden: true }), asset('s', 'stairs')]);
    expect(signSpots(f)).toEqual([{ id: 's', name: 'Staircase' }]);
  });

  it('has nothing to offer on a floor with no landmarks', () => {
    expect(bestSignSpot(floor([asset('r', 'road')]))).toBeNull();
  });

  it('finds a spot on every floor of a quick-built garage', () => {
    const doc = createQuickLot('Garage', { floors: 3, rows: 2, spacesPerRow: 6, accessible: 0 });
    for (const f of doc.floors) expect(bestSignSpot(f), f.name).not.toBeNull();
  });
});

describe('the link in a sign’s code', () => {
  const base = 'https://bergeronmaps.com/app/';
  it('uses the public site link when the map is public', () => {
    expect(signUrl({ base, mapId: 'm1', objectId: 'el 1', siteSlug: 'harbor', isPublic: true })).toBe(
      'https://bergeronmaps.com/app/#/view/harbor/m1?from=el%201',
    );
  });
  it('uses the sign-in link when the map is private', () => {
    expect(signUrl({ base, mapId: 'm1', objectId: 'e', siteSlug: 'harbor', isPublic: false })).toBe(
      'https://bergeronmaps.com/app/#/view/m1?from=e',
    );
    expect(signNeedsSignIn(true, false, 'harbor')).toBe(true);
    expect(signNeedsSignIn(true, true, 'harbor')).toBe(false);
    // Browser-only mode has no sign-in at all.
    expect(signNeedsSignIn(false, false)).toBe(false);
  });
});
