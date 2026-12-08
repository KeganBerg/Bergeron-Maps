import { tn, tr } from '../i18n/appText';
import { appDate } from '../i18n/dates';
import { msg } from '../i18n/msg';
/**
 * What All accounts says about each company at a glance: its status in the table, the facts in
 * its row, and the To do list in its side panel. Everything here comes from the admin_overview
 * data the page already loads, so it needs no extra database work.
 */
import type { AdminCompany } from './adminAccounts';
import { needsSetup } from './companySetup';
import { isFull, nearlyFull, pictureSpaceLine } from './pictureSpace';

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

/** "A", "A and B", "A, B and C". */
const nameList = (names: string[]) =>
  names.length < 2
    ? names.join('')
    : tr('{names} and {last}', { names: names.slice(0, -1).join(', '), last: names[names.length - 1] });

/** The To do list, most pressing first: setup, then sites, then people. */
export function companyTodos(c: AdminCompany): CompanyTodo[] {
  const todos: CompanyTodo[] = [];
  // A company opened by an order is named and given its first site on Company setup; until then nothing else matters.
  if (needsSetup(c.sites))
    return [
      {
        key: 'setup',
        status: tr('Setup not finished'),
        title: tr('The account lead hasn’t finished Company setup'),
        detail: tr('They name the company and its first site when they first sign in.'),
      },
    ];
  // One line for every site missing an address and one for every site with no live map, so the
  // list names each problem once instead of repeating the same sentence under each site.
  const noAddress = c.sites.filter((s) => !s.address);
  if (noAddress.length === 1)
    todos.push({
      key: 'address',
      status: tr('Site needs an address'),
      title: tr('{name} has no address', { name: noAddress[0].name }),
      detail: tr('The address is set once and locked, so a paid site stays one place.'),
    });
  else if (noAddress.length > 1)
    todos.push({
      key: 'address',
      status: tr('Sites need an address'),
      title: tr('{n} sites have no address', { n: noAddress.length }),
      detail: tr('{sites}. Each address is set once and locked, so a paid site stays one place.', {
        sites: nameList(noAddress.map((s) => s.name)),
      }),
    });
  const noLive = c.sites.filter((s) => !s.published);
  if (noLive.length === 1)
    todos.push({
      key: 'live',
      status: tr('No map published'),
      title: tr('{name} has no live map', { name: noLive[0].name }),
      detail: noLive[0].maps
        ? tr('It has a draft. Staff see nothing until a map is published.')
        : tr('No map has been started here.'),
    });
  else if (noLive.length > 1)
    todos.push({
      key: 'live',
      status: tr('No maps published'),
      title: tr('{n} sites have no live map', { n: noLive.length }),
      detail: tr('{sites}. Staff see nothing until a map is published.', {
        sites: nameList(noLive.map((s) => s.name)),
      }),
    });
  const unused = c.max_sites != null ? c.max_sites - c.sites.length : 0;
  if (unused > 0)
    todos.push({
      key: 'unused-sites',
      status: tr('Sites not created'),
      title: tn(unused, '{n} contracted site not created yet', '{n} contracted sites not created yet'),
      detail: tr('They have {max} in their contract and use {used}.', { max: c.max_sites ?? 0, used: c.sites.length }),
    });
  const requests = c.requests?.length ?? 0;
  if (requests)
    todos.push({
      key: 'requests',
      status: tr('Requests waiting'),
      title: tn(requests, '{n} manager request waiting', '{n} manager requests waiting'),
      detail: tr('Someone asked to manage a site. Approve or decline it below.'),
    });
  if (c.picture_space && nearlyFull(c.picture_space))
    todos.push({
      key: 'picture-space',
      status: isFull(c.picture_space) ? tr('Picture space full') : tr('Picture space low'),
      title: isFull(c.picture_space) ? tr('Picture space is full') : tr('Picture space is almost full'),
      detail: tr('{used} New pictures are refused once it is full. Use Change above to give them more.', {
        used: pictureSpaceLine(c.picture_space),
      }),
    });
  if (!c.people.some((p) => p.role === 'owner'))
    todos.push({
      key: 'no-lead',
      status: tr('No account lead'),
      title: tr('No account lead'),
      detail: tr('Nobody can manage billing or invite people. Add one under People.'),
    });
  return todos;
}

export type StatusTone = 'ok' | 'attention';

/** The one status tag in a company's row: its most pressing To do item, or Live. */
export function companyStatus(c: AdminCompany): { label: string; tone: StatusTone } {
  const first = companyTodos(c)[0];
  return first ? { label: first.status, tone: 'attention' } : { label: tr('Live'), tone: 'ok' };
}

/** The facts in a company's row of the table. */
export function companyFacts(c: AdminCompany) {
  const signIns = c.people.map((p) => p.last_sign_in).filter((t): t is string => !!t);
  return {
    /** "2 of 3" against the contract, or just the count when there is no limit. */
    sites:
      c.max_sites != null ? tr('{used} of {max}', { used: c.sites.length, max: c.max_sites }) : `${c.sites.length}`,
    people: c.people.length,
    liveMaps: c.sites.reduce((n, s) => n + s.published, 0),
    /** ISO time anyone in the company last signed in, or null when nobody has yet. */
    lastActive: signIns.length ? signIns.reduce((a, b) => (a > b ? a : b)) : null,
  };
}

/** The table's quick filters. */
export type CompanyFilter = 'all' | 'attention' | 'setup';
export const COMPANY_FILTERS: { key: CompanyFilter; label: string }[] = [
  { key: 'all', label: msg('All') },
  { key: 'attention', label: msg('Needs attention') },
  { key: 'setup', label: msg('Setup not finished') },
];

export function filterCompanies<T extends AdminCompany>(list: T[], filter: CompanyFilter): T[] {
  if (filter === 'attention') return list.filter((c) => companyTodos(c).length > 0);
  if (filter === 'setup') return list.filter((c) => needsSetup(c.sites));
  return list;
}

/** "Today", "Yesterday", or a short date, for the Last active column. */
export function lastActiveText(iso: string | null, now = new Date()): string {
  if (!iso) return tr('Never');
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return tr('Today');
  if (days === 1) return tr('Yesterday');
  return appDate(d, {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}
