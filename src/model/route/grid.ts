import { ASSET_BY_KEY } from '../../assets/library';
import type { AssetDef } from '../../assets/defs';
import { objectBox } from '../geometry';
import { toLocal, toWorld } from '../shape';
import type { Floor, MapObject } from '../types';
import { type Grid, cellAt, eachCell } from './cells';
import { outlineEdges } from './center';
import { hasWayIn, openDoorway, paintRoomWalls } from './walls';

export { type Grid, cellAt, cellX, cellY, clampedCell, eachCell } from './cells';

/**
 * Walking directions, part 1: the cost grid. Each floor becomes a grid of
 * small squares, each with a walking cost from what is drawn there (see
 * COST and roleOf). Entry point and overview: src/model/route.ts.
 */

/** Cost per map pixel, x10. 0 = can't be walked through. */
export const COST = {
  walk: 10, // walkways, sidewalks, crosswalks, doors, entrances, stairs, elevators
  road: 12, // drive aisles and roads
  open: 14, // open ground with nothing drawn on it (inside a building: the floor of a room)
  lot: 13, // the paved aisles in front of and around parking spaces (drawn lanes or not)
  bare: 40, // open ground on a site with roads, walkways or parking drawn: keep to what's drawn
  area: 16, // service bays, loading areas, sports fields
  edge: 45, // a room's walls when there's no other way in at all (see Grid.wall)
  land: 50, // grass, flower beds, trees
  squeeze: 120, // between parked cars, used only when there is no other way at all
} as const;

/** Extra cost at the very edge of a drive lane (none on its center line), so routes run down the middle like a car would. */
const LANE_EDGE = 14;
/** Extra cost right next to a wall or a parked car, fading out over CLEAR_REACH px. */
const CLEAR_COST = 30;
const CLEAR_REACH = 45;
/**
 * A lot's undrawn aisles: the open ground up to LOT_REACH px from the ends and
 * sides of parking spaces. Routes keep LOT_MID px off the stalls (half of a
 * 24 ft aisle), paying up to LOT_EDGE more right next to them, so they run down
 * the middle of the aisle and face the stalls like a car would.
 */
const LOT_REACH = 120;
const LOT_MID = 60;
const LOT_EDGE = 16;
/** No aisle where there's less than this much room either side (map px): 8 ft across. */
const LOT_SLOT = 20;

type Role =
  | 'ignore'
  | 'zone'
  | 'walk'
  | 'road'
  | 'area'
  | 'land'
  | 'thing'
  | 'block'
  | 'space'
  | 'opener'
  | 'room'
  | 'shell';

/** What a route passes between: it is centered in the gap between their outlines (route/center.ts). */
const KEEP_OFF = new Set<Role>(['zone', 'thing', 'block', 'space', 'room', 'shell']);

function roleOf(o: MapObject, def: AssetDef | undefined, interior: boolean): Role {
  if (o.kind === 'space') return 'space';
  if (o.kind !== 'asset' || !def) return 'ignore';
  const k = o.assetKey;
  if (def.connector) return 'opener';
  if (k === 'outer-walls') return 'shell';
  if (def.walk) return def.walk;
  // Dashed zones (a delivery area, a service zone) mark ground, they don't pave it. An area that is a
  // place of its own (an open office, a loading area) is walked through, but passed down the middle
  // of the gap beside it like a room (see keepCentered); one marking parking (a VIP zone) is only a label.
  if (def.dashed && def.category !== 'Pedestrian areas')
    return def.category === 'Zones and boundaries' ? 'ignore' : 'zone';
  if (def.creates === 'space' || k === 'custom-row') return 'space';
  // A room or department drawn with its own door is walked into by that door, even on a site map;
  // a building there (drawn with no door) is solid, gone into by an entrance placed on it.
  if (def.enterable || k === 'custom-building') return interior || def.doorway ? 'room' : 'block';
  if (def.layer === 'labels' || def.layer === 'background') return 'ignore';
  switch (def.category) {
    case 'Roads and traffic':
      return 'road';
    case 'Pedestrian areas':
      return 'walk';
    case 'Zones and boundaries':
    case 'Text and labels':
    case 'Location markers':
    case 'Background and reference':
    case 'Drawing elements':
    case 'Custom and reusable':
    case 'Signs and safety':
      return def.layer === 'landmarks' ? 'thing' : 'ignore';
    case 'Vehicles':
      return 'thing';
    case 'Offices and interiors':
      return def.layer === 'structure' ? 'room' : 'thing';
    case 'Outdoor environment':
      return def.layer === 'landmarks' ? 'thing' : 'area';
    default:
      return def.layer === 'landmarks' ? 'thing' : 'area';
  }
}

