import { describe, expect, it } from 'vitest';
import { SCENES as JOINS } from '../../scripts/asset-audit/scenes';
import { SCENES } from '../../scripts/industry-shots/scenes';
import { ASSET_BY_KEY } from '../assets/library';
import { dealerLot } from './fixtures/dealerLot';
import { routeProblems } from './fixtures/routeChecks';
import { GROUNDS, obstacleKeys, put, stage, tower } from './fixtures/routeScenes';
import { placeOf, placesOn, tripsBetween } from './fixtures/routeTrips';
import { createQuickLot } from './quickLot';
import { findRoute } from './route';
import type { MapDocument } from './types';

/**
 * Walking directions on every kind of map the symbol library can build: each
 * route is checked against the map as drawn (fixtures/routeChecks.ts). It may
 * not go through a wall, a building, something solid, a parked car or
 * furniture; its walks and floor changes have to join up; it says "up" only
 * when it goes up; and it doesn't leave the floors between the two ends.
 * Every problem is listed by name, so a failure says which symbol, angle and
 * floor broke.
 */

const ANGLES = [0, 30, 90];

/** One trip on a small map: the problems with it, or why there's no route. */
function trip(doc: MapDocument, a: { f: { id: string }; o: { id: string; x: number; y: number } }, b: typeof a) {
  const from = { floorId: a.f.id, objectId: a.o.id, x: a.o.x, y: a.o.y };
  const to = { floorId: b.f.id, objectId: b.o.id, x: b.o.x, y: b.o.y };
  const r = findRoute(doc, from, to);
  if (!r.ok) return [`no route (${r.reason})`];
  return [
    ...(r.route.squeezed ? ['squeezed between parked cars'] : []),
    ...routeProblems(doc, r.route, from, to, { things: true }).map((p) => `${p.kind}: ${p.text}`),
  ];
}

describe('directions round every symbol in the library', () => {
  // Each symbol a route has to go round (or into by its door), in the way, on each kind of ground.
  it.each(GROUNDS)('on %s ground', (ground) => {
    const problems: string[] = [];
    obstacleKeys().forEach((key, i) => {
      const def = ASSET_BY_KEY[key];
      const rot = ANGLES[i % ANGLES.length];
      const { doc, f, from, to } = stage(ground, i % 4 === 0);
      const k = 220 / Math.max(def.width, def.height);
      put(f, key, 500, 300, 'In the way', {
        width: def.width * k,
        height: Math.max(def.height * k, 40),
        rotation: rot,
      });
      for (const p of trip(doc, { f, o: from }, { f, o: to })) problems.push(`${key} at ${rot}°: ${p}`);
    });
    expect(problems).toEqual([]);
  });

  it('through the gap in a wall, fence or hedge, at any angle, on fine and coarse grids', () => {
    const walls = ['wall', 'interior-wall', 'glass-wall', 'fence', 'guardrail', 'concrete-divider', 'hedge'];
    const problems: string[] = [];
    let n = 0;
    for (const ground of GROUNDS)
      for (const key of walls)
        for (const rot of [90, 60, 45, 20]) {
          const big = n % 2 === 0;
          const gapAt = [-150, 0, 150][n++ % 3];
          const { doc, f, from, to } = stage(ground, big);
          const a = (rot * Math.PI) / 180;
          // A wall 1400 px long through the middle at `rot`, with a 50 px gap `gapAt` along it.
          const seg = (s0: number, s1: number) =>
            put(f, key, 500 + Math.cos(a) * ((s0 + s1) / 2), 300 + Math.sin(a) * ((s0 + s1) / 2), 'Wall', {
              width: s1 - s0,
              height: key === 'hedge' ? 22 : 6,
              rotation: rot,
            });
          seg(-700, gapAt - 25);
          seg(gapAt + 25, 700);
          for (const p of trip(doc, { f, o: from }, { f, o: to }))
            problems.push(`${ground}${big ? ' (big map)' : ''} ${key} at ${rot}°, gap at ${gapAt}: ${p}`);
        }
    expect(problems).toEqual([]);
  });

  it('into and out of every room and building by its door, turned any way', () => {
    const rooms = Object.entries(ASSET_BY_KEY)
      .filter(
        ([k, d]) =>
          k !== 'outer-walls' &&
          !d.dashed &&
          (d.enterable || (d.category === 'Offices and interiors' && d.layer === 'structure')),
      )
      .map(([k]) => k);
    const problems: string[] = [];
    rooms.forEach((key, i) => {
      for (const ground of ['plan', 'open'] as const) {
        const rot = [0, 90, 180, 270, 45][(i + (ground === 'open' ? 2 : 0)) % 5];
        const { doc, f, from, to } = stage(ground);
        const def = ASSET_BY_KEY[key];
        const k = 200 / Math.max(def.width, def.height);
        const room = put(f, key, 500, 300, 'Room', {
          width: def.width * k,
          height: Math.max(def.height * k, 80),
          rotation: rot,
        });
        if (ground === 'open') {
          // On a site map a building is gone into by an entrance on its door side (the bottom, turned with it).
          const a = ((rot + 90) * Math.PI) / 180;
          put(
            f,
            'building-entrance',
            500 + Math.cos(a) * (room.height / 2),
            300 + Math.sin(a) * (room.height / 2),
            'Door',
            {
              rotation: rot,
            },
          );
        }
        for (const [p, q] of [
          [from, room],
          [room, to],
          [from, to],
        ])
          for (const pr of trip(doc, { f, o: p }, { f, o: q }))
            problems.push(`${ground} ${key} at ${rot}°, ${p.name} to ${q.name}: ${pr}`);
      }
    });
    expect(problems).toEqual([]);
  });
});

