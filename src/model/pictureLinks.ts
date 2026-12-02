/**
 * Map pictures live in a private file storage bucket, so a picture's address
 * in the map (its stored address) can't be opened by itself. Before a picture
 * is shown or downloaded, the app swaps that address for a short-lived signed
 * link, which file storage gives only to people allowed to see the picture
 * (the company's own people, and anyone for a public map: see
 * supabase/migrations/20261202030000_private_map_pictures.sql).
 *
 * Signed links are only ever used to load a picture; the map keeps its stored
 * address, so nothing that expires is ever saved.
 *
 * Requests arriving together (a map with many pictures) are signed in one
 * call, and each link is reused until shortly before it expires. When a link
 * can't be had (signed out of a company, offline, or before the bucket was made
 * private) the stored address itself is used, which still works for a public
 * bucket and otherwise shows nothing, as it should.
 */

/** Signs file storage paths; paths it may not sign are left out of the answer. */
export type PictureSigner = (paths: string[]) => Promise<Map<string, string>>;

/** How long a signed link lasts. A picture loads once per visit, so an hour is plenty. */
export const LINK_SECONDS = 60 * 60;
/** Links are reused until this long before they expire, so one never runs out mid-load. */
const REUSE_MS = (LINK_SECONDS - 10 * 60) * 1000;

interface Setup {
  sign: PictureSigner;
  /** The storage path of one of our stored pictures, or null for anything else (data URLs, other sites). */
  pathOf: (src: string) => string | null;
  now: () => number;
}

let setup: Setup | null = null;
const links = new Map<string, { url: string; until: number }>();
let waiting: { path: string; resolve: (url: string | null) => void }[] = [];
let scheduled = false;

/** Turns signing on (the online app does this at start-up); null turns it off. */
export function setPictureSigner(
  sign: PictureSigner | null,
  pathOf: Setup['pathOf'] = () => null,
  now: () => number = Date.now,
) {
  setup = sign ? { sign, pathOf, now } : null;
  links.clear();
  waiting = [];
  scheduled = false;
}

/** True for a source that must be signed before it can be loaded. */
export function needsSigning(src: string): boolean {
  return !!setup && setup.pathOf(src) !== null;
}

/** The address to load a picture from: a signed link for our stored pictures, the source itself otherwise. */
export async function pictureUrl(src: string): Promise<string> {
  const s = setup;
  const path = s?.pathOf(src);
  if (!s || !path) return src;
  const hit = links.get(path);
  if (hit && hit.until > s.now()) return hit.url;
  const url = await new Promise<string | null>((resolve) => {
    waiting.push({ path, resolve });
    if (!scheduled) {
      scheduled = true;
      // Everything asked for in the same moment (a whole map's pictures) goes in one request.
      setTimeout(() => void flush(s), 0);
    }
  });
  return url ?? src;
}

async function flush(s: Setup) {
  const batch = waiting;
  waiting = [];
  scheduled = false;
  if (setup !== s) return batch.forEach((w) => w.resolve(null));
  const paths = [...new Set(batch.map((w) => w.path))];
  let signed = new Map<string, string>();
  try {
    signed = await s.sign(paths);
  } catch (e) {
    console.warn('Map pictures could not be signed:', (e as Error).message);
  }
  const until = s.now() + REUSE_MS;
  for (const [path, url] of signed) links.set(path, { url, until });
  for (const w of batch) w.resolve(signed.get(w.path) ?? null);
}
