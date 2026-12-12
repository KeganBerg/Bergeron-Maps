import { describe, expect, it, vi } from 'vitest';
import type { Db } from './db';
import { TicketFilesError, tidyTicketFilesDaily, uploadTicketFiles } from './ticketFiles';

const company = '11111111-1111-4111-8111-111111111111';

function fakeDb(opts: { refuse?: boolean; old?: string[]; space?: object } = {}) {
  const uploads: { bucket: string; path: string; type: string }[] = [];
  const removed: string[][] = [];
  const db = {
    storage: {
      upload: vi.fn(async (bucket: string, path: string, _b: Blob, type: string) => {
        if (opts.refuse) throw new Error('new row violates row-level security policy');
        uploads.push({ bucket, path, type });
      }),
      remove: vi.fn(async (_bucket: string, paths: string[]) => void removed.push(paths)),
    },
    rpc: vi.fn(async (name: string) =>
      name === 'ticket_file_space'
        ? { data: [opts.space ?? { used_bytes: '26214400', limit_bytes: '26214400', added_today: 2 }], error: null }
        : { data: opts.old ?? [], error: null },
    ),
  } as unknown as Db;
  return { db, uploads, removed };
}

const asIs = async (f: File) => ({ blob: f as Blob, name: f.name, type: f.type });

describe('ticket file uploads', () => {
  it('stores each file under the company with a random name and its own ending', async () => {
    const { db, uploads } = fakeDb();
    const out = await uploadTicketFiles(
      db,
      company,
      [
        new File(['x'], 'Screen shot.png', { type: 'image/png' }),
        new File(['y'], 'bill.pdf', { type: 'application/pdf' }),
      ],
      asIs,
    );
    expect(out.map((o) => o.name)).toEqual(['Screen shot.png', 'bill.pdf']);
    expect(uploads.map((u) => u.bucket)).toEqual(['ticket-files', 'ticket-files']);
    expect(uploads[0].path).toMatch(new RegExp(`^${company}/[0-9a-f-]{36}\\.png$`));
    expect(uploads[1].path).toMatch(/\.pdf$/);
    expect(out[0].path).toBe(uploads[0].path);
  });

  it('says plainly why a file was refused', async () => {
    const { db } = fakeDb({ refuse: true });
    const p = uploadTicketFiles(db, company, [new File(['x'], 'a.png', { type: 'image/png' })], asIs);
    await expect(p).rejects.toBeInstanceOf(TicketFilesError);
    await expect(p).rejects.toThrow(/space for ticket files \(25 MB\) is full/);
  });

  it('clears old ticket files once a day per browser', async () => {
    const { db, removed } = fakeDb({ old: [`${company}/a.png`, `${company}/b.pdf`] });
    const kept = new Map<string, string>();
    const store = {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    };
    expect(await tidyTicketFilesDaily(db, store, '2026-12-12')).toBe(2);
    expect(removed).toEqual([[`${company}/a.png`, `${company}/b.pdf`]]);
    expect(await tidyTicketFilesDaily(db, store, '2026-12-12')).toBe(0);
  });
});