// ---------------------------------------------------------------- grid

/** Biggest grid per floor. ~160k squares keeps a 2,000-space level under a tenth of a second. */
const MAX_CELLS = 160_000;
const MIN_CELL = 6;
const MARGIN = 80;

const grids = new WeakMap<Floor, Grid>();

export function floorGrid(floor: Floor): Grid {
  const hit = grids.get(floor);
  if (hit) return hit;
  const g = buildGrid(floor);
  grids.set(floor, g);
  return g;
}

interface Painted {
  o: MapObject;
  def?: AssetDef;
  role: Role;
}

/** A building's floor plan: opened from a building on a site map, or drawn inside outer walls. */
const floorPlan = (floor: Floor) =>
  !!floor.interiorOf || floor.objects.some((o) => o.kind === 'asset' && o.assetKey === 'outer-walls' && !o.hidden);

function visibleObjects(floor: Floor): Painted[] {
  const out: Painted[] = [];
  // Rooms inside a floor plan are walked into; on a site map they are buildings, reached at their edge.
  const interior = floorPlan(floor);
  for (const l of floor.layers) {
    if (!l.visible) continue;
    for (const o of floor.objects) {
      if (o.layerId !== l.id || o.hidden) continue;
      const def = o.kind === 'asset' ? ASSET_BY_KEY[o.assetKey] : undefined;
      out.push({ o, def, role: roleOf(o, def, interior) });
    }
  }
  return out;
}

/**
 * The buildings on a site map that `o` is drawn inside (a department drawn
 * on top of its building, say). A route to `o` may go into them to get
 * there, as there is no other way in.
 */
export function buildingsAround(floor: Floor, o: MapObject): MapObject[] {
  return visibleObjects(floor)
    .filter((p) => p.role === 'block' && p.o !== o && p.def?.enterable)
    .map((p) => p.o)
    .filter((b) => {
      const [lx, ly] = toLocal(b, o.x, o.y);
      return lx > 0 && ly > 0 && lx < b.width && ly < b.height;
    });
}

