import { describe, expect, it } from 'vitest';
import type { AdminCompany } from './adminAccounts';
import { moveSelection, switcherItems } from './quickSwitch';

const co = (id: string, name: string, sites: string[] = []): AdminCompany => ({
  id,
  name,
  created_at: '2026-11-01T00:00:00Z',
  sites: sites.map((s, i) => ({
    id: `${id}s${i}`,
    name: s,
    slug: s.toLowerCase(),
    address: null,
    maps: 0,
    published: 0,
  })),
  people: [],
});
const list = [co('b', 'Bayside Garages', ['Harbor Deck']), co('h', 'Harbor Parking'), co('a', 'Avenue Lots')];

describe('Ctrl K switcher', () => {
  it('lists the companies A to Z, then Set up a company, before anything is typed', () => {
    const items = switcherItems('', list, []);
    expect(items.map((i) => (i.kind === 'hit' ? i.hit.company.name : 'setup'))).toEqual([
      'Avenue Lots',
      'Bayside Garages',
      'Harbor Parking',
      'setup',
    ]);
  });

  it('finds companies before sites, and offers setup only when the words ask for it', () => {
    const items = switcherItems('harb', list, []);
    expect(items.map((i) => i.key)).toEqual(['ch', 'sbs0']);
    expect(switcherItems('set up', list, []).map((i) => i.key)).toEqual(['setup']);
    expect(switcherItems('new company', list, []).at(-1)?.key).toBe('setup');
  });

  it('moves the selection round at either end', () => {
    expect(moveSelection(0, 3, -1)).toBe(2);
    expect(moveSelection(2, 3, 1)).toBe(0);
    expect(moveSelection(0, 0, 1)).toBe(0);
  });
});
