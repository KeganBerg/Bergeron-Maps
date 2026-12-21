import { describe, expect, it } from 'vitest';
import { PALETTES, printPalette, sameColorsAsScreen } from './theme';

describe('printed map colours', () => {
  it('prints light on a white page whatever the screen theme', () => {
    for (const theme of ['classic', 'signage', 'night'] as const) {
      const p = printPalette(theme);
      expect(p.ground).toBe('#ffffff');
      expect(p.spaceFill).toBe('#ffffff');
    }
    // The night theme's light labels would vanish on white paper: it borrows the default light colours.
    expect(printPalette('night').label).toBe(PALETTES.signage.label);
  });

  it('copies the screen only when the map colours match it', () => {
    expect(sameColorsAsScreen(printPalette('signage'), 'signage')).toBe(true);
    expect(sameColorsAsScreen(printPalette('night'), 'night')).toBe(false);
  });
});
