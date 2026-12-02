/**
 * What All accounts says about each company at a glance: its status in the table, the facts in
 * its row, and the To do list in its side panel. Everything here comes from the admin_overview
 * data the page already loads, so it needs no extra database work.
 */
import type { AdminCompany } from './adminAccounts';
import { needsSetup } from './companySetup';

/** One thing a company still needs before it is fully running. */
export interface CompanyTodo {
  /** Stable key for React and tests. */
  key: string;
  /** The short status the table shows when this is the company's most pressing item. */
  status: string;
  /** The line in the side panel's To do list. */
  title: string;
  /** Why it matters, in one sentence. */
  detail: string;
}

/** The To do list, most pressing first: setup, then sites, then people. */
export function companyTodos(c: AdminCompany): CompanyTodo[] {
  const todos: CompanyTodo[] = [];
  // A company opened by an order is named and given its first site on Company setup; until then nothing else matters.
  if (needsSetup(c.sites))
    return [
      {
        key: 'setup',
        status: 'Setup not finished',
        title: 'The account lead hasn’t finished Company setup',
        detail: 'They name the company and its first site when they first sign in.',
      },
    ];
  // One line per site, naming everything it is missing, so a new site doesn't fill the list twice.
  for (const s of c.sites) {
    const noLive = !s.published;
    if (!s.address)
      todos.push({
        key: `site-${s.id}`,
        status: 'Site needs an address',
        title: noLive ? `${s.name} has no address or live map` : `${s.name} has no address`,
        detail: 'The address is set once and locked, so a paid site stays one place.',
      });
    else if (noLive)
      todos.push({
        key: `site-${s.id}`,
        status: 'No map published',
        title: `${s.name} has no live map`,
        detail: s.maps
          ? 'It has a draft. Staff see nothing until a map is published.'
          : 'No map has been started here.',
      });
  }
  const unused = c.max_sites != null ? c.max_sites - c.sites.length : 0;
  if (unused > 0)
    todos.push({
      key: 'unused-sites',
      status: 'Sites not created',
      title: `${unused} contracted ${unused === 1 ? 'site' : 'sites'} not created yet`,
      detail: `They have ${c.max_sites} in their contract and use ${c.sites.length}.`,
    });
  const requests = c.requests?.length ?? 0;
  if (requests)
    todos.push({
      key: 'requests',
      status: 'Requests waiting',
      title: `${requests} manager ${requests === 1 ? 'request' : 'requests'} waiting`,
      detail: 'Someone asked to manage a site. Approve or decline it below.',
    });
  if (!c.people.some((p) => p.role === 'owner'))
    todos.push({
      key: 'no-lead',
      status: 'No account lead',
      title: 'No account lead',
      detail: 'Nobody can manage billing or invite people. Add one under People.',
    });
  return todos;
}

export type StatusTone = 'ok' | 'attention';

/** The one status tag in a company's row: its most pressing To do item, or Live. */
export function companyStatus(c: AdminCompany): { label: string; tone: StatusTone } {
  const first = companyTodos(c)[0];
  return first ? { label: first.status, tone: 'attention' } : { label: 'Live', tone: 'ok' };
}

/** The facts in a company's row of the table. */
export function companyFacts(c: AdminCompany) {
  const signIns = c.people.map((p) => p.last_sign_in).filter((t): t is string => !!t);
  return {
    /** "2 of 3" against the contract, or just the count when there is no limit. */
    sites: c.max_sites != null ? `${c.sites.length} of ${c.max_sites}` : `${c.sites.length}`,
    people: c.people.length,
    liveMaps: c.sites.reduce((n, s) => n + s.published, 0),
    /** ISO time anyone in the company last signed in, or null when nobody has yet. */
    lastActive: signIns.length ? signIns.reduce((a, b) => (a > b ? a : b)) : null,
  };
}

/** The table's quick filters. */
export type CompanyFilter = 'all' | 'attention' | 'setup';
export const COMPANY_FILTERS: { key: CompanyFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'attention', label: 'Needs attention' },
  { key: 'setup', label: 'Setup not finished' },
];

export function filterCompanies<T extends AdminCompany>(list: T[], filter: CompanyFilter): T[] {
  if (filter === 'attention') return list.filter((c) => companyTodos(c).length > 0);
  if (filter === 'setup') return list.filter((c) => needsSetup(c.sites));
  return list;
}

/** "Today", "Yesterday", or a short date, for the Last active column. */
export function lastActiveText(iso: string | null, now = new Date()): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}
