import { describe, expect, it, vi } from 'vitest';

// The merge plan is plain geometry; the canvas components around it are not needed here.
vi.mock('react-konva', () => ({
  Group: () => null,
  Image: () => null,
  Line: () => null,
  Rect: () => null,
  Shape: () => null,
  Text: () => null,
}));
import { mergePlan } from '../render/MapObjects';
import { insideRings } from './shape';
import { boulevard } from '../../scripts/asset-audit/scenes';

/** The boulevard join test map, merged the way the structure layer draws it. */
function plan() {
  const f = boulevard().floors[0];
  const structure = f.layers.find((l) => l.role === 'structure')!.id;
  const objs = f.objects.filter((o) => o.layerId === structure);
  const p = mergePlan(
    objs,
    f.objects.filter((o) => o.kind === 'space'),
  );
  const clusters = [...p.leads.values()];
  const grass = clusters.filter((c) => c.key === 'grass').flatMap((c) => c.rings);
  return { clusters, grass, p };
}

describe('ground pieces placed by eye', () => {
  it('fill the few pixels between a median and the roads around it', () => {
    const { grass } = plan();
    // 4 px gaps above and below the planted median, and the 5 px gap before the crosswalk.
    expect(insideRings(grass, 700, 502)).toBe(true);
    expect(insideRings(grass, 700, 618)).toBe(true);
    expect(insideRings(grass, 1497, 560)).toBe(true);
    // The road itself stays road.
    expect(insideRings(grass, 700, 497)).toBe(false);
    expect(insideRings(grass, 1503, 560)).toBe(false);
  });

  it('join a lot surface to the road it sits beside, with no edge line across it', () => {
    const { clusters } = plan();
    const lot = clusters.find((c) => c.key === 'asphalt')!;
    expect(insideRings(lot.rings, -62, 600)).toBe(true);
    const road = clusters.find((c) => c.key === 'road')!;
    // The cross road's left edge line runs down to the lot surface and stops there.
    const left = road.lines!.flatMap((l) => {
      const pts: number[][] = [];
      for (let i = 0; i < l.length; i += 2) if (Math.abs(l[i] + 56.5) < 1) pts.push([l[i], l[i + 1]]);
      return pts;
    });
    expect(left.length).toBeGreaterThan(0);
    expect(Math.max(...left.map(([, y]) => y))).toBeLessThan(300);
  });

  it('give a slanted road laid across the end of another road no stop bar of its own', () => {
    const road = plan().clusters.find((c) => c.key === 'road')!;
    // The slanted road runs on through where the cross road ends (above y = -100): only joining roads stop.
    expect(road.stops!.filter((l) => l[1] < -50 || l[3] < -50)).toEqual([]);
  });
});
