import type { AssetDef } from '../../assets/defs';
import { objectBox } from '../geometry';
import { insideRings, localOutline, toLocal } from '../shape';
import type { AssetObject, MapObject } from '../types';

/**
 * Walking directions: the grid of squares a floor is cut into, and finding
 * the squares under a point or an object. The costs on it: route/grid.ts.
 */

export interface Grid {
  x0: number;
  y0: number;
  cell: number;
  cols: number;
  rows: number;
  /** Cost per cell (see COST); 0 = blocked. */
  cost: Uint8Array;
  /** 1 where only a parking space, a vehicle or furniture blocks the way (squeezed past when nothing else works). */
  spaceOnly: Uint8Array;
  /**
   * 1 on walls: wall pieces, outer walls and the walls of rooms (not their
   * doorways or doors). Never walked through, even to reach something drawn
   * over them; only when a room has no way in at all does a route cross its
   * walls, at COST.edge.
   */
  wall: Uint8Array;
  /** Rooms (by object) whose walls have no doorway or door in them at all. */
  closed: WeakSet<MapObject>;
  /** Map px from each square to the nearest wall, parked car or other blocked square. */
  room: Float32Array;
  /** The outlines of what routes keep clear of, as flat [x1, y1, x2, y2] edges: lines are centered between them (route/center.ts). */
  edges: Float64Array;
  /** Cost per cell before the keep-off-walls extra: what the ground is. */
  base: Uint8Array;
  /**
   * The way the lot is laid out, in degrees (0..90): the rows' and roads' own
   * angle. Routes over open ground run square to it. Null inside buildings and
   * where nothing sets it.
   */
  axis: number | null;
}

/** Calls `f` with each cell whose center is inside the object (grown by `grow` px). */
export function eachCell(
  g: Grid,
  o: MapObject,
  def: AssetDef | undefined,
  growBy: number | [number, number],
  f: (i: number, lx: number, ly: number) => void,
) {
  const [gx, gy] = typeof growBy === 'number' ? [growBy, growBy] : growBy;
  const grow = Math.max(gx, gy);
  const b = objectBox(o);
  const c0 = Math.max(0, Math.floor((b.x - grow - g.x0) / g.cell));
  const c1 = Math.min(g.cols - 1, Math.floor((b.x + b.width + grow - g.x0) / g.cell));
  const r0 = Math.max(0, Math.floor((b.y - grow - g.y0) / g.cell));
  const r1 = Math.min(g.rows - 1, Math.floor((b.y + b.height + grow - g.y0) / g.cell));
  const outline = def?.outline && def.outline !== 'rect' ? def.outline : undefined;
  const rings =
    outline || (o.cuts?.length ?? 0) > 0
      ? localOutline({
          width: o.width,
          height: o.height,
          outline,
          band: (o as AssetObject).band ?? def?.band,
          cuts: o.cuts,
          curve: outline === 'arc' ? (o as AssetObject).curve : undefined,
        })
      : null;
  let any = false;
  for (let r = r0; r <= r1; r++) {
    const wy = g.y0 + (r + 0.5) * g.cell;
    for (let c = c0; c <= c1; c++) {
      const wx = g.x0 + (c + 0.5) * g.cell;
      const [lx, ly] = toLocal(o, wx, wy);
      if (lx < -gx || ly < -gy || lx > o.width + gx || ly > o.height + gy) continue;
      if (rings && !insideRings(rings, lx, ly)) continue;
      any = true;
      f(r * g.cols + c, lx, ly);
    }
  }
  // Something smaller than a square still counts: the square under its center.
  if (!any) {
    const i = cellAt(g, o.x, o.y);
    if (i >= 0) f(i, o.width / 2, o.height / 2);
  }
}

export function cellAt(g: Grid, x: number, y: number): number {
  const c = Math.floor((x - g.x0) / g.cell);
  const r = Math.floor((y - g.y0) / g.cell);
  if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return -1;
  return r * g.cols + c;
}

/** The square under a point, or the nearest one on the grid's edge. */
export function clampedCell(g: Grid, x: number, y: number): number {
  const c = Math.min(g.cols - 1, Math.max(0, Math.floor((x - g.x0) / g.cell)));
  const r = Math.min(g.rows - 1, Math.max(0, Math.floor((y - g.y0) / g.cell)));
  return r * g.cols + c;
}

export const cellX = (g: Grid, i: number) => g.x0 + ((i % g.cols) + 0.5) * g.cell;
export const cellY = (g: Grid, i: number) => g.y0 + (Math.floor(i / g.cols) + 0.5) * g.cell;
