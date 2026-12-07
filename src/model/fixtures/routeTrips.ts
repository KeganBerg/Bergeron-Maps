/**
 * Test support for walking directions: route between many places on a map
 * and collect every problem routeChecks.ts finds, as short readable lines.
 */
import { ASSET_BY_KEY } from '../../assets/library';
import { findRoute, type Place, type RouteOptions } from '../route';
import type { Floor, MapDocument, MapObject } from '../types';
import { routeProblems } from './routeChecks';

export const placeOf = (f: Floor, o: MapObject): Place => ({ floorId: f.id, objectId: o.id, x: o.x, y: o.y });

/** Places people route to and from: parking spaces and named symbols (not walls), every `step`th one so there are about `max`. */
export function placesOn(doc: MapDocument, max: number): { f: Floor; o: MapObject }[] {
  const all = doc.floors.flatMap((f) =>
    f.objects
      .filter((o) => {
        if (o.hidden) return false;
        if (o.kind === 'space') return o.variant !== 'no-parking';
        if (o.kind !== 'asset') return false;
        const def = ASSET_BY_KEY[o.assetKey];
        if (!def || def.walk === 'block' || o.assetKey === 'outer-walls') return false;
        if (def.walk === 'ignore' || def.layer === 'background') return false;
        return !!o.name || !!def.connector;
      })
      .map((o) => ({ f, o })),
  );
  const step = Math.max(1, Math.ceil(all.length / max));
  return all.filter((_, i) => i % step === 0);
}

const nameOf = (o: MapObject) => (o.kind === 'space' ? `space ${o.label}` : o.name || o.id);

export interface TripReport {
  trips: number;
  /** "A to B: what's wrong" */
  problems: string[];
  /** "A to B" pairs with no route at all. */
  failed: string[];
}

/** Routes between every two of `places` (both ways) and checks each. */
export function tripsBetween(
  doc: MapDocument,
  places: { f: Floor; o: MapObject }[],
  opts: RouteOptions & { things?: boolean } = {},
): TripReport {
  const rep: TripReport = { trips: 0, problems: [], failed: [] };
  for (const a of places)
    for (const b of places) {
      if (a.o === b.o) continue;
      const from = placeOf(a.f, a.o),
        to = placeOf(b.f, b.o);
      const r = findRoute(doc, from, to, opts);
      if (!r.ok) {
        if (r.reason !== 'same') rep.failed.push(`${nameOf(a.o)} to ${nameOf(b.o)}`);
        continue;
      }
      rep.trips++;
      for (const p of routeProblems(doc, r.route, from, to, opts))
        rep.problems.push(`${nameOf(a.o)} (${a.f.name}) to ${nameOf(b.o)} (${b.f.name}): ${p.kind}: ${p.text}`);
    }
  return rep;
}