function buildGrid(floor: Floor): Grid {
  const visible = visibleObjects(floor);
  const items = visible.filter((p) => p.role !== 'ignore');
  let x1 = Infinity,
    y1 = Infinity,
    x2 = -Infinity,
    y2 = -Infinity;
  for (const { o } of visible) {
    const b = objectBox(o);
    x1 = Math.min(x1, b.x);
    y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.width);
    y2 = Math.max(y2, b.y + b.height);
  }
  if (!Number.isFinite(x1)) {
    x1 = 0;
    y1 = 0;
    x2 = 100;
    y2 = 100;
  }
  x1 -= MARGIN;
  y1 -= MARGIN;
  x2 += MARGIN;
  y2 += MARGIN;
  const cell = Math.max(MIN_CELL, Math.ceil(Math.sqrt(((x2 - x1) * (y2 - y1)) / MAX_CELLS)));
  const cols = Math.ceil((x2 - x1) / cell);
  const rows = Math.ceil((y2 - y1) / cell);
  const g: Grid = {
    x0: x1,
    y0: y1,
    cell,
    cols,
    rows,
    cost: new Uint8Array(cols * rows),
    spaceOnly: new Uint8Array(cols * rows),
    wall: new Uint8Array(cols * rows),
    closed: new WeakSet(),
    room: new Float32Array(cols * rows),
    base: new Uint8Array(0),
    edges: outlineEdges(items.filter((p) => KEEP_OFF.has(p.role))),
    axis: interiorFloor(floor) ? null : layoutAxis(items),
  };

  const shells = items.filter((p) => p.role === 'shell');
  // Inside a building's floor plan, the space outside its outer walls isn't walkable.
  // Where roads or walkways are drawn, bare ground (and any picture under it) is only a last resort.
  // Parking spaces count: the ground between their rows is the way (see paintLots).
  const drawnWays = items.some(
    (p) => p.role === 'road' || p.role === 'walk' || (p.role === 'space' && !interiorFloor(floor)),
  );
  const ground = shells.length ? 0 : drawnWays ? COST.bare : COST.open;
  g.cost.fill(ground);
  for (const { o } of shells) paint(g, o, undefined, 0, () => COST.open);
  for (const { o } of shells) {
    const t = Math.max(6, (o.strokeWidth ?? 6) + 2);
    paintFrame(g, o, t);
  }

  const set = (v: number) => () => v;
  const roadMask = new Uint8Array(cols * rows);
  for (const p of items) {
    const { o, def, role } = p;
    switch (role) {
      case 'walk':
        paint(g, o, def, 0, set(COST.walk));
        break;
      case 'road':
        paintRoad(g, o, def, roadMask);
        break;
      case 'area':
        paint(g, o, def, 0, set(COST.area));
        break;
      case 'land':
        paint(g, o, def, 0, (c) => (c === 0 ? 0 : COST.land));
        break;
      case 'thing':
        // Furniture, vehicles, kiosks: walked round like a parked car, and squeezed past only like one.
        paint(g, o, def, 0, set(0), g.spaceOnly);
        break;
      case 'room':
        // The floor now, the walls once every room's floor is down (so a later room can't paint over them).
        paint(g, o, def, 0, set(COST.open));
        break;
      case 'block':
        paint(g, o, def, g.cell * 0.5, set(0), undefined, true);
        // A wall piece is a wall even under a sign or marking someone walks to.
        if (def?.walk === 'block') eachCell(g, o, def, g.cell * 0.5, (i) => (g.wall[i] = 1));
        break;
      case 'space':
        paint(g, o, def, 0, set(0), g.spaceOnly);
        break;
      default:
        break;
    }
  }
  // Doors, entrances, gates and floor connections open up whatever they sit on.
  // On a drive lane or walkway they change nothing (a cheap patch there would pull every
  // route across the marker); in a wall, on grass or on bare ground they are the way through.
  const opened = (c: number) => (c === 0 || c >= COST.bare ? COST.walk : c);
  // They open a little past their own thickness (to get through the wall they sit in),
  // but not past their ends: the wall beside a door stays a wall.
  const openerGrow = (o: MapObject): [number, number] => {
    const tiny = (v: number) => (v < 3 * g.cell ? g.cell : 0);
    return o.width <= o.height ? [g.cell, tiny(o.height)] : [tiny(o.width), g.cell];
  };
  for (const p of items) if (p.role === 'room') paintRoomWalls(g, p.o, p.def);
  for (const p of items) if (p.role === 'room') openDoorway(g, p.o, p.def, COST.walk);
  // The aisles between and around the rows, where none are drawn.
  if (ground === COST.bare) distanceToBlocked(g);
  const lot = ground === COST.bare ? paintLots(g, COST.bare, items) : null;
  closeSlots(g);
  for (const p of items) {
    if (p.role !== 'opener') continue;
    paint(g, p.o, p.def, openerGrow(p.o), opened, undefined, true);
    eachCell(g, p.o, p.def, openerGrow(p.o), (i) => (g.wall[i] = 0));
  }
  for (const p of items) if (p.role === 'room' && !hasWayIn(g, p.o, p.def)) g.closed.add(p.o);
  // Keep off walls and parked cars, most of all right next to them, so routes run down the middle of an aisle.
  distanceToBlocked(g);
  g.base = g.cost.slice();
  const edge = zoneEdges(g, items);
  for (let i = 0; i < g.cost.length; i++) {
    if (g.cost[i] === 0) continue;
    const near = Math.max(0, 1 - Math.min(g.room[i], edge ? edge[i] : Infinity) / CLEAR_REACH);
    let extra = CLEAR_COST * near * near;
    if (lot?.[i] && g.cost[i] === COST.lot) extra += LOT_EDGE * Math.max(0, 1 - g.room[i] / LOT_MID);
    if (extra > 0) g.cost[i] = Math.min(250, g.cost[i] + Math.round(extra));
  }
  return g;
}

const interiorFloor = (f: Floor) => !!f.interiorOf;

/**
 * Map px from every square to the nearest edge of an open area drawn as a
 * place (an open office, a loading area), or null when there are none. The
 * keep-off cost counts these edges like walls, so a route passing between an
 * open office and a room runs down the middle of the gap, not wherever the
 * room's keep-off ends. The area itself stays walkable: crossing its edge
 * costs only the same small bump as passing close to a wall.
 */
