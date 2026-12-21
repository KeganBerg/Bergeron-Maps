import { createContext, useContext } from 'react';
import { MAP_PALETTE, type MapPalette } from '../theme';

/**
 * The colours the map's objects are drawn in. On screen it is the theme's; a printed floor
 * draws its own copy of the map under another one (light on white paper, or dark).
 */
export const PaletteContext = createContext<MapPalette>(MAP_PALETTE);
export const usePalette = () => useContext(PaletteContext);
