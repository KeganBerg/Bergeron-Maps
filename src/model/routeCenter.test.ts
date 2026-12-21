import { describe, expect, it } from 'vitest';
import { SCENES } from '../../scripts/industry-shots/scenes';
import { objectBox } from './geometry';
import { findRoute } from './route';
import type { MapObject } from './types';

/**
 * A directions line reads like a GPS line: where it passes between two
 * things, it runs down the exact middle of the gap, not wherever the search's
 * squares happened to fall.
 */

const named = (objects: MapObject[], name: string) => objects.find((o) => 'name' in o && o.name === name)!;

/** The office sample, with the training room moved `dx` px, and the route from the elevator to the conference room. */
function officeRoute(dx: number) {
  const doc = SCENES.office();
  const f = doc.floors[0];
  named(f.objects, 'Training room').x += dx;
  const [a, b] = [named(f.objects, 'Elevator'), named(f.objects, 'Conference room')];
  const r = findRoute(
    doc,
    { floorId: f.id, objectId: a.id, x: a.x, y: a.y },
    { floorId: f.id, objectId: b.id, x: b.x, y: b.y },
  );
  if (!r.ok) throw new Error('no route');
  const box = (n: string) => objectBox(named(f.objects, n));
  return { p: r.route.legs.flatMap((l) => l.points), box };
}

/** Straight stretches of at least `min` px: [x1, y1, x2, y2]. */
function stretches(p: number[], min: number) {
  const out: number[][] = [];
  for (let i = 0; i + 3 < p.length; i += 2)
    if (Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) >= min) out.push(p.slice(i, i + 4));
  return out;
}

describe('directions lines are centered between the things they pass', () => {
  // 0 to 5 px: the gap's middle falls at every spot within one of the search's squares.
  it.each([0, 1, 2, 3, 4, 5])('between an open office and a room, training room moved %i px', (dx) => {
    const { p, box } = officeRoute(dx);
    const sales = box('Sales'),
      training = box('Training room'),
      reception = box('Reception');
    // Up between the open office (Sales) and the training room.
    const up = stretches(p, 100).find(([x1, , x2]) => Math.abs(x1 - x2) < 0.01)!;
    expect(up).toBeDefined();
    expect(up[0]).toBeCloseTo((sales.x + sales.width + training.x) / 2, 1);
    // Along between the training room and the reception desk below it.
    const along = stretches(p, 100).find(([, y1, , y2]) => Math.abs(y1 - y2) < 0.01)!;
    expect(along).toBeDefined();
    expect(along[1]).toBeCloseTo((training.y + training.height + reception.y) / 2, 1);
  });
});
