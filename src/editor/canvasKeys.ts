import { useEffect, useState, type MutableRefObject } from 'react';
import type { Gesture } from './canvasPointer';

/** Escape in the middle of a drag, selection box, row or cut puts things back as they were. It runs before the
 * editor's own Escape (which would also drop the selection), and only while a gesture is going. */
export function useEscapeCancelsGesture(
  gesture: MutableRefObject<Gesture | null>,
  cancelGesture: MutableRefObject<() => void>,
) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !gesture.current || gesture.current.type === 'pan') return;
      cancelGesture.current();
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

/** Space bar held = temporary hand tool (common in drawing apps). */
export function useSpaceHeld(): boolean {
  const [spaceHeld, setSpaceHeld] = useState(false);
  useEffect(() => {
    const isTyping = (e: KeyboardEvent) =>
      (e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]');
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping(e)) {
        e.preventDefault();
        setSpaceHeld(true);
      }
    };
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpaceHeld(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);
  return spaceHeld;
}
