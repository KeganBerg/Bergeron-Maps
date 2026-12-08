/**
 * Test support for walking directions: everything that can be wrong with a
 * route, checked against the map as drawn (not against the route grid, so a
 * mistake in the grid can't hide itself):
 *
 * - a line through a wall, a building or a room border (see wallHits.ts),
 * - a line through something solid (a column, a hedge, a pond),
 * - a line through a parked car's space, unless the route says it had to squeeze,
 * - a line through furniture, vehicles or other things that can be walked round,
 * - legs that don't join up: a floor change away from the stair or elevator,
 *   the next floor's walk starting somewhere else, the wrong floor at either end,
 * - "up" when the floor is below, or the other way round,
 * - more floor changes than the floors between the two ends need.
 */
import { ASSET_BY_KEY } from '../../assets/library';
import { spaceOutline, spaceSkew } from '../../assets/catalog/spaces';
import { floorGroup } from '../interiors';
import { toLocal } from '../shape';
import type { Floor, MapDocument, MapObject } from '../types';
import { type Place, type Route, type RouteLeg, connectorKind } from '../route';
import { doorsOf, spotOn } from '../route/places';
import { toWorld } from '../shape';
import { wallHit } from './wallHits';

/** How far (map px) a line may graze what it passes: lines are drawn a few px wide and corners are rounded. */
const SLACK = 3;

const inside = (o: MapObject, x: number, y: number, slack: number) => {
  const [lx, ly] = toLocal(o, x, y);
  return lx > slack && ly > slack && lx < o.width - slack && ly < o.height - slack;
};

/** Point in a parking space's drawn outline (angled stalls are slanted), `slack` px in from its edges. */
function inSpace(o: MapObject, x: number, y: number, slack: number): boolean {
  if (o.kind !== 'space' || !inside(o, x, y, slack)) return false;
  const variant = o.variant ?? (o.accessible ? 'accessible' : 'standard');
  if (variant !== 'angled') return true;
  const [lx, ly] = toLocal(o, x, y);
  const r = spaceOutline(variant, o.width, o.height, spaceSkew(o));
  // The two slanted sides: left edge (r[6],r[7])-(r[0],r[1]), right edge (r[2],r[3])-(r[4],r[5]).
  const side = (ax: number, ay: number, bx: number, by: number) => (bx - ax) * (ly - ay) - (by - ay) * (lx - ax);
  return side(r[6], r[7], r[0], r[1]) < 0 && side(r[2], r[3], r[4], r[5]) < 0;
}

type Solid = 'solid' | 'space' | 'thing';

/** What a route may not cross on a floor, and how bad crossing it is. */
function solids(floor: Floor, ends: string[]): { o: MapObject; as: Solid }[] {
  const out: { o: MapObject; as: Solid }[] = [];
  const hidden = new Set(floor.layers.filter((l) => !l.visible).map((l) => l.id));
  for (const o of floor.objects) {
    if (o.hidden || hidden.has(o.layerId) || ends.includes(o.id)) continue;
    if (o.kind === 'space') {
      if (o.variant !== 'no-parking') out.push({ o, as: 'space' });
      continue;
    }
    if (o.kind !== 'asset') continue;
    const def = ASSET_BY_KEY[o.assetKey];
    if (!def || def.connector) continue;
    // A department drawn inside a route's end is gone into with it.
    if (floor.objects.some((e) => ends.includes(e.id) && inside(o, e.x, e.y, 0))) continue;
    if (def.walk === 'block') out.push({ o, as: 'solid' });
    else if (def.creates === 'space') out.push({ o, as: 'space' });
    else if (!def.walk && def.layer === 'landmarks' && Math.min(o.width, o.height) >= 20) {
      const cat = def.category;
      if (cat === 'Vehicles' || cat === 'Offices and interiors' || cat === 'Outdoor environment')
        out.push({ o, as: 'thing' });
    }
  }
  return out;
}

export interface RouteProblem {
  kind: 'wall' | 'solid' | 'space' | 'thing' | 'chain' | 'way' | 'floors' | 'ends' | 'door';
  text: string;
}

