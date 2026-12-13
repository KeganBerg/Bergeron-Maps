import { tr } from '../i18n/appText';
import { appNumber } from '../i18n/dates';

/**
 * Files on support tickets: a screenshot or a PDF sent with a new ticket or a reply. The limits are the
 * database's (migration 20261212040000); the app checks them first so people hear about a problem
 * before anything uploads. No React here, so it can be unit tested.
 */

/** Files on one message. */
export const FILES_MAX = 3;
/** Largest file, after big pictures are made smaller (cloud/ticketFiles.ts). Storage refuses anything bigger. */
export const FILE_MAX_BYTES = 5 * 1024 * 1024;
/** Files one person may add in a day. */
export const DAILY_FILES = 20;

/** The kinds of file a ticket takes, with the ending each is stored under. */
export const FILE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};
const BY_ENDING: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
};

/** For the file picker. Naming image/jpeg also makes iPhones turn their HEIC photos into JPG. */
export const ACCEPT = [...Object.keys(FILE_TYPES), '.png', '.jpg', '.jpeg', '.webp', '.gif', '.pdf'].join(',');

/** What the app knows about a file before it uploads. */
export interface FileFacts {
  name: string;
  size: number;
  type: string;
}

/** The file's type as Storage will take it, from its own type or, when the browser gave none, its ending. */
export function fileType(f: Pick<FileFacts, 'name' | 'type'>): string | null {
  if (FILE_TYPES[f.type]) return f.type;
  if (f.type && f.type !== 'application/octet-stream') return null;
  const ending = f.name.toLowerCase().split('.').pop() ?? '';
  return BY_ENDING[ending] ?? null;
}

export const isPicture = (type: string) => type.startsWith('image/');

/** "240 KB" or "1.2 MB". */
export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return tr('{n} KB', { n: appNumber(Math.max(1, Math.round(bytes / 1024))) });
  return tr('{n} MB', { n: appNumber(Math.round((bytes / (1024 * 1024)) * 10) / 10) });
}

/**
 * Adds newly picked files to the ones already chosen. Files that can't go are left out, and the
 * problem says why (one sentence, about the first such file).
 */
export function addFiles<F extends FileFacts>(chosen: F[], picked: F[]): { files: F[]; problem: string | null } {
  const files = [...chosen];
  let problem: string | null = null;
  for (const f of picked) {
    if (files.length >= FILES_MAX) {
      problem ??= tr('You can add up to {max} files.', { max: FILES_MAX });
      continue;
    }
    if (!fileType(f)) {
      problem ??= tr('{name} can’t be added. Add a picture (PNG, JPG, WebP or GIF) or a PDF.', { name: f.name });
      continue;
    }
    // Big pictures are made smaller before they upload, so only PDFs and GIFs must fit as they are.
    if (f.size > FILE_MAX_BYTES && !shrinks(fileType(f)!)) {
      problem ??= tr('{name} is bigger than {max}. Add a smaller file.', {
        name: f.name,
        max: fileSize(FILE_MAX_BYTES),
      });
      continue;
    }
    files.push(f);
  }
  return { files, problem };
}

/** Pictures the app redraws smaller before upload. GIFs may move, and PDFs aren't pictures, so they go as they are. */
export const shrinks = (type: string) => type === 'image/png' || type === 'image/jpeg' || type === 'image/webp';

/** Longest side of a picture after it's made smaller: plenty to read a screenshot. */
export const PICTURE_MAX_SIDE = 2000;
/** Pictures smaller than this, and no wider than PICTURE_MAX_SIDE, upload as they are. */
export const PICTURE_KEEP_BYTES = 1024 * 1024;

/** The size to redraw a picture at, or null to keep it as it is. */
export function shrunkSize(width: number, height: number, bytes: number): { width: number; height: number } | null {
  const longest = Math.max(width, height);
  if (longest <= PICTURE_MAX_SIDE && bytes <= PICTURE_KEEP_BYTES) return null;
  const scale = Math.min(1, PICTURE_MAX_SIDE / longest);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** The name a file keeps once it's been redrawn as a JPG. */
export const asJpgName = (name: string) => `${name.replace(/\.[^.]*$/, '') || 'picture'}.jpg`;

/** Why Storage refused a file, from the company's file space (ticket_file_space). */
export function refusedFilesProblem(
  space: { usedBytes: number; limitBytes: number; addedToday: number } | null,
): string {
  if (space && space.usedBytes >= space.limitBytes)
    return tr(
      'Your company’s space for ticket files ({max}) is full. Send this without files, or call us. Files on tickets closed for 90 days are cleared to make room.',
      { max: fileSize(space.limitBytes) },
    );
  if (space && space.addedToday >= DAILY_FILES)
    return tr('You’ve added {max} files today, the most for one day. Send this without files, or try tomorrow.', {
      max: DAILY_FILES,
    });
  return tr('The files couldn’t be added. Check your connection and try again, or send this without files.');
}
