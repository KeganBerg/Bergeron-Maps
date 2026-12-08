import { tr } from '../i18n/appText';
import { ASSET_BY_KEY } from '../assets/library';
import { createFloor, createMap } from './factory';
import { newId } from './ids';
import { buildRowSpaces, DEFAULT_ROW } from './rows';
import type { FeatureType, Line, Side, SketchFloor } from './sketchReading';
import type { AssetObject, Floor, LayerRole, MapDocument, SpaceObject, TextObject } from './types';

/**
 * Turns what was read from sketch photos (src/model/sketchReading.ts) into a draft map made of
 * the app's own pieces: numbered rows of spaces, drive lanes, ramps, stairs and so on.
 *
 * Hand sketches are never to scale, so the scale comes from the counts: a row the sketch says
 * holds 23 spaces is drawn 23 spaces long. Each floor takes the middle value of its rows' scales,
 * which keeps one badly drawn row from stretching the rest. The photo goes under the floor at
 * that same scale, so the person can see at a glance whether the draft matches the sketch.
 */

/** One photo and what was read from it. Width and height are the photo's pixels. */
export interface SketchPage {
  width: number;
  height: number;
  floors: SketchFloor[];
  /** The photo as a data URL, laid under each of its floors. */
  photo?: string;
  fileName?: string;
}

const LANE_WIDTH = 110;
const PITCH = DEFAULT_ROW.spaceWidth + DEFAULT_ROW.gap;
/** Map px per photo px when a floor has no row to measure from. */
const FALLBACK_SCALE = 4;

const FEATURE_ASSET: Record<Exclude<FeatureType, 'other'>, string> = {
  entrance: 'entrance',
  exit: 'exit',
  ramp_up: 'ramp-up',
  ramp_down: 'ramp-down',
  stairs: 'stairs',
  elevator: 'elevator',
  pay_station: 'pay-station',
  gate: 'barrier-arm',
  hvac: 'hvac-unit',
  bike_rack: 'bike-rack',
  wall: 'wall',
};