/** Every [x, y] along a leg, one map px apart. */
function* along(points: number[]) {
  for (let i = 2; i < points.length; i += 2) {
    const [ax, ay, bx, by] = [points[i - 2], points[i - 1], points[i], points[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
    for (let s = 0; s <= n; s++) yield [ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n] as const;
  }
}

/** Within `d` px of an object's box. */
const near = (o: MapObject, x: number, y: number, d: number) => inside(o, x, y, -d);

const label = (o: MapObject) =>
  o.kind === 'space' ? `space ${o.label}` : o.name || (o.kind === 'asset' ? o.assetKey : o.kind);

/**
 * What's wrong with `route` from `from` to `to` (an empty list when nothing is).
 * `things`: also report lines through furniture, vehicles and the like.
 */
export function routeProblems(
  doc: MapDocument,
  route: Route,
  from: Place,
  to: Place,
  opts: { things?: boolean } = {},
): RouteProblem[] {
  const out: RouteProblem[] = [];
  const floorOf = (id: string) => doc.floors.find((f) => f.id === id)!;
  // A tapped spot on a space or in a building is that space or building's way out (see spotOn).
  const endId = (p: Place) => p.objectId ?? spotOn(floorOf(p.floorId), p.x, p.y)?.id;
  const ends = [endId(from), endId(to)].filter((x): x is string => !!x);

  for (const leg of route.legs) {
    const f = floorOf(leg.floorId);
    const hit = wallHit(f, leg.points, ends);
    if (hit) out.push({ kind: 'wall', text: `${f.name}: through ${label(hit.wall)} at ${xy(hit.x, hit.y)}` });
    const list = solids(f, ends);
    const seen = new Set<MapObject>();
    for (const [x, y] of along(leg.points)) {
      for (const { o, as } of list) {
        if (seen.has(o)) continue;
        if (as === 'thing' && !opts.things) continue;
        if (as === 'space' && route.squeezed) continue;
        const hitIt = as === 'space' ? inSpace(o, x, y, SLACK) : inside(o, x, y, SLACK);
        if (!hitIt) continue;
        seen.add(o);
        out.push({ kind: as, text: `${f.name}: through ${label(o)} at ${xy(x, y)}` });
      }
    }
  }

  // The walks and floor changes join up, from the start's floor to the destination's.
  let floorId = from.floorId;
  let at: [number, number] | null = null;
  let walked = false;
  let landed: string | null = null;
  for (const s of route.steps) {
    if (s.floorId !== floorId)
      out.push({
        kind: 'chain',
        text: `step "${s.text}" is on ${floorOf(s.floorId).name}, not ${floorOf(floorId).name}`,
      });
    if (s.kind === 'walk') {
      const leg = route.legs[s.leg!];
      if (leg.floorId !== s.floorId) out.push({ kind: 'chain', text: `walk "${s.text}" drawn on another floor` });
      const [sx, sy] = [leg.points[0], leg.points[1]];
      const outs = landed ? floorOf(s.floorId).objects.filter((o) => kindOf(o) === landed) : [];
      if (outs.length && !outs.some((o) => near(o, sx, sy, 60)))
        out.push({
          kind: 'chain',
          text: `walk "${s.text}" starts ${xy(sx, sy)}, not at a ${landed} on ${floorOf(s.floorId).name}`,
        });
      landed = null;
      if (at && Math.hypot(leg.points[0] - at[0], leg.points[1] - at[1]) > 60)
        out.push({
          kind: 'chain',
          text: `walk "${s.text}" starts ${xy(leg.points[0], leg.points[1])}, away from ${xy(...at)}`,
        });
      const n = leg.points.length;
      at = [leg.points[n - 2], leg.points[n - 1]];
      walked = true;
      continue;
    }
    const f = floorOf(s.floorId);
    // A floor change is taken at a stair, elevator, ramp or entrance on that floor.
    const way = f.objects.find(
      (o) =>
        o.kind === 'asset' &&
        (ASSET_BY_KEY[o.assetKey]?.connector || ASSET_BY_KEY[o.assetKey]?.entersBuilding) &&
        near(o, s.x, s.y, 2),
    );
    // (A floor with none of that kind drawn has a landing where the one above or below is.)
    const drawn = f.objects.some((o) => kindOf(o) === s.kind || (s.kind === 'inside' && kindOf(o) === 'entrance'));
    if (!way && drawn && s.kind !== 'outside')
      out.push({
        kind: 'chain',
        text: `"${s.text}" at ${xy(s.x, s.y)} on ${f.name}: no stair, elevator or ramp there`,
      });
    if (walked && at && way && !near(way, at[0], at[1], 60))
      out.push({ kind: 'chain', text: `"${s.text}": the walk ends ${xy(...at)}, away from ${label(way)}` });
    if (s.kind !== 'inside' && s.kind !== 'outside' && s.kind !== 'walkway') {
      const group = floorGroup(doc, f);
      const up = group.indexOf(floorOf(s.toFloorId!)) > group.indexOf(f);
      const says = s.tag ?? s.text;
      const wrong = up ? /\bdown\b/i.test(says) : /\bup\b/i.test(says);
      if (wrong) out.push({ kind: 'way', text: `"${says}" from ${f.name} to ${floorOf(s.toFloorId!).name}` });
    }
    floorId = s.toFloorId!;
    // The walk on the next floor starts at a connector of the same kind there (when one is drawn).
    landed = way ? kindOf(way) : null;
    at = null;
    walked = false;
  }
  if (floorId !== to.floorId)
    out.push({ kind: 'chain', text: `ends on ${floorOf(floorId).name}, not ${floorOf(to.floorId).name}` });

  // The line starts at the start and finishes at the destination.
  const first = route.legs[0],
    last = route.legs[route.legs.length - 1];
  const endOk = (p: Place, x: number, y: number) => {
    // A tapped spot on a space or in a building starts from that space, or the building's way out.
    const f = floorOf(p.floorId);
    const o = p.objectId ? f.objects.find((q) => q.id === p.objectId) : spotOn(f, p.x, p.y);
    return o ? near(o, x, y, 90) : Math.hypot(x - p.x, y - p.y) < 150;
  };
  if (first && first.floorId === from.floorId && !endOk(from, first.points[0], first.points[1]))
    out.push({ kind: 'ends', text: `starts at ${xy(first.points[0], first.points[1])}, not at the start` });
  if (last && last.floorId === to.floorId) {
    const n = last.points.length;
    if (!endOk(to, last.points[n - 2], last.points[n - 1]))
      out.push({ kind: 'ends', text: `ends at ${xy(last.points[n - 2], last.points[n - 1])}, not at the destination` });
  }

  // A room or building is gone into and left by its door: its drawn doorway, or a door or entrance on it.
  const viaDoor = (p: Place, leg: RouteLeg | undefined) => {
    if (!leg || leg.floorId !== p.floorId || !p.objectId) return;
    const f = floorOf(p.floorId);
    const o = f.objects.find((q) => q.id === p.objectId);
    const def = o?.kind === 'asset' ? ASSET_BY_KEY[o.assetKey] : undefined;
    if (!o || !def || !(def.enterable || def.doorway) || def.walk === 'opener') return;
    // Through a door or entrance drawn on it (anywhere across it), or within reach of the middle of its doorway.
    const doors = doorsOf(f, o);
    const gap =
      (o.strokeWidth ?? def.strokeWidth) > 0
        ? def.doorway?.(o.width, o.height, o.strokeWidth ?? def.strokeWidth)
        : null;
    const mid = gap ? toWorld(o, gap.x + gap.width / 2, o.height) : null;
    if (!doors.length && !mid) return;
    const through = (x: number, y: number) => {
      if (mid && Math.hypot(x - mid[0], y - mid[1]) < 30) return true;
      return doors.some((d) => {
        const [lx, ly] = toLocal(d, x, y);
        return lx > -4 && ly > -4 && lx < d.width + 4 && ly < d.height + 4;
      });
    };
    for (const [x, y] of along(leg.points)) if (through(x, y)) return;
    out.push({ kind: 'door', text: `${f.name}: doesn't go through the door of ${label(o)}` });
  };
  viaDoor(from, route.legs[0]);
  viaDoor(to, route.legs[route.legs.length - 1]);

  // Only the floors in between: never down to come back up.
  const a = floorOf(from.floorId),
    b = floorOf(to.floorId);
  const group = floorGroup(doc, a);
  if (group.includes(b)) {
    const ia = group.indexOf(a),
      ib = group.indexOf(b);
    const lo = Math.min(ia, ib),
      hi = Math.max(ia, ib);
    for (const s of route.steps) {
      if (!s.toFloorId) continue;
      const k = group.indexOf(floorOf(s.toFloorId));
      if (k >= 0 && (k < lo || k > hi))
        out.push({ kind: 'floors', text: `goes to ${floorOf(s.toFloorId).name}, outside ${a.name} to ${b.name}` });
    }
  }
  return out;
}

/** A connector's kind (elevator, stairs, ramp, …), or "entrance" for a way into a building. */
function kindOf(o: MapObject): string | null {
  if (o.kind !== 'asset') return null;
  const def = ASSET_BY_KEY[o.assetKey];
  if (def?.connector) return connectorKind(o.assetKey);
  return def?.entersBuilding ? 'entrance' : null;
}

const xy = (x: number, y: number) => `(${Math.round(x)}, ${Math.round(y)})`;
