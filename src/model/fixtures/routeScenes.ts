/**
 * Test support for walking directions: small maps built from the symbol
 * library, so every kind of symbol can be put between a start and a
 * destination, on every kind of ground, at several angles, and floors can be
 * joined by every kind of connector.
 */
import { ASSET_BY_KEY } from '../../assets/library';
import { createFloor, createMap } from '../factory';
import { buildRowSpaces, DEFAULT_ROW } from '../rows';
import type { AssetObject, Floor, MapDocument, RowSpec } from '../types';

let ids = 0;

/** Puts a symbol on a floor, centered on (x, y), at its library size unless told otherwise. */
export function put(f: Floor, key: string, x: number, y: number, name: string, o: Partial<AssetObject> = {}) {
  const def = ASSET_BY_KEY[key];
  if (!def) throw new Error(`no symbol ${key}`);
  const a: AssetObject = {
    id: `rs${++ids}`,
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

/** A row of parking spaces; (x, y) is the middle of the first one. */
export function stalls(f: Floor, prefix: string, count: number, x: number, y: number, rotation = 0, angle?: number) {
  const spec: RowSpec = { ...DEFAULT_ROW, id: `row${++ids}`, count, prefix, start: 1, ...(angle ? { angle } : {}) };
  f.rows[spec.id] = spec;
  const sp = buildRowSpaces(spec, { x, y, rotation }, f.layers.find((l) => l.role === 'spaces')!.id);
  f.objects.push(...sp);
  return sp;
}

/** What the ground between the start and the destination is. */
export type Ground = 'open' | 'road' | 'plan' | 'lot';
export const GROUNDS: Ground[] = ['open', 'road', 'plan', 'lot'];

/**
 * A 1000 x 600 map: a start on the left, a destination on the right, and
 * the ground between them. `big`: the map is stretched to 9000 px wide by
 * something far away, so the route grid's squares are about four times as big.
 */
export function stage(ground: Ground, big = false) {
  const doc = createMap('Route test');
  const f = createFloor('Floor 1');
  doc.floors = [f];
  if (ground === 'plan') put(f, 'outer-walls', 500, 300, 'Building', { width: 1000, height: 600 });
  if (ground === 'road') put(f, 'road', 500, 300, 'Lane', { width: 1000, height: 110 });
  if (ground === 'lot') {
    put(f, 'road', 500, 300, 'Lane', { width: 1000, height: 120 });
    stalls(f, 'A', 16, 140, 195);
    stalls(f, 'B', 16, 140 + 15 * 45, 405, 180);
  }
  if (big) put(f, 'flagpole', 8800, 300, 'Far flagpole');
  const from = put(f, 'pin-general', 60, 300, 'Start');
  const to = put(f, 'pin-meeting', 940, 300, 'Destination');
  return { doc, f, from, to };
}

/** Symbols a route has to go round (or, for rooms and buildings, into by their door): one of each, by how it's walked. */
export function obstacleKeys(): string[] {
  const out: string[] = [];
  for (const [key, def] of Object.entries(ASSET_BY_KEY)) {
    if (def.connector || def.creates === 'space') continue;
    const solid = def.walk === 'block' || def.walk === 'land' || def.enterable || key === 'custom-building';
    const thing =
      !def.walk &&
      def.layer === 'landmarks' &&
      ['Vehicles', 'Offices and interiors', 'Outdoor environment', 'Schools and campuses'].includes(def.category);
    const room = !def.walk && def.category === 'Offices and interiors' && def.layer === 'structure';
    if ((solid || thing || room) && key !== 'outer-walls' && !def.dashed) out.push(key);
  }
  return out;
}

/** Floors joined by one kind of connector. */
export interface Tower {
  doc: MapDocument;
  floors: Floor[];
}

/**
 * A garage `n` floors high, the same on every floor: a lane, two rows of
 * spaces, and connectors of the given kinds at the ends. `goesTo`: 'next'
 * (each joins the floors above and below), 'all' (every floor), or 'unset'
 * (no "Goes to": older maps). `skip`: floors (by index) the connectors aren't drawn on.
 */
export function tower(n: number, kinds: string[], goesTo: 'next' | 'all' | 'unset', skip: number[] = []): Tower {
  const doc = createMap('Tower');
  const floors = Array.from({ length: n }, (_, i) => createFloor(`Floor ${i + 1}`));
  doc.floors = floors;
  floors.forEach((f, i) => {
    put(f, 'road', 500, 300, 'Lane', { width: 1000, height: 120 });
    stalls(f, `${i + 1}A`, 16, 140, 195);
    stalls(f, `${i + 1}B`, 16, 140 + 15 * 45, 405, 180);
    if (skip.includes(i)) return;
    kinds.forEach((k, j) => {
      const def = ASSET_BY_KEY[k];
      const others = floors.filter((g, gi) => g !== f && (goesTo === 'all' || Math.abs(gi - i) === 1)).map((g) => g.id);
      // Ramps run along the lane at the right end; the others stand in a column on the left.
      const ramp = k.includes('ramp') || k === 'level-up' || k === 'level-down';
      const x = ramp ? 1100 : -60;
      const y = ramp ? 300 : 120 + j * 120;
      put(f, k, x, y, `${def.name} ${j + 1}`, {
        ...(ramp ? { width: 200, height: 120 } : {}),
        ...(goesTo === 'unset' ? {} : { connectsTo: others }),
      });
    });
  });
  return { doc, floors };
}

/** Turns everything on a floor by `deg` round (cx, cy), as if the whole layout were drawn at an angle. */
export function turnAll(f: Floor, deg: number, cx = 500, cy = 300) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  for (const o of f.objects) {
    const dx = o.x - cx,
      dy = o.y - cy;
    o.x = cx + dx * c - dy * s;
    o.y = cy + dx * s + dy * c;
    o.rotation = (o.rotation + deg) % 360;
  }
}

export type StallKind = 'straight' | 'angled 60°' | 'angled 45°' | 'parallel' | 'compact';

/**
 * A lot of three rows of one kind of space round a lane (and a second lane
 * below, when `lanes`), with an entrance and stairs, optionally with a grass
 * divider between the last two rows, turned `deg` as a whole.
 */
export function lotOf(kind: StallKind, deg: number, islands: boolean, lanes: boolean) {
  const doc = createMap('Lot');
  const f = createFloor('Floor 1');
  doc.floors = [f];
  const parallel = kind === 'parallel';
  const w = parallel ? 110 : kind === 'compact' ? 38 : 45;
  const d = parallel ? 45 : kind === 'compact' ? 75 : 90;
  const angle = kind === 'angled 60°' ? 60 : kind === 'angled 45°' ? 45 : undefined;
  const n = parallel ? 7 : 16;
  const row = (prefix: string, x: number, y: number, rotation: number) => {
    const spec: RowSpec = {
      ...DEFAULT_ROW,
      id: `row${++ids}`,
      count: n,
      prefix,
      spaceWidth: w,
      spaceDepth: d,
      ...(angle ? { angle } : {}),
    };
    f.rows[spec.id] = spec;
    const sp = buildRowSpaces(spec, { x, y, rotation }, f.layers.find((l) => l.role === 'spaces')!.id);
    if (parallel) sp.forEach((o) => (o.variant = 'parallel'));
    f.objects.push(...sp);
  };
  const gap = islands ? 30 : 0;
  if (lanes) {
    put(f, 'road', 500, 300, 'Lane', { width: 1000, height: 120 });
    put(f, 'road', 500, 420 + 2 * d + gap, 'Lane 2', { width: 1000, height: 120 });
  }
  row('A', 140, 240 - d / 2, 0);
  row('B', 140 + (n - 1) * w, 360 + d / 2, 180);
  if (islands) put(f, 'grass-divider', 140 + ((n - 1) * w) / 2, 360 + d + 15, 'Divider', { width: n * w, height: 30 });
  row('C', 140, 360 + d + gap + d / 2, 0);
  put(f, 'entrance', 30, 300, 'Entrance');
  put(f, 'stairs', 1050, 420 + d, 'Stairs');
  turnAll(f, deg);
  return { doc, f };
}
