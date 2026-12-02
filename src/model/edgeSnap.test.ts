import { describe, expect, it } from 'vitest';
import { snapEdges, type Placement } from './edgeSnap';

const RAD = Math.PI / 180;
/** Signed distance of point (x, y) from the line through a road's lower edge. */
function belowEdge(road: Placement, x: number, y: number) {
  const a = road.rotation * RAD;
  const n = [-Math.sin(a), Math.cos(a)];
  return (x - road.x) * n[0] + (y - road.y) * n[1] - road.height / 2;
}

describe('snapEdges', () => {
  // A road turned 5 degrees, and a median dragged to sit under it.
  const road: Placement = { x: 0, y: 0, width: 600, height: 120, rotation: 5 };
  const a = 5 * RAD;
  const under = (gapPx: number, rotation = 5): Placement => ({
    x: -Math.sin(a) * (60 + 20 + gapPx),
    y: Math.cos(a) * (60 + 20 + gapPx),
    width: 300,
    height: 40,
    rotation,
  });

  it('moves a turned piece flush against a turned neighbour', () => {
    const m = under(4);
    const s = snapEdges([m], [road], 0, 0, 6)!;
    expect(s).not.toBeNull();
    expect(s.turn).toBe(0);
    // The median's top edge (its centre minus half its height) now lies on the road's lower edge.
    expect(belowEdge(road, m.x + s.dx, m.y + s.dy) - 20).toBeCloseTo(0, 5);
  });

  it('turns a single piece a few degrees off so it sits parallel', () => {
    const s = snapEdges([under(2, 2)], [road], 0, 0, 6)!;
    expect(s.turn).toBeCloseTo(3, 5);
  });

  it('leaves pieces far off, or turned well away, to box snapping', () => {
    expect(snapEdges([under(30)], [road], 0, 0, 6)).toBeNull();
    expect(snapEdges([under(2, 20)], [road], 0, 0, 6)).toBeNull();
  });

  it('never turns a group, only moves it', () => {
    const m = under(2, 3);
    expect(snapEdges([m, { ...m, x: m.x + 400 }], [road], 0, 0, 6)).toBeNull();
  });

  it('slides along the first edge to meet a second edge across it', () => {
    // A crosswalk across the road and median; the median should end exactly at its left side.
    const along0 = 150 + 15 + 3; // 3 px past the median's right end
    const cross: Placement = {
      x: along0 * Math.cos(a) - 83 * Math.sin(a),
      y: along0 * Math.sin(a) + 83 * Math.cos(a),
      width: 30,
      height: 300,
      rotation: 5,
    };
    const m = under(3);
    const s = snapEdges([m], [road, cross], 0, 0, 6)!;
    const cx = m.x + s.dx + Math.cos(a) * 150,
      cy = m.y + s.dy + Math.sin(a) * 150; // middle of the median's right end
    const along = (cx - cross.x) * Math.cos(a) + (cy - cross.y) * Math.sin(a);
    // Before the slide the right end was 3 px short of the crosswalk's left side.
    expect(Math.abs(along + 15)).toBeLessThan(1e-6);
    expect(belowEdge(road, m.x + s.dx, m.y + s.dy) - 20).toBeCloseTo(0, 5);
  });

  it('does nothing for level pieces (box snapping covers them)', () => {
    const level: Placement = { x: 0, y: 0, width: 600, height: 120, rotation: 0 };
    expect(snapEdges([{ x: 0, y: 82, width: 300, height: 40, rotation: 0 }], [level], 0, 0, 6)).toBeNull();
  });
});
