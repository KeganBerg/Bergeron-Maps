import { byName } from './adminAccounts';

/**
 * The account menu's company switcher. With a handful of companies it lists them all, A to Z.
 * With more (Bergeron Maps admins, test accounts, regional people) it shows the ones this
 * device opens most, plus a search box over every company, so the menu stays short.
 */
export const SWITCH_LIST_ALL_UP_TO = 5;
export const MOST_USED_SHOWN = 3;

interface Named {
  companyId: string;
  companyName: string;
}

/** How many times this device opened each company, by company id. */
export type CompanyUses = Record<string, number>;

/** The companies to show before any search: all of them, or the most used (always with the current one). */
export function quickCompanies<T extends Named>(list: T[], uses: CompanyUses, currentId?: string): T[] {
  const az = [...list].sort((a, b) => byName(a.companyName, b.companyName));
  if (list.length <= SWITCH_LIST_ALL_UP_TO) return az;
  const top = [...az].sort((a, b) => (uses[b.companyId] ?? 0) - (uses[a.companyId] ?? 0)).slice(0, MOST_USED_SHOWN);
  const current = list.find((m) => m.companyId === currentId);
  if (current && !top.includes(current)) top[top.length - 1] = current;
  return top;
}

/** Companies whose name contains every word typed, A to Z. */
export function searchCompanies<T extends Named>(list: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .filter((m) => words.every((w) => m.companyName.toLowerCase().includes(w)))
    .sort((a, b) => byName(a.companyName, b.companyName));
}

/** One more open of a company, for the most-used list. */
export function countUse(uses: CompanyUses, companyId: string): CompanyUses {
  return { ...uses, [companyId]: (uses[companyId] ?? 0) + 1 };
}
