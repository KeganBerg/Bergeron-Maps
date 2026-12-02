/**
 * My Locations is the home page for employees (people who joined a site with its code). Most work at
 * one site, so the page steps aside for them: with one site and one published map, they open
 * straight onto that map. Someone with several sites, or a site with nothing published yet, sees
 * the page, where they can also join another site with its code.
 */
export function onlyMap(siteIds: string[], maps: { map_id: string; facility_id: string }[]): string | null {
  if (siteIds.length !== 1) return null;
  const here = maps.filter((m) => m.facility_id === siteIds[0]);
  return here.length === 1 ? here[0].map_id : null;
}
