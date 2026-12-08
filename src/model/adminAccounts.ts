import { msg, tn, tr } from '../i18n/appText';
import { appDate } from '../i18n/dates';
/**
 * The All accounts page's data (from the admin_overview database function and
 * the maps table) and the rules that turn it into what the page shows:
 * search, totals, who has what access, a map's publish state, and which pane
 * is open. No React here, so it can be unit tested.
 */
import { needsSetup } from './companySetup';
import type { PictureSpace } from './pictureSpace';

export interface AdminSite {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  maps: number;
  trashed?: number;
  published: number;
  public?: number;
}
export interface AdminPerson {
  user_id?: string | null;
  email: string;
  role: 'owner' | 'manager' | 'employee';
  facility_ids: string[] | null;
  pending: boolean;
  last_sign_in: string | null;
}
export interface AdminRequest {
  id: string;
  email: string;
  facility_id: string;
  note: string | null;
  created_at: string;
}
export interface AdminCompany {
  id: string;
  name: string;
  created_at: string;
  max_sites?: number | null;
  /** Map picture storage used and allowed (admin_picture_space); missing until the step 31 SQL runs. */
  picture_space?: PictureSpace;
  sites: AdminSite[];
  people: AdminPerson[];
  requests?: AdminRequest[];
}
export interface AdminMap {
  id: string;
  name: string;
  company_id: string;
  facility_id: string;
  updated_at: string;
  deleted_at: string | null;
  revision: number;
  published_maps: { revision: number } | null;
}

export type Hit =
  | { kind: 'company'; key: string; company: AdminCompany }
  | { kind: 'site'; key: string; company: AdminCompany; site: AdminSite }
  | { kind: 'map'; key: string; company: AdminCompany; site?: AdminSite; map: AdminMap };

export const KIND_LABEL: Record<Hit['kind'], string> = {
  company: msg('Company'),
  site: msg('Site'),
  map: msg('Map'),
};

/** Text as search compares it: lower case, accents dropped, curly quotes straight, so "cafe" finds "Café" and Joe's finds Joe’s. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase();

const KIND_ORDER: Hit['kind'][] = ['company', 'site', 'map'];

/**
 * Everything matching the query, across every company: company, site and map names, site links and addresses,
 * and map ids (from six characters, so short queries stay readable). People's emails are left out on purpose
 * (Kegan, 2026-12-02): typing part of an address must not turn up who works where; open the company to see its people. Every typed word must be found, and
 * a hit's own text must hold at least one of them; the others may name its company or site, so "harbor north"
 * finds Harbor Parking's North garage without listing every Harbor site. Results come grouped (companies, sites,
 * maps), names that start with the query first, then A to Z.
 */
export function searchAccounts(query: string, companies: AdminCompany[], maps: AdminMap[]): Hit[] {
  const q = fold(query.trim());
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const joined = (parts: (string | null | undefined)[]) => fold(parts.filter(Boolean).join(' '));
  const matches = (own: (string | null | undefined)[], around: (string | null | undefined)[] = []) => {
    const o = joined(own);
    const a = joined(around);
    return words.some((w) => o.includes(w)) && words.every((w) => o.includes(w) || a.includes(w));
  };
  const hits: Hit[] = [];
  const byId = new Map(companies.map((c) => [c.id, c]));
  for (const c of companies) {
    if (matches([c.name])) hits.push({ kind: 'company', key: `c${c.id}`, company: c });
    for (const site of c.sites)
      if (matches([site.name, site.slug, site.address], [c.name]))
        hits.push({ kind: 'site', key: `s${site.id}`, company: c, site });
  }
  for (const map of maps) {
    const company = byId.get(map.company_id);
    if (!company) continue;
    const site = company.sites.find((s) => s.id === map.facility_id);
    if (!(matches([map.name], [company.name, site?.name]) || (q.length >= 6 && map.id.startsWith(q)))) continue;
    hits.push({ kind: 'map', key: `m${map.id}`, company, site, map });
  }
  const starts = (h: Hit) => (fold(hitTitle(h)).startsWith(q) ? 0 : 1);
  return hits.sort(
    (a, b) =>
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      starts(a) - starts(b) ||
      byName(hitTitle(a), hitTitle(b)) ||
      byName(a.company.name, b.company.name),
  );
}

export function mapState(m: AdminMap): string {
  if (m.deleted_at) return tr('In Recently deleted');
  if (!m.published_maps) return tr('Draft, not published');
  return m.published_maps.revision === m.revision ? tr('Published') : tr('Unpublished changes');
}

