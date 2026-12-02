import { describe, expect, it } from 'vitest';
import { SCENES } from '../../scripts/industry-shots/scenes';
import { ASSET_BY_KEY } from '../assets/library';
import { dealerLot } from './fixtures/dealerLot';
import { wallHit } from './fixtures/wallHits';
import { createFloor, createMap } from './factory';
import { createInteriorFloor } from './interiors';
import { createQuickLot } from './quickLot';
import { findRoute, type Place } from './route';
import type { AssetObject, Floor, MapDocument, MapObject } from './types';

/**
 * Walking directions never go through walls, on every kind of map: rooms are
 * walked into through the doorway their drawing leaves (or a door placed on
 * them), wall pieces and outer walls are never crossed, and on a site map
 * routes go round buildings. Checked against the walls as drawn
 * (fixtures/wallHits.ts), not against the route grid.
 */

let ids = 0;
function put(f: Floor, key: string, x: number, y: number, name: string, o: Partial<AssetObject> = {}): AssetObject {
  const def = ASSET_BY_KEY[key];
  const a: AssetObject = {
    id: `t${++ids}`,
    kind: 'asset',
    assetKey: key,
    layerId: f.layers.find((l) => l.role === def.layer)!.id,
    x,
    y,
    width: def.width,
    height: def.height,
    rotation: 0,
    name,
    ...o,
  };
  f.objects.push(a);
  return a;
}

const at = (f: Floor, o: MapObject): Place => ({ floorId: f.id, objectId: o.id, x: o.x, y: o.y });

/** Named symbols across the map (every `step`th one), with the floor each is on. */
function places(doc: MapDocument, max: number) {
  const all = doc.floors.flatMap((f) =>
    f.objects
      .filter(
        (o) =>
          o.kind === 'asset' && o.name && ASSET_BY_KEY[o.assetKey]?.walk !== 'block' && o.assetKey !== 'outer-walls',
      )
      .map((o) => ({ f, o })),
  );
  const step = Math.max(1, Math.ceil(all.length / max));
  return all.filter((_, i) => i % step === 0);
}

/** Routes between every two of the places; the ones that fail or go through a wall. */
function audit(doc: MapDocument, max = 14) {
  const ps = places(doc, max);
  const failed: string[] = [];
  const walls: string[] = [];
  let trips = 0;
  for (const a of ps)
    for (const b of ps) {
      if (a === b) continue;
      const r = findRoute(doc, at(a.f, a.o), at(b.f, b.o));
      if (!r.ok) {
        if (r.reason !== 'same') failed.push(`${a.o.name} to ${b.o.name}`);
        continue;
      }
      trips++;
      for (const l of r.route.legs) {
        const f = doc.floors.find((x) => x.id === l.floorId)!;
        const hit = wallHit(f, l.points, [a.o.id, b.o.id]);
        if (hit) {
          walls.push(
            `${a.o.name} to ${b.o.name} through ${hit.wall.name} at ${Math.round(hit.x)}, ${Math.round(hit.y)}`,
          );
          break;
        }
      }
    }
  return { trips, failed, walls };
}

