/**
 * The Ctrl K switcher's list (cloud/QuickSwitcher.tsx): jump to any company, site or map, or start
 * setting up a company, from any page. Admins only, since it searches every account.
 */
import { fold, searchAccounts, sortCompanies, type AdminCompany, type AdminMap, type Hit } from './adminAccounts';

export type SwitchItem = { kind: 'hit'; key: string; hit: Hit } | { kind: 'setup'; key: 'setup' };

/** How many rows the switcher shows; more of the name narrows it down. */
export const SWITCH_ROWS = 8;
const SETUP_WORDS = 'set up a new company add create';

/**
 * Matches first (companies, then sites, then maps), then the Set up a company action when the
 * words fit it. With nothing typed: the companies A to Z, and the action last.
 */
export function switcherItems(query: string, companies: AdminCompany[], maps: AdminMap[]): SwitchItem[] {
  const q = fold(query.trim());
  const setup: SwitchItem = { kind: 'setup', key: 'setup' };
  if (!q)
    return [
      ...sortCompanies(companies, 'az')
        .slice(0, SWITCH_ROWS - 1)
        .map(
          (company): SwitchItem => ({
            kind: 'hit',
            key: `c${company.id}`,
            hit: { kind: 'company', key: `c${company.id}`, company },
          }),
        ),
      setup,
    ];
  const hits = searchAccounts(query, companies, maps).slice(0, SWITCH_ROWS);
  const wantsSetup = q.split(/\s+/).every((w) => SETUP_WORDS.includes(w));
  return [...hits.map((hit): SwitchItem => ({ kind: 'hit', key: hit.key, hit })), ...(wantsSetup ? [setup] : [])];
}

/** The next row with Up or Down, wrapping round at either end. */
export function moveSelection(index: number, count: number, step: 1 | -1): number {
  if (!count) return 0;
  return (index + step + count) % count;
}
