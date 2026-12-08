/**
 * Test support for walking directions: does a drawn route line go through a
 * wall? Checked against the walls as they are drawn (room borders, outer
 * walls, wall pieces), not against the route grid, so a mistake in the grid
 * can't hide itself. Doorways the drawing leaves open and door symbols are
 * ways through.
 */
import { ASSET_BY_KEY } from '../../assets/library';
import { toLocal } from '../shape';
import type { Floor, MapObject } from '../types';

export interface WallHit {
  /** The object whose wall the line goes through. */
  wall: MapObject;
  x: number;
  y: number;
}

const inBox = (o: MapObject, x: number, y: number, grow: number) => {
  const [lx, ly] = toLocal(o, x, y);
  return lx >= -grow && ly >= -grow && lx <= o.width + grow && ly <= o.height + grow;
};

const floorPlan = (floor: Floor) =>
  !!floor.interiorOf || floor.objects.some((o) => o.kind === 'asset' && o.assetKey === 'outer-walls');

/**
 * Room borders, outer walls, wall pieces and (on a site map) buildings, with
 * how each is a wall: a border `band` px thick, or solid all through (null).
 * `ends`: the ids of the route's own start and end, which it may go into.
 */
function walls(floor: Floor, ends: string[]) {
  const out: { o: MapObject; band: number | null }[] = [];
  const plan = floorPlan(floor);
  for (const o of floor.objects) {
    if (o.kind !== 'asset' || o.hidden) continue;
    const def = ASSET_BY_KEY[o.assetKey];
    if (!def) continue;
    const sw = o.strokeWidth ?? def.strokeWidth;
    if (def.walk === 'block' && def.layer === 'structure') out.push({ o, band: null });
    else if (!plan && !def.doorway && (def.enterable || o.assetKey === 'custom-building')) {
      // A building the route starts or ends in (or in a department drawn inside it) can be gone into.
      const into = floor.objects.some((e) => ends.includes(e.id) && (e === o || inBox(o, e.x, e.y, 0)));
      if (!into) out.push({ o, band: null });
    } else if (def.doorway && sw > 0) out.push({ o, band: sw });
  }
  return out;
}

const doors = (floor: Floor) =>
  floor.objects.filter((o) => o.kind === 'asset' && !o.hidden && ASSET_BY_KEY[o.assetKey]?.walk === 'opener');

/** In a room's drawn doorway, or the wall of the next room drawn against it (the door leads into that room). */
function inDoorway(ws: { o: MapObject; band: number | null }[], x: number, y: number, slack: number) {
  return ws.some(({ o, band }) => {
    if (band === null) return false;
    const def = o.kind === 'asset' ? ASSET_BY_KEY[o.assetKey] : undefined;
    const gap = def?.doorway?.(o.width, o.height, o.strokeWidth ?? def.strokeWidth);
    if (!gap) return false;
    const [lx, ly] = toLocal(o, x, y);
    return lx >= gap.x && lx <= gap.x + gap.width && ly > o.height - band - slack && ly < o.height + 2 * band + slack;
  });
}

/**
 * The first point where the line [x0, y0, x1, y1, …] is inside a wall (or,
 * on a site map, a building other than `ends`), or null. `slack` map px of wall thickness are forgiven (lines are drawn a few
 * px wide and corners are rounded).
 */
export function wallHit(floor: Floor, points: number[], ends: string[] = [], slack = 0.5): WallHit | null {
  const ws = walls(floor, ends);
  const ds = doors(floor);
  for (let i = 2; i < points.length; i += 2) {
    const [ax, ay, bx, by] = [points[i - 2], points[i - 1], points[i], points[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
    for (let s = 0; s <= n; s++) {
      const x = ax + ((bx - ax) * s) / n,
        y = ay + ((by - ay) * s) / n;
      if (ds.some((d) => inBox(d, x, y, 4))) continue;
      if (inDoorway(ws, x, y, slack)) continue;
      for (const { o, band } of ws) {
        const [lx, ly] = toLocal(o, x, y);
        if (band === null) {
          if (lx > slack && ly > slack && lx < o.width - slack && ly < o.height - slack) return { wall: o, x, y };
          continue;
        }
        if (lx < -slack || ly < -slack || lx > o.width + slack || ly > o.height + slack) continue;
        const d = Math.min(lx, ly, o.width - lx, o.height - ly);
        if (d >= band - slack) continue;
        // The drawn doorway in the bottom wall.
        const def = o.kind === 'asset' ? ASSET_BY_KEY[o.assetKey] : undefined;
        const gap = def?.doorway?.(o.width, o.height, o.strokeWidth ?? def.strokeWidth);
        if (gap && ly > o.height - band - slack && lx >= gap.x && lx <= gap.x + gap.width) continue;
        return { wall: o, x, y };
      }
    }
  }
  return null;
}
