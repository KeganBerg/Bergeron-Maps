import { describe, expect, it, vi } from 'vitest';
import type { MapDocument } from '../model/types';
import { publicSiteRepository, type PublicMap } from './publicSiteRepository';

const map = (id: string, publishedAt: string): PublicMap => ({
  site_name: 'Site Name',
  map_id: id,
  name: `Map ${id}`,
  published_at: publishedAt,
  doc: { id, name: `Map ${id}`, floors: [], objects: [] } as unknown as MapDocument,
});

describe('public link repository', () => {
  it('shows the first map from the list the page already loaded, without downloading again', async () => {
    const fetchSite = vi.fn(async () => [map('a', '2026-11-30T10:00:00Z')]);
    const repo = publicSiteRepository([map('a', '2026-11-30T09:00:00Z')], fetchSite, async () => []);
    const shown = await repo.getPublishedMap('a');
    expect(shown?.publishedAt).toBe('2026-11-30T09:00:00Z');
    expect(fetchSite).not.toHaveBeenCalled();
  });

  it('checks for a new version with the publish times only, never the maps', async () => {
    const fetchSite = vi.fn(async () => [map('a', '2026-11-30T10:00:00Z')]);
    const fetchStamps = vi.fn(async () => [{ map_id: 'a', published_at: '2026-11-30T10:00:00Z' }]);
    const repo = publicSiteRepository([map('a', '2026-11-30T09:00:00Z')], fetchSite, fetchStamps);
    for (let i = 0; i < 5; i++)
      expect(await repo.getPublishInfo('a')).toEqual({ publishedAt: '2026-11-30T10:00:00Z', publishedRevision: 0 });
    expect(fetchStamps).toHaveBeenCalledTimes(5);
    expect(fetchSite).not.toHaveBeenCalled();
  });

  it('answers null when the map is no longer public', async () => {
    const repo = publicSiteRepository(
      [map('a', '2026-11-30T09:00:00Z')],
      async () => [],
      async () => [{ map_id: 'b', published_at: '2026-11-30T09:00:00Z' }],
    );
    expect(await repo.getPublishInfo('a')).toBeNull();
  });

  it('downloads the maps again after the first read, so a new version or Refresh shows the latest', async () => {
    const fetchSite = vi.fn(async () => [map('a', '2026-11-30T10:00:00Z')]);
    const repo = publicSiteRepository([map('a', '2026-11-30T09:00:00Z')], fetchSite, async () => []);
    await repo.getPublishedMap('a');
    const again = await repo.getPublishedMap('a');
    expect(again?.publishedAt).toBe('2026-11-30T10:00:00Z');
    expect(fetchSite).toHaveBeenCalledTimes(1);
  });

  it('passes a failed check on to the viewer, which tries again later', async () => {
    const repo = publicSiteRepository(
      [],
      async () => [],
      async () => {
        throw new Error('offline');
      },
    );
    await expect(repo.getPublishInfo('a')).rejects.toThrow('offline');
  });
});
