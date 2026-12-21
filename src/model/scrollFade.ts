/** Which edges of a sideways-scrolling row have more to see, so the row can fade there as a cue to swipe. */
export type MoreSide = 'start' | 'end' | 'both' | null;

/**
 * `scrollLeft` is the distance scrolled from the row's start. A pixel of slack on each side,
 * because browsers report fractional scroll positions on zoomed or high-density screens.
 */
export function moreSide(scrollLeft: number, clientWidth: number, scrollWidth: number): MoreSide {
  // Right-to-left rows report a negative scrollLeft; the distance from the start is what counts.
  const fromStart = Math.abs(scrollLeft);
  const before = fromStart > 1;
  const after = fromStart + clientWidth < scrollWidth - 1;
  if (before && after) return 'both';
  if (before) return 'start';
  if (after) return 'end';
  return null;
}
