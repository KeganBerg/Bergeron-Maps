import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import { placeMenu, type MenuAlign } from '../model/menuPlacement';

/**
 * The fixed position for an open menu next to its button (model/menuPlacement.ts), measured
 * before the browser paints so the menu never flashes in the wrong place, and again when the
 * window is resized or anything scrolls. Give the menu `position: fixed` and this style.
 */
export function useMenuPlacement(
  open: boolean,
  anchor: RefObject<HTMLElement | null>,
  menu: RefObject<HTMLElement | null>,
  align: MenuAlign = 'start',
): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>({});
  useLayoutEffect(() => {
    if (!open) {
      setStyle({});
      return;
    }
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const m = menu.current;
      if (!a || !m) return;
      const { left, top, maxHeight } = placeMenu(
        a,
        { width: m.offsetWidth, height: m.scrollHeight + m.offsetHeight - m.clientHeight },
        { width: window.innerWidth, height: window.innerHeight },
        align,
      );
      setStyle({ position: 'fixed', left, top, maxHeight, overflowY: 'auto' });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchor, menu, align]);
  return style;
}
