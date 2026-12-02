import { describe, expect, it } from 'vitest';
import { createSketchMap, floorScale, sketchRowPrefix, sketchTotal, type SketchPage } from './sketchLayout';
import { parseSketchReading } from './sketchReading';
import type { AssetObject, SpaceObject } from './types';

const spaces = (objs: { kind: string }[]) => objs.filter((o): o is SpaceObject => o.kind === 'space');
const assets = (objs: { kind: string }[]) => objs.filter((o): o is AssetObject => o.kind === 'asset');

/** A made-up deck sketch: a 20-space wall row at the top with stalls above its edge, a lane, and a 10-space row below. */
const READING = {
  floors: [
    {
      name: 'F2',
      page_box: [0.1, 0.1, 0.9, 0.6],
      rows: [
        {
          label: 'north wall row',
          count: 20,
          count_written: true,
          line: [0.1, 0.2, 0.9, 0.2],
          spaces_side: 'up',
          accessible: 2,
          compact: 1,
          ev: 3,
        },
        {
          label: 'south row',
          count: 10,
          count_written: true,
          line: [0.1, 0.4, 0.5, 0.4],
          spaces_side: 'down',
          accessible: 0,
          compact: 0,
          ev: 0,
        },
      ],
      lanes: [{ line: [0.1, 0.3, 0.9, 0.3] }],
      features: [
        { type: 'ramp_up', label: 'Up ramp', at: [0.8, 0.5] },
        { type: 'stairs', label: '', at: [0.05, 0.15] },
        { type: 'other', label: 'Train tracks', at: [0.5, 0.05] },
        { type: 'spaceship', label: 'ignored', at: [0.5, 0.5] },
      ],
      unsure: ['The east row count is hard to read'],
    },
  ],
};
const page = (extra: Partial<SketchPage> = {}): SketchPage => ({
  width: 1000,
  height: 800,
  floors: parseSketchReading(READING),
  ...extra,
});

describe('reading a sketch answer', () => {
  it('keeps what is well formed and drops the rest', () => {
    const floors = parseSketchReading({
      floors: [
        {
          name: '  F1 ',
          rows: [
            { count: 12, line: [0, 0, 0.5, 0], spaces_side: 'down' },
            { count: 'many', line: [0, 0.5, 0.5, 0.5] },
            { count: 5, line: [0.2, 0.2, 0.2, 0.2] }, // no length
            { count: 5, line: 'nope' },
            { count: 9999, line: [0, 0.9, 2, 0.9], accessible: -3 },
          ],
          features: [
            { type: 'elevator', at: [0.5, 0.5] },
            { type: 'elevator', at: ['x'] },
          ],
        },
        { name: 'empty', rows: [], features: [] },
      ],
    });
    expect(floors).toHaveLength(1);
    const f = floors[0];
    expect(f.name).toBe('F1');
    expect(f.pageBox).toEqual([0, 0, 1, 1]);
    expect(f.rows.map((r) => r.count)).toEqual([12, null, 200]);
    expect(f.rows[2].line).toEqual([0, 0.9, 1, 0.9]);
    expect(f.rows[2].accessible).toBe(0);
    expect(f.rows[1].countWritten).toBe(false);
    expect(f.features).toHaveLength(1);
  });

  it('answers nothing for an answer that is not a reading', () => {
    expect(parseSketchReading(null)).toEqual([]);
    expect(parseSketchReading('text')).toEqual([]);
    expect(parseSketchReading({ floors: 'x' })).toEqual([]);
  });
});

describe('building a map from a sketch', () => {
  it('takes the scale from the written counts, not the drawing', () => {
    // The 20-space row is drawn 800 px long and the 10-space row 400 px: both say 45 map px a space / 40 photo px.
    expect(floorScale(page().floors[0], page())).toBeCloseTo((20 * 45) / 800);
    const f = createSketchMap('Deck', [page()]).floors[0];
    expect(spaces(f.objects)).toHaveLength(30);
    expect(Object.keys(f.rows)).toHaveLength(2);
  });

  it('puts stalls on the side the sketch shows', () => {
    const f = createSketchMap('Deck', [page()]).floors[0];
    const scale = floorScale(page().floors[0], page());
    const edge = (y: number) => (y * 800 - 0.1 * 800) * scale;
    const north = spaces(f.objects).filter((s) => s.label.startsWith('A'));
    const south = spaces(f.objects).filter((s) => s.label.startsWith('B'));
    expect(north.every((s) => s.y < edge(0.2))).toBe(true);
    expect(south.every((s) => s.y > edge(0.4))).toBe(true);
  });

  it('marks accessible spaces first and EV and compact spaces last', () => {
    const north = spaces(createSketchMap('Deck', [page()]).floors[0].objects)
      .filter((s) => s.label.startsWith('A'))
      .sort((a, b) => a.rowIndex! - b.rowIndex!);
    expect(north.slice(0, 2).every((s) => s.accessible && s.variant === 'accessible')).toBe(true);
    expect(north.slice(-3).every((s) => s.variant === 'ev')).toBe(true);
    expect(north[16].variant).toBe('compact');
    expect(north[5].variant).toBeUndefined();
  });

  it('adds lanes, ramps, stairs and labels from the library, and skips unknown things', () => {
    const f = createSketchMap('Deck', [page()]).floors[0];
    const keys = assets(f.objects).map((a) => a.assetKey);
    expect(keys).toEqual(expect.arrayContaining(['road', 'ramp-up', 'stairs']));
    expect(keys).toHaveLength(3);
    expect(f.objects.some((o) => o.kind === 'text' && o.text === 'Train tracks')).toBe(true);
  });

  it('lays the photo under the floor at the same scale', () => {
    const f = createSketchMap('Deck', [page({ photo: 'data:image/jpeg;base64,AAAA', fileName: 'sketch.jpg' })])
      .floors[0];
    const scale = floorScale(page().floors[0], page());
    expect(f.background).toMatchObject({
      src: 'data:image/jpeg;base64,AAAA',
      width: 1000 * scale,
      height: 800 * scale,
    });
    expect(f.background!.x).toBeCloseTo(-100 * scale);
    expect(f.background!.layerId).toBe(f.layers.find((l) => l.role === 'background')!.id);
  });

  it('makes one floor per floor read, numbers rows by floor and joins the ramps', () => {
    const two = createSketchMap('Garage', [page(), page()]);
    expect(two.floors.map((f) => f.name)).toEqual(['F2', 'F2']);
    expect(spaces(two.floors[1].objects).some((s) => s.label === '2A1')).toBe(true);
    const ramp = assets(two.floors[0].objects).find((a) => a.assetKey === 'ramp-up')!;
    expect(ramp.connectsTo).toEqual([two.floors[1].id]);
    expect(sketchTotal([page(), page()])).toBe(60);
  });

  it('fits as many spaces as the drawn length holds when no count was read', () => {
    const p = page();
    p.floors[0].rows[1] = { ...p.floors[0].rows[1], count: null };
    // Scale now comes from the 20-space row alone; the 400 px row holds 10 at that scale.
    expect(sketchTotal([p])).toBe(30);
  });

  it('letters rows past Z', () => {
    expect(sketchRowPrefix(0, 0, 1)).toBe('A');
    expect(sketchRowPrefix(0, 25, 1)).toBe('Z');
    expect(sketchRowPrefix(0, 26, 1)).toBe('AA');
    expect(sketchRowPrefix(2, 1, 3)).toBe('3B');
  });
});