describe('directions keep out of walls', () => {
  it('office floor plan: goes in and out of every room by its doorway', () => {
    const doc = SCENES.office();
    const f = doc.floors[0];
    const res = audit(doc, 20);
    expect(res.trips).toBeGreaterThan(100);
    expect(res.failed).toEqual([]);
    expect(res.walls).toEqual([]);
    // The website's example: from the elevator to the conference room, in at its door gap.
    const lift = f.objects.find((o) => o.name === 'Elevator')!;
    const room = f.objects.find((o) => o.name === 'Conference room')!;
    const r = findRoute(doc, at(f, lift), at(f, room));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const pts = r.route.legs[0].points;
    const bottom = room.y + room.height / 2;
    // Where the line crosses the room's bottom wall: inside the doorway the drawing leaves.
    const gap = ASSET_BY_KEY['conference-room'].doorway!(room.width, room.height, 2)!;
    const left = room.x - room.width / 2;
    let crossing = NaN;
    for (let i = 2; i < pts.length; i += 2)
      if ((pts[i - 1] - bottom) * (pts[i + 1] - bottom) <= 0 && pts[i - 1] !== pts[i + 1]) {
        const t = (bottom - pts[i - 1]) / (pts[i + 1] - pts[i - 1]);
        crossing = pts[i - 2] + t * (pts[i] - pts[i - 2]) - left;
      }
    expect(crossing).toBeGreaterThanOrEqual(gap.x);
    expect(crossing).toBeLessThanOrEqual(gap.x + gap.width);
  });

  it('warehouse: racks, docks and the rooms along the back wall', () => {
    const res = audit(SCENES.warehouse(), 16);
    expect(res.failed).toEqual([]);
    expect(res.walls).toEqual([]);
  });

  it('uses a door placed on a room wall, and a room drawn without a border has no walls', () => {
    const doc = createMap('Office');
    const f = createFloor('Floor 1');
    doc.floors = [f];
    put(f, 'outer-walls', 400, 300, 'Building', { width: 800, height: 600 });
    const hall = put(f, 'reception-desk', 400, 60, 'Reception');
    // The doorway is in the bottom wall; a door on the top wall is the short way out to the reception.
    const office = put(f, 'private-office', 400, 300, 'Office 1', { width: 200, height: 160 });
    const door = put(f, 'door', 400, 220, 'Office door', { width: 30, height: 12 });
    const r = findRoute(doc, at(f, office), at(f, hall));
    expect(r.ok && r.route.legs.every((l) => !wallHit(f, l.points, [office.id, hall.id]))).toBe(true);
    if (!r.ok) return;
    const pts = r.route.legs[0].points;
    const viaDoor = pts.some((v, i) => i % 2 === 0 && Math.abs(v - door.x) < 30 && Math.abs(pts[i + 1] - door.y) < 20);
    expect(viaDoor).toBe(true);
    // No border drawn: nothing to walk round.
    const open = put(f, 'private-office', 650, 300, 'Office 2', { width: 160, height: 160, strokeWidth: 0 });
    const r2 = findRoute(doc, at(f, hall), at(f, open));
    expect(r2.ok && r2.route.length).toBeLessThan(330);
  });

  it('stops at the face of a wall to reach a sign drawn across it, never through it', () => {
    const doc = createMap('Garage');
    const f = createFloor('Floor 1');
    doc.floors = [f];
    put(f, 'road', 300, 100, 'Lane', { width: 600, height: 110 });
    put(f, 'road', 300, 400, 'Lane 2', { width: 600, height: 110 });
    put(f, 'wall', 80, 250, 'Wall', { width: 960, height: 20 });
    const sign = put(f, 'exit-sign', 100, 250, 'Exit sign', { width: 30, height: 50 });
    for (const y of [60, 420]) {
      const from = put(f, 'entrance', 300, y, 'Entrance');
      const r = findRoute(doc, at(f, from), at(f, sign));
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(wallHit(f, r.route.legs[0].points, [from.id, sign.id])).toBeNull();
      expect(r.route.length).toBeLessThan(400);
    }
  });

  it('reaches a room drawn with no way in through its own wall only, never another room', () => {
    const doc = createMap('Office');
    const f = createFloor('Floor 1');
    doc.floors = [f];
    put(f, 'outer-walls', 400, 300, 'Building', { width: 800, height: 600 });
    const lift = put(f, 'elevator', 100, 500, 'Elevator');
    // A building symbol inside a floor plan draws no door: no way in.
    const closed = put(f, 'office-building', 600, 150, 'Closed office', { width: 200, height: 140 });
    put(f, 'conference-room', 600, 380, 'Conference room', { width: 220, height: 140 });
    const r = findRoute(doc, at(f, lift), at(f, closed));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(wallHit(f, r.route.legs[0].points, [lift.id, closed.id])).toBeNull();
    expect(r.route.squeezed).toBe(false);
  });

  it('a building with floors inside: from a parking space, upstairs, to a room', () => {
    const doc = createQuickLot('Campus', { floors: 1, rows: 2, spacesPerRow: 6, accessible: 0 });
    const site = doc.floors[0];
    const building = put(site, 'office-building', 600, 150, 'Main office', { width: 240, height: 160 });
    put(site, 'building-entrance', 600, 240, 'Front door', { width: 70, height: 44, rotation: 180 });
    const one = createInteriorFloor(doc, building);
    doc.floors.push(one);
    const two = createInteriorFloor(doc, building);
    doc.floors.push(two);
    const shell = one.objects[0];
    const [L, T, W, H] = [shell.x - shell.width / 2, shell.y - shell.height / 2, shell.width, shell.height];
    put(one, 'double-door', shell.x, T + H, 'Lobby doors', { width: 36, height: 18 });
    for (const f of [one, two]) {
      const other = f === one ? two.id : one.id;
      put(f, 'stairs', L + W - 60, T + H / 2, 'Stairway 1', { connectsTo: [other] });
      put(f, 'elevator', L + W - 60, T + H / 2 + 90, 'Elevator 1', { connectsTo: [other] });
      // A row of offices along the top, and a wall with one gap down the middle.
      for (let i = 0; i < 4; i++)
        put(f, 'private-office', L + 70 + i * 130, T + 70, `Office ${f.name} ${i + 1}`, { width: 120, height: 120 });
      put(f, 'interior-wall', L + W / 2 - 40, T + H / 2 + 60, 'Wall', { width: 4, height: H * 0.6 - 40, rotation: 0 });
    }
    const a1 = site.objects.find((o) => o.kind === 'space' && o.label === 'A1')!;
    const target = two.objects.find((o) => o.name === 'Office Floor 2 2')!;
    const r = findRoute(doc, at(site, a1), at(two, target));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.route.steps.some((s) => s.kind === 'stairs' || s.kind === 'elevator')).toBe(true);
    for (const l of r.route.legs) {
      const f = doc.floors.find((x) => x.id === l.floorId)!;
      expect(wallHit(f, l.points, [a1.id, target.id])).toBeNull();
    }
    const res = audit(doc, 12);
    expect(res.failed).toEqual([]);
    expect(res.walls).toEqual([]);
  });

  it.each([
    ['school campus', () => SCENES.school()],
    ['dealership', () => SCENES.dealership()],
    ['dealership drawn over a photo', () => dealerLot()],
    ['valet garage, three floors', () => SCENES.valet()],
    [
      'quick parking garage, three floors',
      () => createQuickLot('Garage', { floors: 3, rows: 4, spacesPerRow: 12, accessible: 2 }),
    ],
  ])('%s: everything reachable, round buildings and walls', (_, make) => {
    const res = audit(make(), 12);
    expect(res.trips).toBeGreaterThan(50);
    expect(res.failed).toEqual([]);
    expect(res.walls).toEqual([]);
  });
});
