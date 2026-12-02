import { describe, expect, it } from 'vitest';
import { placeMenu } from './menuPlacement';

const view = { width: 1000, height: 800 };
const button = (left: number, top: number, w = 100, h = 30) => ({ left, top, right: left + w, bottom: top + h });

describe('placeMenu', () => {
  it('opens below the button, lined up with its left edge', () => {
    expect(placeMenu(button(100, 50), { width: 200, height: 150 }, view)).toEqual({
      left: 100,
      top: 84,
      above: false,
      maxHeight: 800 - 80 - 12,
    });
  });

  it('lines up with the right edge when asked', () => {
    expect(placeMenu(button(800, 50), { width: 200, height: 150 }, view, 'end').left).toBe(700);
  });

  it('opens above a button near the bottom of the window', () => {
    const p = placeMenu(button(100, 740), { width: 200, height: 150 }, view);
    expect(p).toEqual({ left: 100, top: 740 - 4 - 150, above: true, maxHeight: 740 - 12 });
  });

  it('lines up with the other edge when the asked-for one runs off the window', () => {
    expect(placeMenu(button(900, 50, 80), { width: 200, height: 100 }, view).left).toBe(980 - 200);
    expect(placeMenu(button(82, 50, 80), { width: 230, height: 100 }, view, 'end').left).toBe(82);
  });

  it('stays inside the window when neither edge fits', () => {
    expect(placeMenu(button(950, 50, 40), { width: 990, height: 100 }, view).left).toBe(8);
    expect(placeMenu(button(0, 50, 40), { width: 200, height: 100 }, view, 'end').left).toBe(8);
  });

  it('never covers the button: a menu too tall for either side scrolls on the roomier side', () => {
    const p = placeMenu(button(100, 300), { width: 200, height: 600 }, view);
    expect(p.above).toBe(false);
    expect(p.top).toBe(334);
    expect(p.maxHeight).toBe(800 - 330 - 12);
  });
});
