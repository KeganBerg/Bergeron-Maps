import { tr } from '../i18n/appText';
import { FIRST_SITE_NAME } from './gettingStarted';

/**
 * The setup screen a buyer sees right after paying online (src/cloud/CompanySetupPage.tsx). The
 * order opens the company with a placeholder site, FIRST_SITE_NAME, and no address; here the account
 * lead names the company and gives each paid location its name and address. An address is set once,
 * then only Bergeron Maps can change it (the database enforces that).
 */
export interface SetupSite {
  id?: string;
  name: string;
  address: string;
  /** The order's placeholder site: its link (slug) was made from FIRST_SITE_NAME, so it is made again. */
  placeholder?: boolean;
}

/** Setup is due while the placeholder site is still there without an address. */
export function needsSetup(sites: { name: string; address: string | null }[]): boolean {
  return sites.some((s) => s.name === FIRST_SITE_NAME && !s.address);
}

/** One row per paid location: the sites that exist, then empty rows up to the number bought. */
export function setupRows(
  sites: { id: string; name: string; address: string | null }[],
  maxSites: number | null,
): SetupSite[] {
  const rows: SetupSite[] = sites.map((s) =>
    s.name === FIRST_SITE_NAME
      ? { id: s.id, name: '', address: s.address ?? '', placeholder: true }
      : { id: s.id, name: s.name, address: s.address ?? '' },
  );
  const want = Math.max(rows.length, maxSites ?? 1);
  while (rows.length < want) rows.push({ name: '', address: '' });
  return rows;
}

/**
 * The first problem with the form, or null. The company and the first location are required;
 * other locations can wait, but a row that's started needs both its name and address.
 */
export function setupProblem(company: string, rows: SetupSite[]): string | null {
  if (!company.trim()) return tr('Add your company name.');
  // "Company" is the stand-in an order opens with when no name came through; a real name replaces it.
  if (company.trim().toLowerCase() === 'company') return tr('Add your company’s real name.');
  const names = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const name = r.name.trim(),
      address = r.address.trim();
    const label = tr('Location {n}', { n: i + 1 });
    if (i === 0 || r.id || name || address) {
      if (!name) return tr('{label}: add its name.', { label });
      if (name === FIRST_SITE_NAME) return tr('{label}: give it its real name.', { label });
      if (!address) return tr('{label}: add its street address.', { label });
    }
    if (name && names.has(name.toLowerCase()))
      return tr('Two locations are called “{name}”. Give each its own name.', { name });
    if (name) names.add(name.toLowerCase());
  }
  return null;
}

/**
 * What setup saves for a row. The placeholder site's link was made from its stand-in name
 * ("first-location-12"), so an empty slug asks the database to make it again from the real name
 * (facilities_default_slug, migration 20261101010000). Setup comes before any map is published or
 * any QR sign printed, so no printed link can break. Other sites keep their links.
 */
export function setupValues(row: SetupSite): { name: string; address: string; slug?: string } {
  const values = { name: row.name.trim(), address: row.address.trim() };
  return row.placeholder ? { ...values, slug: '' } : values;
}
