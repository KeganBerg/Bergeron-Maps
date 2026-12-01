import { migrateDocument } from '../model/migrate';
import type { MapDocument } from '../model/types';
import type { MapRepository, PublishInfo } from '../storage/repository';

/** One row of get_public_site: a map a manager made public, as last published. */
export interface PublicMap {
  site_name: string;
  map_id: string;
  name: string;
  doc: MapDocument;
  published_at: string;
}
/** The same rows without the maps themselves: only which maps are public and when each was published. */
export type PublicMapStamp = Pick<PublicMap, 'map_id' | 'published_at'>;

/**
 * Reads the site's public maps for the viewer. `fetchSite` downloads every public map of the site;
 * `fetchStamps` asks only when each was last published, which is a few hundred bytes.
 *
 * Why the stamps: a public link is often left open on a screen all day, and the viewer checks for
 * a newer version every minute (src/viewer/useLatestPublished.ts). Downloading the whole site for
 * each check costs about 0.6 MB for a 3,000-space garage, enough for one screen to use up the
 * Supabase Free plan's monthly data allowance. With the stamps, the maps download again only after
 * a manager really publishes a change.
 */
export function publicSiteRepository(
  firstList: PublicMap[],
  fetchSite: () => Promise<PublicMap[]>,
  fetchStamps: () => Promise<PublicMapStamp[]>,
): MapRepository {
  let list: PublicMap[] | null = firstList;
  return {
    getPublishInfo: async (id: string): Promise<PublishInfo | null> => {
      const stamp = (await fetchStamps()).find((x) => x.map_id === id);
      return stamp ? { publishedAt: stamp.published_at, publishedRevision: 0 } : null;
    },
    getPublishedMap: async (id: string) => {
      // The page already downloaded the maps once to show the list; the viewer's first read uses
      // that. Every later read (a new version, or the viewer's Refresh button) asks the server again.
      const maps = list ?? (await fetchSite());
      list = null;
      const m = maps.find((x) => x.map_id === id);
      return m
        ? {
            ...migrateDocument({ ...m.doc, id: m.map_id, name: m.name, updatedAt: m.published_at }),
            publishedAt: m.published_at,
          }
        : null;
    },
    getMap: async () => null,
  } as unknown as MapRepository;
}