describe('directions between floors, by every kind of floor connection', () => {
  const KINDS = [
    ['elevator'],
    ['stairs'],
    ['escalator'],
    ['ramp'],
    ['ramp-up', 'ramp-down'],
    ['vehicle-ramp'],
    ['stairwell'],
    ['elevator-bank'],
    ['elevator-lobby'],
    ['accessible-ramp'],
    ['level-up', 'level-down'],
    ['floor-connection'],
    ['stairs', 'elevator'],
    ['ramp', 'stairs', 'elevator'],
  ];
  // Up and down, one floor and several, and on one floor.
  const PAIRS = [
    [0, 3],
    [3, 0],
    [1, 2],
    [2, 0],
    [0, 1],
    [2, 2],
  ];
  /** Stairs, escalators and the plain floor connection badge aren't step-free. */
  const stepFree = (kinds: string[]) => kinds.some((k) => !/stair|escalator|floor-connection/.test(k));

  it.each(KINDS.map((k) => [k.join(' and '), k]))('%s', (_, kinds) => {
    const problems: string[] = [];
    for (const goesTo of ['next', 'all', 'unset'] as const)
      for (const skip of [[], [1]])
        for (const avoidStairs of [false, true]) {
          const { doc, floors } = tower(4, kinds as string[], goesTo, skip);
          for (const [a, b] of PAIRS) {
            const sa = floors[a].objects.find((o) => o.kind === 'space' && o.label === `${a + 1}A3`)!;
            const sb = floors[b].objects.find((o) => o.kind === 'space' && o.label === `${b + 1}B12`)!;
            const from = placeOf(floors[a], sa),
              to = placeOf(floors[b], sb);
            const tag = `"Goes to" ${goesTo}${skip.length ? ', none drawn on Floor 2' : ''}${avoidStairs ? ', step-free' : ''}, Floor ${a + 1} to ${b + 1}`;
            const r = findRoute(doc, from, to, { avoidStairs });
            if (!r.ok) {
              if (a === b || !avoidStairs || stepFree(kinds as string[])) problems.push(`${tag}: no route`);
              continue;
            }
            if (a !== b && r.route.changes === 0) problems.push(`${tag}: never changes floor`);
            if (a === b && r.route.changes > 0) problems.push(`${tag}: leaves the floor`);
            if (avoidStairs && r.route.steps.some((s) => s.kind === 'stairs' || s.kind === 'escalator'))
              problems.push(`${tag}: takes stairs`);
            for (const p of routeProblems(doc, r.route, from, to)) problems.push(`${tag}: ${p.kind}: ${p.text}`);
          }
        }
    expect(problems).toEqual([]);
  });

  it('a stair drawn at the other end of the floor below is no shortcut across the building', () => {
    // Floor 2 has stairs at both ends; Floor 1 only at the west end (as on a ground floor drawn with fewer).
    const { doc, floors } = tower(3, ['elevator'], 'next');
    const [one, two] = floors;
    put(one, 'stairs', -60, 240, 'West stairs', { connectsTo: [two.id] });
    put(two, 'stairs', -60, 240, 'West stairs', { connectsTo: [one.id] });
    put(two, 'stairs', 1060, 300, 'East stairs', { connectsTo: [one.id] });
    // From the east end of Floor 2 to the west end of Floor 3: up, never down first.
    const sa = two.objects.find((o) => o.kind === 'space' && o.label === '2B1')!;
    const sb = floors[2].objects.find((o) => o.kind === 'space' && o.label === '3A1')!;
    const r = findRoute(doc, placeOf(two, sa), placeOf(floors[2], sb));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.route.steps.filter((s) => s.toFloorId).map((s) => s.toFloorId)).toEqual([floors[2].id]);
    expect(routeProblems(doc, r.route, placeOf(two, sa), placeOf(floors[2], sb))).toEqual([]);
  });

  it('says which way a ramp named for the other direction goes', () => {
    const { doc, floors } = tower(2, [], 'next');
    const [one, two] = floors;
    put(one, 'ramp', 1100, 300, 'Down ramp from Floor 2', { width: 200, height: 120, connectsTo: [two.id] });
    put(two, 'ramp', 1100, 300, 'Down ramp to Floor 1', { width: 200, height: 120, connectsTo: [one.id] });
    const a = one.objects.find((o) => o.kind === 'space')!;
    const b = two.objects.find((o) => o.kind === 'space')!;
    const r = findRoute(doc, placeOf(one, a), placeOf(two, b));
    expect(r.ok && r.route.steps.find((s) => s.kind === 'ramp')?.text).toBe(
      'Take Down ramp from Floor 2 up to Floor 2',
    );
  });
});

describe('directions between everything on the sample maps', () => {
  const maps: [string, () => MapDocument][] = [
    ...Object.entries(SCENES).map(([k, make]): [string, () => MapDocument] => [`industry: ${k}`, make]),
    ...Object.entries(JOINS).map(([k, make]): [string, () => MapDocument] => [`join test: ${k}`, make]),
    ['dealership drawn over a photo', dealerLot],
    ['quick lot, one space', () => createQuickLot('G', { floors: 1, rows: 1, spacesPerRow: 1, accessible: 0 })],
    ['quick garage, four floors', () => createQuickLot('G', { floors: 4, rows: 6, spacesPerRow: 30, accessible: 3 })],
  ];
  it.each(maps)('%s', (_, make) => {
    const doc = make();
    const res = tripsBetween(doc, placesOn(doc, 9), { things: true });
    expect(res.failed).toEqual([]);
    expect(res.problems).toEqual([]);
  });
});