function zoneEdges(g: Grid, items: Painted[]): Float32Array | null {
  const zones = items.filter((p) => p.role === 'zone');
  if (!zones.length) return null;
  const inside = new Uint8Array(g.cols * g.rows);
  const edge = new Uint8Array(g.cols * g.rows);
  for (const { o, def } of zones) {
    inside.fill(0);
    eachCell(g, o, def, 0, (i) => (inside[i] = 1));
    // The squares on both sides of the drawn edge, as a wall's are both sides of its line.
    eachCell(g, o, def, g.cell, (i) => {
      const c = i % g.cols;
      const out = (j: number) => !inside[j];
      if (!inside[i] || (c > 0 && out(i - 1)) || (c < g.cols - 1 && out(i + 1)) || out(i - g.cols) || out(i + g.cols))
        edge[i] = 1;
    });
  }
  const d = new Float32Array(g.cols * g.rows);
  chamfer(g, d, (i) => edge[i] === 1);
  return d;
}

/** The most common angle (mod 90°) of the floor's parking spaces and roads, weighted by size. */
function layoutAxis(items: Painted[]): number | null {
  const votes = new Map<number, number>();
  for (const { o, role } of items) {
    if (role !== 'space' && role !== 'road') continue;
    if (
      role === 'road' &&
      o.kind === 'asset' &&
      ASSET_BY_KEY[o.assetKey]?.outline &&
      ASSET_BY_KEY[o.assetKey]?.outline !== 'rect'
    )
      continue;
    const a = Math.round(((o.rotation % 90) + 90) % 90) % 90;
    votes.set(a, (votes.get(a) ?? 0) + Math.max(o.width, o.height));
  }
  let best: number | null = null,
    n = 0;
  for (const [a, v] of votes)
    if (v > n) {
      n = v;
      best = a;
    }
  return best;
}

/**
 * Bare ground next to parking spaces is the lot's pavement: the aisle in front
 * of each stall and the cross aisles past the ends of its row. A stall whose
 * front opens onto a drawn lane or walkway gets no pavement behind it (the
 * curb or strip behind a row isn't a way in); one with nothing drawn at
 * either end is paved at both. Drawn lanes stay as they are, and grass,
 * buildings and zones painted over the ground too. Returns the squares paved.
 */
function paintLots(g: Grid, bare: number, items: Painted[]): Uint8Array | null {
  const stalls = items.filter((p) => p.role === 'space');
  if (!stalls.length) return null;
  const out = new Uint8Array(g.cols * g.rows);
  const R = LOT_REACH;
  const drawn = (i: number) => i >= 0 && !out[i] && g.cost[i] > 0 && g.cost[i] < bare && g.cost[i] !== COST.land;
  for (const { o } of stalls) {
    // Along: the way a car drives into the stall (across it, for a parallel one).
    const par = o.kind === 'space' && o.variant === 'parallel';
    const A = par ? o.width : o.height,
      B = par ? o.height : o.width;
    const at = (a: number, b: number) => {
      const [x, y] = par ? toWorld(o, a, b) : toWorld(o, b, a);
      return cellAt(g, x, y);
    };
    // What each end opens onto: a drawn way, or nothing (a wall or another stall stops the look).
    const front = [false, false];
    for (const end of [0, 1]) {
      for (let d = g.cell * 0.5; d <= R; d += g.cell * 0.5) {
        const i = at(end ? A + d : -d, B / 2);
        if (i < 0) break;
        if (drawn(i)) {
          front[end] = true;
          break;
        }
        if (g.cost[i] === 0) break;
      }
    }
    const open = front[0] || front[1] ? front : [true, true];
    eachCell(g, o, undefined, R, (i, lx, ly) => {
      // A slot too narrow for a car (between a wall and a row, say) isn't an aisle.
      if (g.cost[i] !== bare || g.room[i] < LOT_SLOT) return;
      const a = par ? lx : ly;
      const beside = a >= 0 && a <= A;
      const ahead = (open[0] && a < 0) || (open[1] && a > A);
      if (beside || ahead) {
        g.cost[i] = COST.lot;
        out[i] = 1;
      }
    });
  }
  return out;
}

/** Squares this small or smaller leave a slot too narrow to walk when they're the only way between two things. */
const SLOT_CELL = 10;

/**
 * A slot one square wide between a parked car (or furniture) and something
 * else solid is a crack where two drawings nearly touch, not a way through:
 * it's closed, and squeezed through only like the car itself. Only on fine
 * grids, where one square is narrower than a person. Doors and gates are
 * painted after this, so they stay open.
 */
