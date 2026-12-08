import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db, Storage } from './db';
import { createMap } from '../model/factory';
import type { AssetObject, MapDocument } from '../model/types';
import { backupImages, restoreImages, type BackupCompany, type BackupMap } from './backup';
import {
  dataUrlToBlob,
  imageSources,
  inlineImages,
  isInlineImage,
  moveInlineImages,
  rehomeImages,
  resetImageCache,
  runPictureMoveOnce,
  storedImagePath,
  storeImage,
  storeImages,
  swapKnownImages,
  tidyPicturesDaily,
} from './mapImages';
import { PictureSpaceFullError } from '../model/pictureSpace';
import { sameMapContent } from '../storage/unsavedBackup';

const CO = '11111111-2222-3333-4444-555555555555';
const OTHER = '99999999-2222-3333-4444-555555555555';
const PNG = 'data:image/png;base64,' + btoa('png bytes '.repeat(50));
const JPG = 'data:image/jpeg;base64,' + btoa('jpg bytes '.repeat(50));
const SVG = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const BASE = 'https://abcd.supabase.co/storage/v1/';
const stored = (company: string, src: string, ext: string) =>
  `${BASE}object/public/map-images/${company}/${sha(src)}.${ext}`;

function fakeDb(opts: { missing?: boolean; rpc?: Db['rpc'] } = {}) {
  const files = new Map<string, Blob>();
  const storage: Storage = {
    publicUrl: (bucket, path) => `${BASE}object/public/${bucket}/${path}`,
    upload: vi.fn(async (_b: string, path: string, body: Blob) => {
      if (opts.missing) throw new Error('Bucket not found');
      files.set(path, body);
    }),
    list: async () => [],
    remove: async () => {},
    signedUrls: async () => new Map(),
  };
  return { db: { storage, rpc: opts.rpc } as unknown as Db, files, storage };
}

function mapWith(bg: string | undefined, ...images: string[]): MapDocument {
  const doc = createMap('Garage');
  const f = doc.floors[0];
  if (bg) f.background = { layerId: f.layers[0].id, src: bg, x: 0, y: 0, width: 100, height: 80, opacity: 0.6 };
  f.objects = images.map(
    (src, i) =>
      ({
        id: `img${i}`,
        kind: 'asset',
        assetKey: 'import-image',
        imageSrc: src,
        layerId: f.layers[0].id,
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        rotation: 0,
      }) as AssetObject,
  );
  return doc;
}
const srcOf = (doc: MapDocument, i: number) => (doc.floors[0].objects[i] as AssetObject).imageSrc;

beforeEach(() => resetImageCache());

/** jsdom's Blob has no text(). */
const text = (b: Blob) =>
  new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsText(b);
  });

