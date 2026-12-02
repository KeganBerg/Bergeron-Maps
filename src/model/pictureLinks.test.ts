import { afterEach, describe, expect, it, vi } from 'vitest';
import { needsSigning, pictureUrl, setPictureSigner } from './pictureLinks';

const STORED = 'https://abcd.supabase.co/storage/v1/object/public/map-images/';
const pathOf = (src: string) => (src.startsWith(STORED) ? src.slice(STORED.length) : null);
const signed = (path: string) => `https://abcd.supabase.co/storage/v1/object/sign/map-images/${path}?token=t`;

describe('pictureLinks', () => {
  afterEach(() => setPictureSigner(null));

  it('signs a whole map’s pictures in one request and leaves other sources alone', async () => {
    const sign = vi.fn(async (paths: string[]) => new Map(paths.map((p) => [p, signed(p)])));
    setPictureSigner(sign, pathOf);
    expect(needsSigning(`${STORED}co/a.png`)).toBe(true);
    expect(needsSigning('data:image/png;base64,AAAA')).toBe(false);
    const urls = await Promise.all([
      pictureUrl(`${STORED}co/a.png`),
      pictureUrl(`${STORED}co/b.png`),
      pictureUrl(`${STORED}co/a.png`),
      pictureUrl('data:image/png;base64,AAAA'),
    ]);
    expect(urls).toEqual([signed('co/a.png'), signed('co/b.png'), signed('co/a.png'), 'data:image/png;base64,AAAA']);
    expect(sign).toHaveBeenCalledTimes(1);
    expect(sign).toHaveBeenCalledWith(['co/a.png', 'co/b.png']);
  });

  it('reuses a link until shortly before it expires, then signs again', async () => {
    let now = 1_000_000;
    const sign = vi.fn(async (paths: string[]) => new Map(paths.map((p) => [p, signed(p)])));
    setPictureSigner(sign, pathOf, () => now);
    await pictureUrl(`${STORED}co/a.png`);
    now += 45 * 60 * 1000;
    await pictureUrl(`${STORED}co/a.png`);
    expect(sign).toHaveBeenCalledTimes(1);
    now += 10 * 60 * 1000;
    await pictureUrl(`${STORED}co/a.png`);
    expect(sign).toHaveBeenCalledTimes(2);
  });

  it('falls back to the stored address when a picture can’t be signed, and tries again next time', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const sign = vi
      .fn<(paths: string[]) => Promise<Map<string, string>>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Map())
      .mockImplementation(async (paths) => new Map(paths.map((p) => [p, signed(p)])));
    setPictureSigner(sign, pathOf);
    expect(await pictureUrl(`${STORED}co/a.png`)).toBe(`${STORED}co/a.png`);
    // Refused (not this person's picture): still the stored address, which shows nothing once the bucket is private.
    expect(await pictureUrl(`${STORED}co/a.png`)).toBe(`${STORED}co/a.png`);
    expect(await pictureUrl(`${STORED}co/a.png`)).toBe(signed('co/a.png'));
    warn.mockRestore();
  });

  it('does nothing when signing is off (browser-only mode)', async () => {
    expect(needsSigning(`${STORED}co/a.png`)).toBe(false);
    expect(await pictureUrl(`${STORED}co/a.png`)).toBe(`${STORED}co/a.png`);
  });
});
