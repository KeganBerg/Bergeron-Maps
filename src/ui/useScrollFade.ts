import { useCallback, useRef } from 'react';
import { moreSide } from '../model/scrollFade';

/**
 * Puts `data-more="start|end|both"` on a row that scrolls sideways while part of it is out of
 * view, so CSS can fade that edge: the only hint on a phone (which hides scroll bars) that there is
 * more to swipe to. Returns a ref callback for the row.
 */
export function useScrollFade<T extends HTMLElement>() {
  const cleanup = useRef<(() => void) | null>(null);
  return useCallback((el: T | null) => {
    cleanup.current?.();
    cleanup.current = null;
    if (!el) return;
    const update = () => {
      const side = moreSide(el.scrollLeft, el.clientWidth, el.scrollWidth);
      if (side) el.dataset.more = side;
      else delete el.dataset.more;
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    // Counts arrive after the first paint and the phone can turn, so the width can change.
    const resized = new ResizeObserver(update);
    resized.observe(el);
    for (const child of el.children) resized.observe(child);
    cleanup.current = () => {
      el.removeEventListener('scroll', update);
      resized.disconnect();
    };
  }, []);
}
