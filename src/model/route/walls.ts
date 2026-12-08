import type { AssetDef } from '../../assets/defs';
import { toLocal, toWorld } from '../shape';
import type { MapObject } from '../types';
import { type Grid, cellAt, cellX, cellY, eachCell } from './cells';

/**
 * Walking directions: the walls of rooms on the cost grid. A room is walked
 * into through the doorway its drawing leaves (AssetDef.doorway) or a door
 * placed on it; the rest of its border is wall (Grid.wall).
 */

/**
 * A room's walls, as thick as its border is drawn, marked in g.wall. A room
 * drawn with no border has no walls. Its doorway is opened by openDoorway.
 */
export function paintRoomWalls(g: Grid, o: MapObject, def: AssetDef | undefined) {
  const band = wallBand(g, o, def);
  if (!band) return;
  const grow = g.cell * 0.5;
  eachCell(g, o, undefined, grow, (i, lx, ly) => {
    if (Math.min(lx, ly, o.width - lx, o.height - ly) > band) return;
    g.cost[i] = 0;
    g.spaceOnly[i] = 0;
    g.wall[i] = 1;
  });
}

/**
 * A room's doorway (the gap its drawing leaves for the door), opened once
 * every room's walls are down: a door in a wall two rooms share leads into
 * the next room, as it does on the drawing.
 */
export function openDoorway(g: Grid, o: MapObject, def: AssetDef | undefined, doorCost: number) {
  const band = wallBand(g, o, def);
  if (!band) return;
  const sw = o.strokeWidth ?? def?.strokeWidth ?? 2;
  const grow = g.cell * 0.5;
  const t = band - grow;
  const gap = def?.doorway?.(o.width, o.height, sw);
  if (!gap) return;
  // Across the bottom wall (and through a wall drawn against it), the width of the gap.
  // At least the square in its middle, however small the squares are next to the gap.
  const step = g.cell * 0.5;
  const xs: number[] = [gap.x + gap.width / 2];
  for (let x = gap.x + step * 0.5; x < gap.x + gap.width; x += step) xs.push(x);
  for (const lx of xs)
    for (let ly = o.height - t - grow * 2; ly <= o.height + band + grow; ly += step) {
      const [x, y] = toWorld(o, lx, ly);
      const i = cellAt(g, x, y);
      if (i < 0 || !g.wall[i]) continue;
      // Only squares wholly in the gap, so the wall either side stays whole (but always the middle one).
      const [cx, cy] = toLocal(o, cellX(g, i), cellY(g, i));
      if (Math.abs(cx - (gap.x + gap.width / 2)) > Math.max(gap.width / 2 - step, step) || cy < o.height - t - grow * 2)
        continue;
      g.cost[i] = doorCost;
      g.wall[i] = 0;
    }
}

/** The thickness of a room's walls on the grid (0: no walls drawn). */
function wallBand(g: Grid, o: MapObject, def: AssetDef | undefined): number {
  const sw = o.strokeWidth ?? def?.strokeWidth ?? 2;
  return sw > 0 ? Math.max(2, sw) + g.cell * 0.5 : 0;
}

/** Is there a square in the room's walls that isn't wall (its doorway, or a door on it)? */
export function hasWayIn(g: Grid, o: MapObject, def: AssetDef | undefined): boolean {
  const band = wallBand(g, o, def);
  if (!band) return true;
  let open = false;
  eachCell(g, o, undefined, 0, (i, lx, ly) => {
    if (!open && Math.min(lx, ly, o.width - lx, o.height - ly) <= band && !g.wall[i] && g.cost[i] > 0) open = true;
  });
  return open;
}