/** "Site manager, Site Name": a person's role and the sites it covers. */
export function accessText(p: AdminPerson, sites: AdminSite[]): string {
  const role =
    p.role === 'owner'
      ? tr('Account lead')
      : p.role === 'manager'
        ? p.facility_ids === null
          ? tr('Regional manager')
          : tr('Site manager')
        : tr('Employee');
  const where =
    p.facility_ids === null
      ? tr('all sites')
      : p.facility_ids.map((id) => sites.find((s) => s.id === id)?.name ?? tr('a site')).join(', ');
  return `${role}, ${where}`;
}

export function accountTotals(companies: AdminCompany[]) {
  return {
    companies: companies.length,
    sites: companies.reduce((n, c) => n + c.sites.length, 0),
    people: companies.reduce((n, c) => n + c.people.length, 0),
    maps: companies.reduce((n, c) => n + c.sites.reduce((m, s) => m + s.maps, 0), 0),
  };
}

/** The admin tools that open in the detail pane instead of a company. */
export const ADMIN_TOOLS = ['setup', 'sale', 'backups', 'maintenance'] as const;
export type AdminTool = (typeof ADMIN_TOOLS)[number];

/**
 * What the detail pane shows, from the page link (#/admin?company=<id> or
 * #/admin?tool=backups). `chosen` is false when the link names nothing that
 * exists: wide screens then show the first company, and phones show the list.
 */
export type AdminPane =
  | { kind: 'company'; company: AdminCompany; chosen: boolean }
  | { kind: 'tool'; tool: AdminTool; chosen: boolean }
  | null;

export function adminPane(companies: AdminCompany[], query: URLSearchParams): AdminPane {
  const tool = query.get('tool');
  if (tool && (ADMIN_TOOLS as readonly string[]).includes(tool))
    return { kind: 'tool', tool: tool as AdminTool, chosen: true };
  const picked = companies.find((c) => c.id === query.get('company'));
  if (picked) return { kind: 'company', company: picked, chosen: true };
  if (companies.length) return { kind: 'company', company: companies[0], chosen: false };
  return { kind: 'tool', tool: 'setup', chosen: false };
}

/** The list pane's one-line summary of a company. */
export function companySummary(c: AdminCompany): string {
  const sites = tn(c.sites.length, '{n} site', '{n} sites');
  const people = tn(c.people.length, '{n} person', '{n} people');
  // An order opens the company before its account lead names it and its first site (Company setup).
  return needsSetup(c.sites) ? tr('{sites}, {people}, setup not finished', { sites, people }) : `${sites}, ${people}`;
}

const shortDate = (iso: string) => appDate(iso, { month: 'short', day: 'numeric', year: 'numeric' });

/** A search hit's name: the company, site or map it found. */
export function hitTitle(h: Hit): string {
  if (h.kind === 'company') return h.company.name;
  if (h.kind === 'site') return h.site.name;
  return h.map.name;
}

/** The line under a search hit that says where it is. */
export function describeHit(h: Hit): string {
  if (h.kind === 'company') return companySummary(h.company);
  if (h.kind === 'site') {
    const maps = tn(h.site.maps, '{n} map', '{n} maps');
    // The address shows so a search by street or city says why the site came up.
    return h.site.address ? `${h.company.name}, ${h.site.address}, ${maps}` : `${h.company.name}, ${maps}`;
  }
  return tr('{company}, {site}, {state}, edited {when}', {
    company: h.company.name,
    site: h.site?.name ?? tr('a site'),
    state: mapState(h.map),
    when: shortDate(h.map.updated_at),
  });
}

/** How All accounts orders its companies list. A to Z is the default. */
export type CompanyOrder = 'az' | 'za' | 'newest' | 'oldest';
export const COMPANY_ORDERS: { key: CompanyOrder; label: string }[] = [
  { key: 'az', label: msg('A to Z') },
  { key: 'za', label: msg('Z to A') },
  { key: 'newest', label: msg('Newest first') },
  { key: 'oldest', label: msg('Oldest first') },
];

/** Names the way people read them: case ignored, "Site 2" before "Site 10". */
export const byName = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true });

/** A sorted copy. Companies with the same name keep the newest first, so a fresh test account is easy to find. */
export function sortCompanies<T extends { name: string; created_at: string }>(list: T[], order: CompanyOrder): T[] {
  const newest = (a: T, b: T) => b.created_at.localeCompare(a.created_at);
  const compare: Record<CompanyOrder, (a: T, b: T) => number> = {
    az: (a, b) => byName(a.name, b.name) || newest(a, b),
    za: (a, b) => byName(b.name, a.name) || newest(a, b),
    newest,
    oldest: (a, b) => -newest(a, b),
  };
  return [...list].sort(compare[order]);
}
