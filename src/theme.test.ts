import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NIGHT_GROUND, PALETTES, printPalette, sameColorsAsScreen } from './theme';

describe('printed map colours', () => {
  it('prints light on a white page whatever the screen theme', () => {
    for (const theme of ['classic', 'signage', 'night'] as const) {
      const p = printPalette('light', theme);
      expect(p.ground).toBe('#ffffff');
      expect(p.spaceFill).toBe('#ffffff');
    }
    // The night theme's light labels would vanish on white paper: it borrows the default light colours.
    expect(printPalette('light', 'night').label).toBe(PALETTES.signage.label);
  });

  it('prints dark in the night colours', () => {
    expect(printPalette('dark', 'signage')).toEqual({ ...PALETTES.night, ground: NIGHT_GROUND });
  });

  it('copies the screen only when the map colours match it', () => {
    expect(sameColorsAsScreen(printPalette('light', 'signage'), 'signage')).toBe(true);
    expect(sameColorsAsScreen(printPalette('light', 'night'), 'night')).toBe(false);
    expect(sameColorsAsScreen(printPalette('dark', 'night'), 'night')).toBe(true);
    expect(sameColorsAsScreen(printPalette('dark', 'signage'), 'signage')).toBe(false);
  });

  it('keeps the night ground in step with the night theme in styles.css', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    const night = css.slice(css.indexOf(":root[data-theme='night'] {"));
    expect(night.slice(0, night.indexOf('}'))).toContain(`--canvas: ${NIGHT_GROUND};`);
  });
});
