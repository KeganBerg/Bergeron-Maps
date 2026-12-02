import { useEffect, useRef } from 'react';

/**
 * Closes an open menu, list or popover when the person presses anywhere outside it, or presses
 * Escape. Put the returned ref on the element that holds both the button and the menu, so a
 * press on the button still toggles it (rather than closing it here and opening it again there).
 *
 * The press is caught on pointerdown in the capture phase, so it also works over the map canvas
 * and other places that stop events from reaching the page, and the menu is gone before whatever
 * was pressed reacts. `also` holds other elements that count as inside, such as a menu that is
 * drawn away from its button. `escape: false` leaves Escape to the caller's own key handling.
 */
export function useDismiss<T extends HTMLElement>(
  open: boolean,
  onClose: () => void,
  { also = [], escape = true }: { also?: React.RefObject<HTMLElement | null>[]; escape?: boolean } = {},
) {
  const ref = useRef<T>(null);
  // The latest close and extra elements, so callers can pass inline functions and arrays.
  const latest = useRef({ onClose, also, escape });
  latest.current = { onClose, also, escape };

  useEffect(() => {
    if (!open) return;
    const inside = (target: EventTarget | null) =>
      target instanceof Node && [ref, ...latest.current.also].some((r) => r.current && r.current.contains(target));
    const onPress = (e: PointerEvent) => {
      if (!inside(e.target)) latest.current.onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !latest.current.escape) return;
      // An Escape for this menu shouldn't also close the dialog or clear the selection behind it.
      e.stopPropagation();
      latest.current.onClose();
    };
    window.addEventListener('pointerdown', onPress, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPress, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return ref;
}
