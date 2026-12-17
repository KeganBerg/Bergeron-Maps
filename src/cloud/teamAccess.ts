import { msg, tn, tr } from '../i18n/appText';
import { supabase } from './client';
import type { Role } from './session';
import type { LanguageCode } from '../i18n/languages';
import { accessText, EMAILS } from '../i18n/emails';

/** Who can do what on the Sites and people page, and the small helpers it shares. No React here. */

export interface Site {
  id: string;
  name: string;
  slug: string;
  address: string | null;
}
export interface ManagerRequest {
  id: string;
  email: string;
  facility_id: string;
  note: string | null;
  created_at: string;
}
export interface Member {
  user_id: string | null;
  email: string;
  role: Role;
  facility_ids: string[] | null;
  pending: boolean;
}

/** What each kind of access means, in words a manager would use. */
export type Access = 'regional' | 'site-manager' | 'employee';
export const ACCESS_LABEL: Record<Access, string> = {
  regional: msg('Regional manager (all sites)'),
  'site-manager': msg('Site manager'),
  employee: msg('Employee (view only)'),
};

/** Asks the site's Worker to email someone just given access, in `lang`. True only when the email went out. */
export async function sendAccessEmail(company: string, email: string, lang: LanguageCode): Promise<boolean> {
  try {
    const { data } = await supabase!.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return false;
    const r = await fetch('/api/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ company, email, lang }),
    });
    return r.ok && (await r.json().catch(() => ({})))?.success === true;
  } catch {
    return false;
  }
}

/** Built from the current address, so links follow the app to any domain it's served from. */
export const siteLink = (slug: string) => `${window.location.origin}${window.location.pathname}#/${slug}`;
/** A link as people read it on screen: no "https://", which only makes it longer (bergeronmaps.com/app/#/harbor-hotel). */
export const shortLink = (url: string) => url.replace(/^https?:\/\//, '');
export const cleanSlug = (v: string) =>
  v
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
/** Higher means more access: employee, site manager, regional manager or account lead. */
export const rank = (role: Role, ids: string[] | null) =>
  role === 'owner' ? 3 : role === 'employee' ? 0 : ids === null ? 2 : 1;

/** A new grant for someone who already has access: what to send, and whether it takes anything away. */
export function plannedAccess(existing: Pick<Member, 'role' | 'facility_ids'>, role: Role, scope: string[] | null) {
  // Same kind of access at another site adds that site rather than swapping it.
  const ids =
    existing.role === role && existing.facility_ids !== null && scope !== null
      ? [...new Set([...existing.facility_ids, ...scope])]
      : scope;
  const lost =
    existing.facility_ids === null
      ? ids !== null
      : ids !== null && existing.facility_ids.some((id) => !ids.includes(id));
  const same =
    existing.role === role &&
    (ids === null
      ? existing.facility_ids === null
      : existing.facility_ids !== null && ids.length === existing.facility_ids.length && !lost);
  return { ids, same, takesAway: lost || rank(role, ids) < rank(existing.role, existing.facility_ids) };
}

export function describe(m: Member, sites: Site[]): string {
  if (m.role === 'owner') return tr('Account lead (all sites)');
  if (m.role === 'manager' && m.facility_ids === null) return tr('Regional manager (all sites)');
  // A site manager only sees their own sites; others the person has are counted, not named.
  const known = (m.facility_ids ?? [])
    .map((id) => sites.find((s) => s.id === id)?.name)
    .filter((n): n is string => !!n);
  const others = (m.facility_ids?.length ?? 0) - known.length;
  const where =
    m.facility_ids === null
      ? tr('all sites')
      : [...known, ...(others ? [tn(others, '{n} other site', '{n} other sites')] : [])].join(', ');
  return m.role === 'manager' ? tr('Site manager, {where}', { where }) : tr('Employee, {where}', { where });
}

/** A link that opens the app in `lang` (?lang= goes before the #/route). English needs nothing. */
export function langLink(href: string, lang: LanguageCode): string {
  if (lang === 'en') return href;
  const [base, route] = href.split(/#(.*)/s);
  return `${base}${base.includes('?') ? '&' : '?'}lang=${encodeURIComponent(lang)}${route !== undefined ? `#${route}` : ''}`;
}

/** The message a manager can copy for someone just given access: the same words as the access email. */
export function inviteText(o: {
  lang: LanguageCode;
  role: Role;
  ids: string[] | null;
  sites: Site[];
  companyName: string;
  who: string;
}): string {
  const site = o.ids?.length === 1 ? o.sites.find((x) => x.id === o.ids![0]) : undefined;
  const kind = o.role === 'employee' ? 'view' : o.ids === null ? 'manageAll' : 'manage';
  const href = langLink(site ? siteLink(site.slug) : window.location.origin + window.location.pathname, o.lang);
  return accessText(EMAILS[o.lang], kind, site?.name ?? o.companyName, href, o.who);
}

/** A map row as the Sites & people page reads it: is it public, and is it live (published)? */
export interface PublicMapRow {
  id: string;
  facility_id: string;
  is_public: boolean;
  published_maps: unknown;
}
/** Each site with a public live map, to that map's id: the public link names the map (PublicSitePage.tsx). */
export const publicMapBySite = (rows: PublicMapRow[]) =>
  new Map(rows.filter((r) => r.is_public && r.published_maps).map((r) => [r.facility_id, r.id] as const));
