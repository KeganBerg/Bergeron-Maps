import { tr } from '../i18n/appText';
/**
 * What the All accounts page shows an admin about one site so that a paid site holding a second,
 * separate location stands out. A company pays per location, and the database caps sites, maps
 * per site and allows 1 live map per site, but it can't tell one big site from two small ones: a
 * person has to look, using the map names. Sites from before the 1-live-map rule may still have 2
 * live maps, so those get a flag.
 */
export interface ReviewMap {
  name: string;
  facility_id: string;
  deleted_at: string | null;
}

export interface SiteReview {
  mapNames: string[];
  flag: string | null;
}

export function siteReview(site: { id: string; published: number }, maps: ReviewMap[]): SiteReview {
  const mapNames = maps.filter((m) => m.facility_id === site.id && !m.deleted_at).map((m) => m.name);
  const flag = site.published >= 2 ? 'Two live maps: check they show the same location' : null;
  return { mapNames, flag };
}

/**
 * The "Open map" choices in a site's More menu on All accounts: one "Open map" when the site has a
 * single map, otherwise one "Open <name>" per map, A to Z. Maps in Recently deleted are left out.
 */
export function openMapChoices(
  siteId: string,
  maps: (ReviewMap & { id: string })[],
): { mapId: string; label: string }[] {
  const mine = maps
    .filter((m) => m.facility_id === siteId && !m.deleted_at)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  if (mine.length === 1) return [{ mapId: mine[0].id, label: tr('Open map') }];
  return mine.map((m) => ({ mapId: m.id, label: tr('Open {name}', { name: m.name }) }));
}
