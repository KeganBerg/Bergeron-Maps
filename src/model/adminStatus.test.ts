import { describe, expect, it } from 'vitest';
import type { AdminCompany, AdminSite } from './adminAccounts';
import { companyFacts, companyStatus, companyTodos, filterCompanies, lastActiveText } from './adminStatus';
import { FIRST_SITE_NAME } from './gettingStarted';

const site = (over: Partial<AdminSite>): AdminSite => ({
  id: 's1',
  name: 'Main Lot',
  slug: 'main-lot',
  address: '40 Harbor Rd',
  maps: 1,
  published: 1,
  ...over,
});
const lead = {
  email: 'lead@x.com',
  role: 'owner' as const,
  facility_ids: null,
  pending: false,
  last_sign_in: '2026-11-30T15:00:00Z',
};
const company = (over: Partial<AdminCompany>): AdminCompany => ({
  id: 'c1',
  name: 'Harbor Parking',
  created_at: '2026-11-01T00:00:00Z',
  max_sites: 1,
  sites: [site({})],
  people: [lead],
  ...over,
});

describe('company status on All accounts', () => {
  it('calls a company with every site addressed and live, and a lead, Live', () => {
    expect(companyTodos(company({}))).toEqual([]);
    expect(companyStatus(company({}))).toEqual({ label: 'Live', tone: 'ok' });
  });

  it('shows only Setup not finished while the account lead hasn’t done Company setup', () => {
    const c = company({ sites: [site({ name: FIRST_SITE_NAME, address: null, published: 0, maps: 0 })], max_sites: 3 });
    expect(companyTodos(c).map((t) => t.key)).toEqual(['setup']);
    expect(companyStatus(c)).toEqual({ label: 'Setup not finished', tone: 'attention' });
  });

  it('lists missing addresses, sites with no live map, unused contracted sites, requests and a missing lead, in that order', () => {
    const c = company({
      max_sites: 4,
      sites: [site({}), site({ id: 's2', name: 'Second Garage', address: null, published: 0, maps: 1 })],
      people: [],
      requests: [{ id: 'r', email: 'm@x.com', facility_id: 's2', note: null, created_at: '' }],
    });
    expect(companyTodos(c).map((t) => t.title)).toEqual([
      'Second Garage has no address',
      'Second Garage has no live map',
      '2 contracted sites not created yet',
      '1 manager request waiting',
      'No account lead',
    ]);
    expect(companyTodos(company({ sites: [site({ published: 0 })] }))[0]).toMatchObject({
      title: 'Main Lot has no live map',
      detail: expect.stringMatching(/has a draft/),
    });
    expect(companyStatus(c).label).toBe('Site needs an address');
  });

  it('warns when a company’s picture space is almost full, and says when it is full', () => {
    const MB = 1024 * 1024;
    const space = (used: number) => company({ picture_space: { usedBytes: used * MB, limitBytes: 100 * MB } });
    expect(companyTodos(space(50))).toEqual([]);
    expect(companyTodos(space(92))[0]).toMatchObject({
      status: 'Picture space low',
      title: 'Picture space is almost full',
      detail: expect.stringMatching(/^Map pictures use 92 MB of 100 MB\./),
    });
    expect(companyStatus(space(100)).label).toBe('Picture space full');
  });

  it('names a problem once for every site that has it, instead of repeating the same sentence', () => {
    const c = company({
      sites: [
        site({ name: 'North Lot', address: null, published: 0, maps: 0 }),
        site({ id: 's2', name: 'South Lot', address: null, published: 0, maps: 0 }),
        site({ id: 's3', name: 'East Lot', address: null, published: 0, maps: 0 }),
      ],
    });
    const todos = companyTodos(c);
    expect(todos.map((t) => t.title)).toEqual(['3 sites have no address', '3 sites have no live map']);
    expect(todos[0].detail).toMatch(/^North Lot, South Lot and East Lot\. Each address/);
    expect(new Set(todos.map((t) => t.detail)).size).toBe(todos.length);
    expect(companyStatus(c).label).toBe('Sites need an address');
  });

  it('sums up a row: sites against the contract, people, live maps and the latest sign-in', () => {
    const c = company({
      max_sites: 3,
      sites: [site({}), site({ id: 's2', published: 1 })],
      people: [lead, { ...lead, email: 'b@x.com', role: 'manager', last_sign_in: '2026-12-01T09:00:00Z' }],
    });
    expect(companyFacts(c)).toEqual({ sites: '2 of 3', people: 2, liveMaps: 2, lastActive: '2026-12-01T09:00:00Z' });
    expect(companyFacts(company({ max_sites: null })).sites).toBe('1');
    expect(companyFacts(company({ people: [] })).lastActive).toBeNull();
  });

  it('filters to the companies that need something, or only unfinished setups', () => {
    const live = company({ id: 'a' });
    const setup = company({ id: 'b', sites: [site({ name: FIRST_SITE_NAME, address: null })] });
    const noMap = company({ id: 'c', sites: [site({ published: 0 })] });
    expect(filterCompanies([live, setup, noMap], 'all')).toHaveLength(3);
    expect(filterCompanies([live, setup, noMap], 'attention').map((c) => c.id)).toEqual(['b', 'c']);
    expect(filterCompanies([live, setup, noMap], 'setup').map((c) => c.id)).toEqual(['b']);
  });

  it('says when a company was last active in plain words', () => {
    const now = new Date(2026, 11, 2, 12);
    expect(lastActiveText(null, now)).toBe('Never');
    expect(lastActiveText(new Date(2026, 11, 2, 8).toISOString(), now)).toBe('Today');
    expect(lastActiveText(new Date(2026, 11, 1, 8).toISOString(), now)).toBe('Yesterday');
    expect(lastActiveText(new Date(2026, 10, 20, 8).toISOString(), now)).toBe('Nov 20');
    expect(lastActiveText(new Date(2025, 10, 20, 8).toISOString(), now)).toBe('Nov 20, 2025');
  });
});
