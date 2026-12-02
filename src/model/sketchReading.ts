/**
 * What Claude read from a photo of a hand-drawn sketch (worker/sketch.js), checked and tidied
 * before the app builds anything from it. The answer comes from outside the app, so every
 * number is clamped and every list is capped here, and anything malformed is dropped rather
 * than trusted. Coordinates are fractions of the photo (0 to 1, from the top-left corner).
 */

export type Side = 'up' | 'down' | 'left' | 'right';
export type Line = [number, number, number, number];

export interface SketchRow {
  label: string;
  /** Null when the count could not be read at all. */
  count: number | null;
  /** False when Claude counted the drawn stalls because no number was written. */
  countWritten: boolean;
  /** Along the row's front edge, the side facing the drive lane. */
  line: Line;
  /** Which way the stalls run from that edge in the photo. */
  spacesSide: Side;
  accessible: number;
  compact: number;
  ev: number;
}

export const FEATURE_TYPES = [
  'entrance',
  'exit',
  'ramp_up',
  'ramp_down',
  'stairs',
  'elevator',
  'pay_station',
  'gate',
  'hvac',
  'bike_rack',
  'wall',
  'other',
] as const;
export type FeatureType = (typeof FEATURE_TYPES)[number];

export interface SketchFloor {
  name: string;
  /** The part of the photo this floor's drawing takes up: [x0, y0, x1, y1]. */
  pageBox: Line;
  rows: SketchRow[];
  lanes: Line[];
  features: { type: FeatureType; label: string; at: [number, number] }[];
  /** Plain notes about what could not be read, for the person to check. */
  unsure: string[];
}

/** Most rows of spaces in one row of a sketch, and the most of anything per floor. */
export const SKETCH_LIMITS = { spacesPerRow: 200, rowsPerFloor: 80, itemsPerFloor: 120, floors: 12 } as const;

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const text = (v: unknown, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const frac = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : NaN;
};
const whole = (v: unknown, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
};

function readLine(v: unknown): Line | null {
  if (!Array.isArray(v) || v.length < 4) return null;
  const l = v.slice(0, 4).map(frac);
  return l.every(Number.isFinite) ? (l as Line) : null;
}

function readPoint(v: unknown): [number, number] | null {
  if (!Array.isArray(v) || v.length < 2) return null;
  const p = v.slice(0, 2).map(frac);
  return p.every(Number.isFinite) ? (p as [number, number]) : null;
}

function readRow(v: unknown): SketchRow | null {
  const r = obj(v);
  const line = readLine(r.line);
  if (!line || Math.hypot(line[2] - line[0], line[3] - line[1]) < 0.005) return null;
  const raw = r.count === null || r.count === undefined ? null : whole(r.count, SKETCH_LIMITS.spacesPerRow);
  const count = raw && raw > 0 ? raw : null;
  const side = r.spaces_side;
  return {
    label: text(r.label, 60) || 'Row',
    count,
    countWritten: r.count_written === true && count !== null,
    line,
    spacesSide: side === 'up' || side === 'down' || side === 'left' || side === 'right' ? side : 'down',
    accessible: whole(r.accessible, SKETCH_LIMITS.spacesPerRow),
    compact: whole(r.compact, SKETCH_LIMITS.spacesPerRow),
    ev: whole(r.ev, SKETCH_LIMITS.spacesPerRow),
  };
}

function readFloor(v: unknown, index: number): SketchFloor {
  const f = obj(v);
  const max = SKETCH_LIMITS.itemsPerFloor;
  const features: SketchFloor['features'] = [];
  for (const item of list(f.features, max)) {
    const o = obj(item);
    const at = readPoint(o.at);
    const type = FEATURE_TYPES.find((t) => t === o.type);
    if (at && type) features.push({ type, label: text(o.label, 60), at });
  }
  return {
    name: text(f.name, 40) || `Floor ${index + 1}`,
    pageBox: readLine(f.page_box) ?? [0, 0, 1, 1],
    rows: list(f.rows, SKETCH_LIMITS.rowsPerFloor)
      .map(readRow)
      .filter((r): r is SketchRow => !!r),
    lanes: list(f.lanes, max)
      .map((l) => readLine(obj(l).line))
      .filter((l): l is Line => !!l),
    features,
    unsure: list(f.unsure, 20)
      .map((u) => text(u, 240))
      .filter(Boolean),
  };
}

/** Reads the Worker's answer into floors, keeping only what is well formed. */
export function parseSketchReading(raw: unknown): SketchFloor[] {
  return list(obj(raw).floors, SKETCH_LIMITS.floors)
    .map(readFloor)
    .filter((f) => f.rows.length > 0 || f.features.length > 0);
}