describe('map pictures', () => {
  it('knows which sources are pictures inside the map and which are stored files', () => {
    expect(isInlineImage(PNG)).toBe(true);
    expect(isInlineImage(SVG)).toBe(false);
    expect(storedImagePath(stored(CO, PNG, 'png'))).toBe(`${CO}/${sha(PNG)}.png`);
    expect(storedImagePath('https://example.com/x.png')).toBeNull();
    expect(
      storedImagePath(`http://abcd.supabase.co/storage/v1/object/public/map-images/${CO}/${sha(PNG)}.png`),
    ).toBeNull();
    expect(imageSources(mapWith(PNG, JPG, JPG, SVG))).toEqual([PNG, JPG, SVG]);
    expect(imageSources({ nothing: true })).toEqual([]);
  });

  it('decodes a data URL to the picture’s bytes', async () => {
    const blob = dataUrlToBlob(PNG);
    expect(blob.type).toBe('image/png');
    expect(await text(blob)).toBe('png bytes '.repeat(50));
  });

  it('uploads each picture once, named by its fingerprint, and leaves SVG drawings inside', async () => {
    const { db, files, storage } = fakeDb();
    const doc = mapWith(PNG, JPG, SVG, PNG);
    const out = await storeImages(db, CO, doc);
    expect(out.floors[0].background!.src).toBe(stored(CO, PNG, 'png'));
    expect(srcOf(out, 0)).toBe(stored(CO, JPG, 'jpg'));
    expect(srcOf(out, 1)).toBe(SVG);
    expect(srcOf(out, 2)).toBe(stored(CO, PNG, 'png'));
    expect([...files.keys()].sort()).toEqual([`${CO}/${sha(JPG)}.jpg`, `${CO}/${sha(PNG)}.png`].sort());
    expect(storage.upload).toHaveBeenCalledTimes(2);
    // The original isn't touched, and saving the same map again uploads nothing.
    expect(doc.floors[0].background!.src).toBe(PNG);
    await storeImages(db, CO, doc);
    expect(storage.upload).toHaveBeenCalledTimes(2);
    // A map with nothing to move comes back as the same object.
    expect(await storeImages(db, CO, out)).toBe(out);
  });

  it('treats the stored copy as the same map, so a save whose answer was lost isn’t taken for a conflict', async () => {
    const { db } = fakeDb();
    const doc = mapWith(PNG);
    const out = await storeImages(db, CO, doc);
    expect(sameMapContent(doc, out)).toBe(true);
    expect(swapKnownImages(doc).floors[0].background!.src).toBe(stored(CO, PNG, 'png'));
    expect(sameMapContent(mapWith(JPG), out)).toBe(false);
  });

  it('keeps pictures inside the map while file storage isn’t set up yet', async () => {
    const { db, storage } = fakeDb({ missing: true });
    const doc = mapWith(PNG);
    expect(await storeImages(db, CO, doc)).toBe(doc);
    expect(await storeImage(db, CO, JPG)).toBe(JPG);
    expect(storage.upload).toHaveBeenCalledTimes(1);
  });

  it('copies a picture from another company’s folder into this one', async () => {
    const { db, files } = fakeDb();
    const foreign = stored(OTHER, PNG, 'png');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, blob: async () => dataUrlToBlob(PNG) })),
    );
    try {
      const out = await storeImages(db, CO, mapWith(foreign));
      expect(out.floors[0].background!.src).toBe(stored(CO, PNG, 'png'));
      expect([...files.keys()]).toEqual([`${CO}/${sha(PNG)}.png`]);
      // Already this company's: nothing to do.
      expect(await storeImage(db, CO, out.floors[0].background!.src)).toBe(out.floors[0].background!.src);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('points pictures at this project’s file storage after a move to a new project', () => {
    const { db } = fakeDb();
    const old = `https://old.supabase.co/storage/v1/object/public/map-images/${CO}/${sha(PNG)}.png`;
    const out = rehomeImages(db, mapWith(old, SVG));
    expect(out.floors[0].background!.src).toBe(stored(CO, PNG, 'png'));
    expect(srcOf(out, 0)).toBe(SVG);
  });

  it('puts stored pictures back inside a map file', async () => {
    const url = stored(CO, PNG, 'png');
    const load = vi.fn(async () => PNG);
    const out = await inlineImages(mapWith(url, url, SVG), load);
    expect(out.floors[0].background!.src).toBe(PNG);
    expect(srcOf(out, 0)).toBe(PNG);
    expect(srcOf(out, 1)).toBe(SVG);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('moves pictures already inside saved copies (admins), one copy per request, uploading each picture once', async () => {
    const calls: [string, Record<string, unknown> | undefined][] = [];
    // Two maps of one company: m1 has a published copy and two versions holding PNG; m2 has one version holding PNG and JPG.
    const holds: Record<string, string[]> = { p1: [PNG], v1: [PNG], v2: [PNG], v3: [PNG, JPG] };
    const rpc = vi.fn(async (fn: string, args?: Record<string, unknown>) => {
      calls.push([fn, args]);
      if (fn === 'admin_map_copies') {
        return {
          data:
            args!.p_map === 'm1'
              ? [
                  { kind: 'published', id: 'p1' },
                  { kind: 'version', id: 'v1' },
                  { kind: 'version', id: 'v2' },
                ]
              : [{ kind: 'version', id: 'v3' }],
          error: null,
        };
      }
      const id = args!.p_id as string;
      if (fn === 'admin_copy_inline_image')
        return { data: holds[id].find((s) => sha(s) === args!.p_hash) ?? null, error: null };
      const known = args!.p_hashes as string[];
      holds[id] = holds[id].filter((s) => !known.includes(sha(s)));
      return { data: holds[id].map(sha), error: null };
    });
    const from = () => ({
      select: () => ({
        order: () => ({
          range: async () => ({
            data: [
              { id: 'm1', company_id: CO, name: 'Garage' },
              { id: 'm2', company_id: CO, name: 'Lot' },
            ],
            error: null,
          }),
        }),
      }),
    });
    const { db, files } = fakeDb({ rpc: rpc as unknown as Db['rpc'] });
    (db as unknown as { from: unknown }).from = from;
    expect(await moveInlineImages(db)).toEqual({ pictures: 2, copies: 2 });
    expect([...files.keys()].sort()).toEqual([`${CO}/${sha(JPG)}.jpg`, `${CO}/${sha(PNG)}.png`].sort());
    expect(Object.values(holds).flat()).toEqual([]);
    // Later copies are swapped with the addresses already known, without fetching the picture again.
    expect(calls.filter(([fn]) => fn === 'admin_copy_inline_image').map(([, a]) => a!.p_id)).toEqual(['p1', 'v3']);
    const v1 = calls.find(([fn, a]) => fn === 'admin_move_copy_images' && a!.p_id === 'v1')![1]!;
    expect(v1).toEqual({ p_kind: 'version', p_id: 'v1', p_hashes: [sha(PNG)], p_urls: [stored(CO, PNG, 'png')] });
  });

  it('explains when the database step hasn’t been run', async () => {
    const rpc = async () => ({
      data: null,
      error: { message: 'Could not find the function public.admin_map_copies(p_map) in the schema cache' },
    });
    const { db } = fakeDb({ rpc: rpc as unknown as Db['rpc'] });
    (db as unknown as { from: unknown }).from = () => ({
      select: () => ({
        order: () => ({ range: async () => ({ data: [{ id: 'm1', company_id: CO, name: 'G' }], error: null }) }),
      }),
    });
    await expect(moveInlineImages(db)).rejects.toThrow(/step 20 SQL/);
  });

  it('runs the move on its own once per browser, and again after a run that stopped', async () => {
    const values = new Map<string, string>();
    const store = {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => void values.set(k, v),
    };
    let fail = true;
    const range = vi.fn(async () => (fail ? { data: null, error: { message: 'offline' } } : { data: [], error: null }));
    const { db } = fakeDb();
    (db as unknown as { from: unknown }).from = () => ({ select: () => ({ order: () => ({ range }) }) });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await runPictureMoveOnce(db, store);
    expect(values.size).toBe(0);
    fail = false;
    await runPictureMoveOnce(db, store);
    expect(values.size).toBe(1);
    await runPictureMoveOnce(db, store);
    expect(range).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});

describe('picture space', () => {
  const MB = 1024 * 1024;
  /** A database whose picture space holds `used` MB of 100, and which lists `unused` as pictures no map uses. */
  function fullDb(used: { value: number }, unused: string[]) {
    const rpc = vi.fn(async (fn: string) => {
      if (fn === 'picture_space')
        return { data: [{ used_bytes: used.value * MB, limit_bytes: 100 * MB }], error: null };
      if (fn === 'unused_map_pictures') return { data: unused.splice(0), error: null };
      return { data: null, error: { message: `unknown ${fn}` } };
    });
    const { db, storage } = fakeDb({ rpc: rpc as unknown as Db['rpc'] });
    let refuse = true;
    storage.upload = vi.fn(async () => {
      if (refuse && used.value >= 100) throw new Error('new row violates row-level security policy');
    });
    storage.remove = vi.fn(async (_b: string, paths: string[]) => {
      used.value -= paths.length * 10;
      refuse = used.value >= 100;
    });
    return { db, storage, rpc };
  }

  it('says plainly when the company’s picture space is full', async () => {
    const { db } = fullDb({ value: 100 }, []);
    const e = await storeImage(db, CO, PNG).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(PictureSpaceFullError);
    expect((e as Error).message).toMatch(/used all 100 MB of its space for map pictures/);
  });

  it('clears pictures no map uses, then stores the new one', async () => {
    const { db, storage } = fullDb({ value: 100 }, [`${CO}/a.png`, `${CO}/b.png`]);
    expect(await storeImage(db, CO, PNG)).toBe(stored(CO, PNG, 'png'));
    expect(storage.remove).toHaveBeenCalledWith('map-images', [`${CO}/a.png`, `${CO}/b.png`]);
    expect(storage.upload).toHaveBeenCalledTimes(2);
  });

  it('passes other refusals on unchanged', async () => {
    const { db } = fullDb({ value: 20 }, []);
    db.storage.upload = vi.fn(async () => {
      throw new Error('new row violates row-level security policy');
    });
    await expect(storeImage(db, CO, PNG)).rejects.toThrow(/row-level security/);
  });

  it('admins clear unused pictures from every company once a day', async () => {
    const rpc = vi.fn(async (fn: string, args?: { p_company: string }) => {
      if (fn === 'admin_picture_space')
        return {
          data: [
            { company_id: CO, used_bytes: 5 * MB },
            { company_id: OTHER, used_bytes: 0 },
          ],
          error: null,
        };
      return { data: args?.p_company === CO ? [`${CO}/old.png`] : [], error: null };
    });
    const { db, storage } = fakeDb({ rpc: rpc as unknown as Db['rpc'] });
    storage.remove = vi.fn(async () => {});
    const kept = new Map<string, string>();
    const store = {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    };
    expect(await tidyPicturesDaily(db, store, '2026-12-08')).toBe(1);
    expect(storage.remove).toHaveBeenCalledWith('map-images', [`${CO}/old.png`]);
    // Companies with nothing stored are skipped.
    expect(rpc).not.toHaveBeenCalledWith('unused_map_pictures', { p_company: OTHER });
    expect(await tidyPicturesDaily(db, store, '2026-12-08')).toBe(0);
    expect(await tidyPicturesDaily(db, store, '2026-12-09')).toBe(1);
  });
});

describe('backups keep map pictures', () => {
  it('downloads each stored picture once and puts them back on restore', async () => {
    const url = stored(CO, PNG, 'png');
    const m = {
      id: 'm1',
      draft: mapWith(url),
      published: { doc: mapWith(url) },
      versions: [{ doc: mapWith(PNG) }, { doc: mapWith(url, url) }],
    } as unknown as BackupMap;
    const load = vi.fn(async () => PNG);
    const images = await backupImages([m], undefined, load);
    expect(images).toEqual({ [`${CO}/${sha(PNG)}.png`]: PNG });
    expect(load).toHaveBeenCalledTimes(1);

    const { db, files } = fakeDb();
    expect(await restoreImages(db, { name: 'Company', images } as unknown as BackupCompany)).toBe(1);
    expect(await text(files.get(`${CO}/${sha(PNG)}.png`)!)).toBe('png bytes '.repeat(50));
    // Backups made before pictures moved have none to restore.
    expect(await restoreImages(db, { name: 'Company' } as unknown as BackupCompany)).toBe(0);
  });
});