function closeSlots(g: Grid) {
  if (g.cell > SLOT_CELL) return;
  const { cols, rows, cost, spaceOnly } = g;
  const shut: number[] = [];
  const solid = (i: number) => cost[i] === 0;
  for (let r = 1; r < rows - 1; r++)
    for (let c = 1; c < cols - 1; c++) {
      const i = r * cols + c;
      if (cost[i] === 0) continue;
      const across = (a: number, b: number) => solid(a) && solid(b) && (spaceOnly[a] || spaceOnly[b]);
      if (across(i - 1, i + 1) || across(i - cols, i + cols)) shut.push(i);
    }
  for (const i of shut) {
    cost[i] = 0;
    spaceOnly[i] = 1;
  }
}

/** Map px from every square to the nearest blocked one. */
function distanceToBlocked(g: Grid) {
  chamfer(g, g.room, (i) => g.cost[i] === 0);
}

/** Map px from every square to the nearest one where `at` holds (a two-pass chamfer distance). */
function chamfer(g: Grid, room: Float32Array, at: (i: number) => boolean) {
  const { cols, rows, cell } = g;
  const BIG = 1e6,
    D1 = cell,
    D2 = cell * Math.SQRT2;
  for (let i = 0; i < room.length; i++) room[i] = at(i) ? 0 : BIG;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      let d = room[i];
      if (!d) continue;
      if (c > 0) d = Math.min(d, room[i - 1] + D1);
      if (r > 0) {
        d = Math.min(d, room[i - cols] + D1);
        if (c > 0) d = Math.min(d, room[i - cols - 1] + D2);
        if (c < cols - 1) d = Math.min(d, room[i - cols + 1] + D2);
      }
      room[i] = d;
    }
  for (let r = rows - 1; r >= 0; r--)
    for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      let d = room[i];
      if (!d) continue;
      if (c < cols - 1) d = Math.min(d, room[i + 1] + D1);
      if (r < rows - 1) {
        d = Math.min(d, room[i + cols] + D1);
        if (c < cols - 1) d = Math.min(d, room[i + cols + 1] + D2);
        if (c > 0) d = Math.min(d, room[i + cols - 1] + D2);
      }
      room[i] = d;
    }
}

/**
 * A drive lane: cheapest down its center line, a little dearer toward its
 * edges. Straight lanes (and square junctions, both ways) have a center line;
 * curved ones are painted flat. Where lanes overlap, the cheaper square wins.
 */
function paintRoad(g: Grid, o: MapObject, def: AssetDef | undefined, mask: Uint8Array) {
  const straight = !!def && def.merge === 'road' && (!def.outline || def.outline === 'rect') && !o.cuts?.length;
  const sq = Math.abs(o.width - o.height) < 0.2 * Math.max(o.width, o.height);
  eachCell(g, o, def, 0, (i, lx, ly) => {
    let v: number = COST.road;
    if (straight) {
      const across = Math.abs(ly - o.height / 2) / (o.height / 2);
      const along = Math.abs(lx - o.width / 2) / (o.width / 2);
      const t = sq ? Math.min(across, along) : o.width >= o.height ? across : along;
      v = COST.road + Math.round(LANE_EDGE * Math.min(1, t));
    }
    g.cost[i] = mask[i] && g.cost[i] !== 0 ? Math.min(g.cost[i], v) : v;
    mask[i] = 1;
    g.spaceOnly[i] = 0;
  });
}

/** `clearMark`: whatever was under it is gone (a wall over a space can't be squeezed past). */
function paint(
  g: Grid,
  o: MapObject,
  def: AssetDef | undefined,
  grow: number | [number, number],
  value: (cur: number) => number,
  mark?: Uint8Array,
  clearMark = false,
) {
  eachCell(g, o, def, grow, (i) => {
    if (mark) {
      // A parking space can be squeezed past; a wall under it can't.
      if (g.cost[i] !== 0 || mark[i]) {
        g.cost[i] = 0;
        mark[i] = 1;
      }
      return;
    }
    g.cost[i] = value(g.cost[i]);
    if (clearMark || g.cost[i] !== 0) g.spaceOnly[i] = 0;
  });
}

/** The border of a box `t` px thick, blocked (outer walls). */
function paintFrame(g: Grid, o: MapObject, t: number) {
  const grow = g.cell * 0.5;
  eachCell(g, o, undefined, grow, (i, lx, ly) => {
    const d = Math.min(lx, ly, o.width - lx, o.height - ly);
    if (d <= t + grow) {
      g.cost[i] = 0;
      g.spaceOnly[i] = 0;
      g.wall[i] = 1;
    }
  });
}
