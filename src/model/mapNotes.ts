/**
 * A person's own notes on a map, such as the VIN of the car blocking theirs. They stay in this
 * browser only (one note per map), so nothing is sent to the server, nothing is shared with
 * coworkers, and a public link works the same as a signed-in one.
 */

/** Short on purpose: a VIN and a few words, not a document. */
export const NOTE_LIMIT = 150;

const PREFIX = 'bm-map-note:';

/** The text as it will be kept: cut to the limit. Empty means no note. */
export function cleanNote(text: string): string {
  return [...text].slice(0, NOTE_LIMIT).join('');
}

export function readNote(mapId: string): string {
  try {
    return cleanNote(localStorage.getItem(PREFIX + mapId) ?? '');
  } catch {
    // Private browsing or storage turned off: the box still works, it just isn't remembered.
    return '';
  }
}

export function saveNote(mapId: string, text: string): void {
  const note = cleanNote(text);
  try {
    if (note.trim()) localStorage.setItem(PREFIX + mapId, note);
    else localStorage.removeItem(PREFIX + mapId);
  } catch {
    /* not remembered after the page closes, as above */
  }
}
