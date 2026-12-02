/**
 * Where a drop-down menu goes next to the button that opened it: below the button when it fits
 * (or when there is more room below than above), otherwise above, lined up with the button's left
 * edge (`start`) or right edge (`end`) (the other edge when that one runs off the window), and
 * always kept inside the window. It never covers the
 * button: a menu taller than the room on either side gets `maxHeight` and scrolls.
 */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type MenuAlign = 'start' | 'end';

/** Space between the button and its menu, and the least space kept between a menu and the window edge. */
export const MENU_GAP = 4;
export const MENU_MARGIN = 8;

export function placeMenu(
  anchor: Box,
  menu: { width: number; height: number },
  view: { width: number; height: number },
  align: MenuAlign = 'start',
): { left: number; top: number; above: boolean; maxHeight: number } {
  const below = view.height - anchor.bottom - MENU_GAP - MENU_MARGIN;
  const over = anchor.top - MENU_GAP - MENU_MARGIN;
  const above = menu.height > below && over > below;
  const maxHeight = Math.max(0, above ? over : below);
  const top = above ? anchor.top - MENU_GAP - Math.min(menu.height, maxHeight) : anchor.bottom + MENU_GAP;
  // Lined up with the asked-for edge; if that runs off the window, with the button's other edge.
  const fromStart = anchor.left;
  const fromEnd = anchor.right - menu.width;
  const fits = (x: number) => x >= MENU_MARGIN && x + menu.width <= view.width - MENU_MARGIN;
  const [first, second] = align === 'end' ? [fromEnd, fromStart] : [fromStart, fromEnd];
  const wanted = fits(first) || !fits(second) ? first : second;
  const left = Math.max(MENU_MARGIN, Math.min(wanted, view.width - MENU_MARGIN - menu.width));
  return { left, top, above, maxHeight };
}
