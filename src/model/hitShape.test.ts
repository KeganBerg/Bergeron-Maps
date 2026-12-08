import { describe, expect, it } from 'vitest';
import { hitOutline, onObject, spaceUnderGround } from './hitShape';
import { buildRowSpaces, DEFAULT_ROW } from './rows';
import type { AssetObject, SpaceObject } from './types';

const row = (angle?: number, rotation = 0) =>
  buildRowSpaces({ ...DEFAULT_ROW, id: 'r', prefix: 'B', count: 8, angle }, { x: 200, y: 200, rotation }, 'L');

/** The middle of the stall itself: for an angled space, the middle of its parallelogram. */
const middle = (s: SpaceObject) => ({ x: s.x, y: s.y });

/** Which spaces of the row a world point is on. */
const on = (spaces: SpaceObject[], x: number, y: number) => spaces.filter((s) => onObject(s, x, y)).map((s) => s.label);

describe('onObject', () => {
  it('a straight row: each point belongs to exactly one space', () => {
    const r = row();
    for (const s of r) expect(on(r, s.x, s.y)).toEqual([s.label]);
    // Just inside B4's right edge is B4 only.
    const b4 = r[3];
    expect(on(r, b4.x + b4.width / 2 - 1, b4.y)).toEqual(['B4']);
  });

  it('an angled row: the stall is its parallelogram, not its box, which reaches over the neighbours', () => {
    const r = row(45);
    const b4 = r[3];
    const b5 = r[4];
    // B4's box is far wider than one stall and holds most of B5 (and B3).
    expect(b4.width).toBeGreaterThan(2 * (b5.x - b4.x));
    for (const s of r) expect(on(r, middle(s).x, middle(s).y)).toEqual([s.label]);
    // Near the top of B4, toward its lean: inside B5's box, but on B4 only.
    const nearTop = { x: b4.x + 40, y: b4.y - b4.height / 2 + 15 };
    expect(on(r, nearTop.x, nearTop.y)).toEqual(['B4']);
  });

  it('a turned angled row follows the turn', () => {
    const r = row(60, 30);
    for (const s of r) expect(on(r, s.x, s.y)).toEqual([s.label]);
  });

  it('a shaped piece is its outline: the open corner of an L is off it', () => {
    const l: AssetObject = {
      id: 'l',
      kind: 'asset',
      assetKey: 'grass-divider-corner',
      layerId: 'L',
      x: 0,
      y: 0,
      width: 120,
      height: 120,
      rotation: 0,
    };
    expect(hitOutline(l)).not.toBeNull();
    const quarters = [
      [-50, -50],
      [50, -50],
      [-50, 50],
      [50, 50],
    ].map(([x, y]) => onObject(l, x, y));
    // Near the box's corners: three are on the L's arms, the open corner is empty.
    expect(quarters.filter(Boolean)).toHaveLength(3);
  });

  it('plain boxes and photos are their box', () => {
    const box: AssetObject = {
      id: 'c',
      kind: 'asset',
      assetKey: 'column',
      layerId: 'L',
      x: 0,
      y: 0,
      width: 20,
      height: 20,
      rotation: 45,
    };
    expect(hitOutline(box)).toBeNull();
    expect(onObject(box, 0, 13)).toBe(true); // the turned square's corner
    expect(onObject(box, 11, 11)).toBe(false);
  });
});

describe('spaceUnderGround', () => {
  const lane: AssetObject = {
    id: 'lane',
    kind: 'asset',
    assetKey: 'road',
    layerId: 'L',
    x: 360,
    y: 270,
    width: 720,
    height: 120,
    rotation: 0,
  };
  const wall: AssetObject = { ...lane, id: 'wall', assetKey: 'wall' };
  const sign: AssetObject = { ...lane, id: 'sign', assetKey: 'ev-charger', width: 20, height: 20 };
  // Row B along y = 200 (spaces 45 by 90, so they reach down to y = 245): the lane's box above reaches up to y = 210.
  const spaces = row();
  const all = [...spaces, lane, wall, sign];
  const any = () => true;

  it('a press on a road where a space is picks the space', () => {
    const b4 = spaces[3];
    expect(spaceUnderGround(lane, all, b4.x, 230, any)?.id).toBe(b4.id);
  });

  it('only roads and other ground give way: walls, signs and spaces keep the press', () => {
    const b4 = spaces[3];
    expect(spaceUnderGround(wall, all, b4.x, 230, any)).toBeUndefined();
    expect(spaceUnderGround(sign, all, b4.x, 230, any)).toBeUndefined();
    expect(spaceUnderGround(spaces[2], all, b4.x, 230, any)).toBeUndefined();
  });

  it('the road keeps a press away from the spaces, and hidden or locked spaces are skipped', () => {
    expect(spaceUnderGround(lane, all, 300, 300, any)).toBeUndefined();
    const b4 = spaces[3];
    expect(spaceUnderGround(lane, all, b4.x, 230, (o) => o.id !== b4.id)).toBeUndefined();
  });
});
