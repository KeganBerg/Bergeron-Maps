/**
 * A sketch photo chosen in the New map dialog ("Draw over a photo of your sketch"). It waits here
 * until the editor opens the new map, then becomes that map's background picture, so the person
 * picks the file once instead of finding the Layers tab first.
 */
let pending: File | null = null;

export function setStartPhoto(file: File | null) {
  pending = file;
}

export function hasStartPhoto(): boolean {
  return pending !== null;
}

/** Hands the photo over once; the next map opened starts without it. */
export function takeStartPhoto(): File | null {
  const file = pending;
  pending = null;
  return file;
}
