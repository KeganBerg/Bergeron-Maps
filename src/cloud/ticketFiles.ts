import { asJpgName, FILE_TYPES, fileType, refusedFilesProblem, shrinks, shrunkSize } from '../model/ticketFiles';
import type { Db } from './db';

/**
 * Files on support tickets in Supabase Storage (migration 20261212040000). Files upload before the
 * ticket or reply is saved, to <company id>/<random id>.<ext> in the private ticket-files bucket; the
 * database then checks each one and records it with its message. Only the ticket's creator, the person
 * who uploaded it and Bergeron Maps admins can open one, through a short-lived signed link.
 */

export const TICKET_FILES_BUCKET = 'ticket-files';

/** A file as the thread shows it (support_files). */
export interface TicketFile {
  id: string;
  message_id: string;
  path: string;
  name: string;
  size: number;
  type: string;
}

/** Thrown when Storage refused a file; the message says why in the reader's words. */
export class TicketFilesError extends Error {}

/**
 * Big pictures are redrawn at most 2,000 pixels wide as a JPG, which keeps a phone photo or a large
 * screenshot under 1 MB and well inside the company's space. Anything else goes as it is, and so
 * does a picture the browser can't redraw or that doesn't get smaller.
 */
export async function smallerPicture(file: File): Promise<{ blob: Blob; name: string; type: string }> {
  const type = fileType(file) ?? file.type;
  const asIs = { blob: file as Blob, name: file.name, type };
  if (!shrinks(type) || typeof createImageBitmap !== 'function') return asIs;
  try {
    const bitmap = await createImageBitmap(file);
    const size = shrunkSize(bitmap.width, bitmap.height, file.size);
    if (!size) return asIs;
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const g = canvas.getContext('2d');
    if (!g) return asIs;
    // A see-through screenshot would turn black as a JPG: paint it on white.
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, size.width, size.height);
    g.drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return asIs;
    return { blob, name: asJpgName(file.name), type: 'image/jpeg' };
  } catch {
    return asIs;
  }
}

/** Uploads the chosen files to the company's folder. Returns what the ticket or reply should name. */
export async function uploadTicketFiles(
  db: Db,
  company: string,
  files: File[],
  prepare: (f: File) => Promise<{ blob: Blob; name: string; type: string }> = smallerPicture,
): Promise<{ path: string; name: string }[]> {
  const out: { path: string; name: string }[] = [];
  for (const file of files) {
    const p = await prepare(file);
    const path = `${company}/${crypto.randomUUID()}.${FILE_TYPES[p.type] ?? 'bin'}`;
    try {
      await db.storage.upload(TICKET_FILES_BUCKET, path, p.blob, p.type);
    } catch {
      throw new TicketFilesError(refusedFilesProblem(await fileSpace(db, company)));
    }
    out.push({ path, name: p.name });
  }
  return out;
}

/** How full the company's ticket file space is, and how many files this person added today; null if unknown. */
async function fileSpace(db: Db, company: string) {
  const r = await db.rpc('ticket_file_space', { p_company: company });
  const row = (
    r.data as { used_bytes: number | string; limit_bytes: number | string; added_today: number }[] | null
  )?.[0];
  if (r.error || !row) return null;
  return { usedBytes: Number(row.used_bytes), limitBytes: Number(row.limit_bytes), addedToday: row.added_today };
}

/** The files on a ticket's messages, oldest first. Empty before the step 34 SQL runs. */
export async function ticketFiles(db: Db, ticket: string): Promise<TicketFile[]> {
  const { data, error } = await db
    .from('support_files')
    .select('id, message_id, path, name, size, type')
    .eq('ticket_id', ticket)
    .order('created_at');
  if (error) return [];
  return ((data ?? []) as TicketFile[]).map((f) => ({ ...f, size: Number(f.size) }));
}

/** Links that open each file for an hour, by path. */
export const ticketFileLinks = (db: Db, paths: string[]) =>
  paths.length
    ? db.storage.signedUrls(TICKET_FILES_BUCKET, paths, 60 * 60)
    : Promise.resolve(new Map<string, string>());

/** Admins: deletes a company's ticket files (after the company itself is deleted). */
export async function removeCompanyTicketFiles(db: Db, companyId: string): Promise<void> {
  for (let round = 0; round < 20; round++) {
    const names = (await db.storage.list(TICKET_FILES_BUCKET, `${companyId}/`)).filter(
      (n) => n && !n.endsWith('/') && n !== '.emptyFolderPlaceholder',
    );
    if (!names.length) return;
    await db.storage.remove(
      TICKET_FILES_BUCKET,
      names.map((n) => `${companyId}/${n}`),
    );
  }
}

function browserStore(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const TIDIED_KEY = 'bm-ticket-files-tidied';

/**
 * Admins: once a day per browser, deletes files on tickets closed for 90 days and uploads that never
 * made it onto a ticket (old_ticket_files decides which), quietly when All accounts opens. Returns how
 * many went.
 */
export async function tidyTicketFilesDaily(
  db: Db,
  store: Pick<Storage, 'getItem' | 'setItem'> | null = browserStore(),
  today = new Date().toISOString().slice(0, 10),
): Promise<number> {
  try {
    if (store?.getItem(TIDIED_KEY) === today) return 0;
  } catch {
    // Storage blocked: tidy anyway; it is safe to repeat.
  }
  const r = await db.rpc('old_ticket_files');
  if (r.error) return 0; // the step 34 SQL hasn't run yet
  const names = (r.data ?? []) as string[];
  try {
    for (let i = 0; i < names.length; i += 100) await db.storage.remove(TICKET_FILES_BUCKET, names.slice(i, i + 100));
    store?.setItem(TIDIED_KEY, today);
  } catch (e) {
    console.warn('Old ticket files will be cleared on a later visit:', (e as Error).message);
  }
  return names.length;
}