const SIDE: Record<Side, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Row letters A to Z, then AA, AB and so on. Multi-floor maps lead with the floor number: 2B14. */
export function sketchRowPrefix(floorIndex: number, row: number, floors: number): string {
  let n = row;
  let letters = '';
  do {
    letters = String.fromCharCode(65 + (n % 26)) + letters;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `${floors > 1 ? floorIndex + 1 : ''}${letters}`;
}

/** Map px per photo px for a floor: the middle value over its rows that have a count. */
export function floorScale(floor: SketchFloor, page: Pick<SketchPage, 'width' | 'height'>): number {
  const scales = floor.rows
    .filter((r) => r.count)
    .map((r) => {
      const len = Math.hypot((r.line[2] - r.line[0]) * page.width, (r.line[3] - r.line[1]) * page.height);
      return (r.count! * PITCH) / len;
    })
    .filter((s) => Number.isFinite(s) && s > 0)
    .sort((a, b) => a - b);
  if (!scales.length) return FALLBACK_SCALE;
  const mid = Math.floor(scales.length / 2);
  return scales.length % 2 ? scales[mid] : (scales[mid - 1] + scales[mid]) / 2;
}

const layerFor = (floor: Floor, role: LayerRole) => floor.layers.find((l) => l.role === role)!.id;

function asset(
  floor: Floor,
  key: string,
  x: number,
  y: number,
  name: string,
  extra: Partial<AssetObject> = {},
): AssetObject {
  const def = ASSET_BY_KEY[key];
  return {
    id: newId('as'),
    kind: 'asset',
    assetKey: key,
    layerId: layerFor(floor, def.layer),
    x,
    y,
    width: def.width,
    height: def.height,
    rotation: 0,
    name,
    ...extra,
  };
}

/** How many spaces a row gets: its count, or as many as fit its drawn length when none was read. */
export const rowCount = (count: number | null, lengthInMap: number) =>
  count ?? Math.max(1, Math.round(lengthInMap / PITCH));

/** Marks accessible spaces at the start of the row, EV and compact spaces at its end. */
function markSpaces(spaces: SpaceObject[], row: { accessible: number; compact: number; ev: number }) {
  const n = spaces.length;
  const acc = Math.min(row.accessible, n);
  const ev = Math.min(row.ev, n - acc);
  const compact = Math.min(row.compact, n - acc - ev);
  spaces.forEach((s, i) => {
    if (i < acc) {
      s.variant = 'accessible';
      s.accessible = true;
    } else if (i >= n - ev) s.variant = 'ev';
    else if (i >= n - ev - compact) s.variant = 'compact';
  });
}

function buildFloor(sketch: SketchFloor, page: SketchPage, index: number, floors: number): Floor {
  const floor = createFloor(sketch.name);
  const scale = floorScale(sketch, page);
  const ox = sketch.pageBox[0] * page.width;
  const oy = sketch.pageBox[1] * page.height;
  const at = (x: number, y: number) => ({ x: (x * page.width - ox) * scale, y: (y * page.height - oy) * scale });
  const ends = (l: Line) => [at(l[0], l[1]), at(l[2], l[3])];

  for (const lane of sketch.lanes) {
    const [a, b] = ends(lane);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < PITCH) continue;
    const rotation = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    floor.objects.push(
      asset(floor, 'road', (a.x + b.x) / 2, (a.y + b.y) / 2, tr('Drive lane'), {
        width: length,
        height: LANE_WIDTH,
        rotation,
      }),
    );
  }

  const spacesLayer = layerFor(floor, 'spaces');
  sketch.rows.forEach((row, r) => {
    let [a, b] = ends(row.line);
    // Stalls hang off the row's local +y side; run the row the other way if that points away from the stalls.
    const t0 = Math.atan2(b.y - a.y, b.x - a.x);
    const [sx, sy] = SIDE[row.spacesSide];
    if (-Math.sin(t0) * sx + Math.cos(t0) * sy < 0) [a, b] = [b, a];
    const t = Math.atan2(b.y - a.y, b.x - a.x);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const count = rowCount(row.count, length);
    // Centered on the drawn edge, so a row a little longer or shorter than drawn stays in place.
    const along = (length - count * PITCH) / 2 + PITCH / 2;
    const depth = DEFAULT_ROW.spaceDepth / 2;
    const anchor = {
      x: a.x + Math.cos(t) * along - Math.sin(t) * depth,
      y: a.y + Math.sin(t) * along + Math.cos(t) * depth,
      rotation: (t * 180) / Math.PI,
    };
    const spec = { ...DEFAULT_ROW, id: newId('row'), count, prefix: sketchRowPrefix(index, r, floors) };
    floor.rows[spec.id] = spec;
    const spaces = buildRowSpaces(spec, anchor, spacesLayer);
    markSpaces(spaces, row);
    floor.objects.push(...spaces);
  });

  for (const f of sketch.features) {
    const p = at(f.at[0], f.at[1]);
    if (f.type === 'other') {
      if (!f.label) continue;
      const label: TextObject = {
        id: newId('tx'),
        kind: 'text',
        layerId: layerFor(floor, 'labels'),
        x: p.x,
        y: p.y,
        width: 160,
        height: 24,
        rotation: 0,
        text: f.label,
        fontSize: 16,
        color: '#1f2328',
      };
      floor.objects.push(label);
    } else {
      const key = FEATURE_ASSET[f.type];
      floor.objects.push(asset(floor, key, p.x, p.y, f.label || ASSET_BY_KEY[key].name));
    }
  }

  if (page.photo) {
    floor.background = {
      layerId: layerFor(floor, 'background'),
      src: page.photo,
      fileName: page.fileName,
      x: -ox * scale,
      y: -oy * scale,
      width: page.width * scale,
      height: page.height * scale,
      opacity: 0.45,
    };
  }
  return floor;
}

/** Builds the draft map: one floor for every floor read from every photo, in photo order. */
export function createSketchMap(name: string, pages: SketchPage[]): MapDocument {
  const doc = createMap(name);
  const all = pages.flatMap((page) => page.floors.map((floor) => ({ page, floor })));
  if (all.length) doc.floors = all.map(({ page, floor }, i) => buildFloor(floor, page, i, all.length));
  // Ramps, stairs and elevators know which floors they reach, so the viewer can say "Goes to Floor 2".
  doc.floors.forEach((f, i) => {
    const near = [doc.floors[i - 1]?.id, doc.floors[i + 1]?.id].filter((x): x is string => !!x);
    for (const o of f.objects)
      if (o.kind === 'asset' && ASSET_BY_KEY[o.assetKey]?.connector && near.length) o.connectsTo = near;
  });
  return doc;
}

/** Spaces the draft will hold, for the Create button. */
export function sketchTotal(pages: SketchPage[]): number {
  let total = 0;
  for (const page of pages)
    for (const floor of page.floors) {
      const scale = floorScale(floor, page);
      for (const r of floor.rows) {
        const len = Math.hypot((r.line[2] - r.line[0]) * page.width, (r.line[3] - r.line[1]) * page.height) * scale;
        total += rowCount(r.count, len);
      }
    }
  return total;
}
