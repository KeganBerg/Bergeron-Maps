import { describe, expect, it } from 'vitest';
import {
  sortCompanies,
  type CompanyOrder,
  accessText,
  accountTotals,
  adminPane,
  companySummary,
  describeHit,
  hitTitle,
  mapState,
  searchAccounts,
  type AdminCompany,
  type AdminMap,
} from './adminAccounts';

const site = (id: string, name: string, maps = 0) => ({
  id,
  name,
  slug: name.toLowerCase().replace(/ /g, '-'),
  address: null,
  maps,
  published: 0,
});
const A: AdminCompany = {
  id: 'a',
  name: 'Company',
  created_at: '2026-11-01T00:00:00Z',
  sites: [site('s1', 'Site Name', 2), site('s2', 'North Garage', 1)],
  people: [
    { email: 'lead@company.com', role: 'owner', facility_ids: null, pending: false, last_sign_in: null },
    { email: 'sam@company.com', role: 'manager', facility_ids: ['s2'], pending: true, last_sign_in: null },
  ],
};
const B: AdminCompany = {
  id: 'b',
  name: 'Other Company',
  created_at: '2026-11-02T00:00:00Z',
  sites: [site('s3', 'Lot')],
  people: [],
};
const map = (over: Partial<AdminMap>): AdminMap => ({
  id: 'abcdef12-0000',
  name: 'Main lot',
  company_id: 'a',
  facility_id: 's1',
  updated_at: '2026-11-03T00:00:00Z',
  deleted_at: null,
  revision: 2,
  published_maps: null,
  ...over,
});

describe('searchAccounts', () => {
  it('finds companies, sites (by name or link) and maps, never people by email', () => {
    expect(searchAccounts('company', [A, B], []).map((h) => h.key)).toEqual(['ca', 'cb']);
    expect(searchAccounts('lead@', [A, B], [])).toEqual([]);
    expect(searchAccounts('north-garage', [A, B], []).map((h) => h.kind)).toEqual(['site']);
    expect(searchAccounts('main', [A, B], [map({})])[0]).toMatchObject({ kind: 'map', site: { name: 'Site Name' } });
  });
  it('matches a map id only from six characters, so short queries stay readable', () => {
    expect(searchAccounts('abcde', [A], [map({ name: 'X' })])).toEqual([]);
    expect(searchAccounts('abcdef', [A], [map({ name: 'X' })])).toHaveLength(1);
  });
  it('ignores case, accents, curly quotes and extra spaces', () => {
    const cafe = { ...B, id: 'c', name: 'Café Joe’s', sites: [], people: [] };
    expect(searchAccounts('  CAFE  ', [cafe], []).map((h) => h.key)).toEqual(['cc']);
    expect(searchAccounts("joe's", [cafe], []).map((h) => h.key)).toEqual(['cc']);
    expect(searchAccounts('   ', [A, B], [map({})])).toEqual([]);
  });
  it('needs every word, and lets the extra words name the company or site around a hit', () => {
    expect(searchAccounts('north company', [A, B], []).map((h) => h.key)).toEqual(['ss2']);
    expect(searchAccounts('company north', [A, B], []).map((h) => h.key)).toEqual(['ss2']);
    expect(searchAccounts('other lot', [A, B], []).map((h) => h.key)).toEqual(['ss3']);
    expect(searchAccounts('site name main', [A, B], [map({})]).map((h) => h.key)).toEqual(['mabcdef12-0000']);
    expect(searchAccounts('north lot', [A, B], [])).toEqual([]);
  });
  it('does not list every site of a company found by name alone', () => {
    expect(searchAccounts('other', [A, B], []).map((h) => h.kind)).toEqual(['company']);
  });
  it('finds a site by its address and says the address under it', () => {
    const withAddress = { ...A, sites: [{ ...A.sites[0], address: '500 Banyan Blvd, West Palm Beach' }] };
    const [hit] = searchAccounts('west palm', [withAddress], []);
    expect(hit).toMatchObject({ kind: 'site', site: { id: 's1' } });
    expect(describeHit(hit)).toBe('Company, 500 Banyan Blvd, West Palm Beach, 2 maps');
  });
  it('puts names that start with the query first, then A to Z', () => {
    const sites = [
      site('x1', 'Zeta garage'),
      site('x2', 'Garage B'),
      site('x3', 'Alpha garage'),
      site('x4', 'Garage a'),
    ];
    const c = { ...B, sites };
    expect(searchAccounts('garage', [c], []).map((h) => hitTitle(h))).toEqual([
      'Garage a',
      'Garage B',
      'Alpha garage',
      'Zeta garage',
    ]);
  });
  it('skips maps of companies that are gone', () => {
    expect(searchAccounts('main', [B], [map({})])).toEqual([]);
  });
});

describe('labels', () => {
  it('describes access and publish state in plain words', () => {
    expect(accessText(A.people[0], A.sites)).toBe('Account lead, all sites');
    expect(accessText(A.people[1], A.sites)).toBe('Site manager, North Garage');
    expect(mapState(map({}))).toBe('Draft, not published');
    expect(mapState(map({ published_maps: { revision: 2 } }))).toBe('Published');
    expect(mapState(map({ published_maps: { revision: 1 } }))).toBe('Unpublished changes');
    expect(mapState(map({ deleted_at: '2026-11-04T00:00:00Z' }))).toBe('In Recently deleted');
    expect(companySummary(A)).toBe('2 sites, 2 people');
    expect(companySummary(B)).toBe('1 site, 0 people');
  });
  it('adds up every company', () => {
    expect(accountTotals([A, B])).toEqual({ companies: 2, sites: 3, people: 2, maps: 3 });
  });
});

describe('adminPane', () => {
  const q = (s: string) => new URLSearchParams(s);
  it('opens the company or tool the link names', () => {
    expect(adminPane([A, B], q('company=b'))).toMatchObject({ kind: 'company', company: { id: 'b' }, chosen: true });
    expect(adminPane([A, B], q('tool=backups'))).toEqual({ kind: 'tool', tool: 'backups', chosen: true });
  });
  it('falls back to the first company, or to setup when there are none', () => {
    expect(adminPane([A, B], q('company=gone'))).toMatchObject({
      kind: 'company',
      company: { id: 'a' },
      chosen: false,
    });
    expect(adminPane([A, B], q('tool=nonsense'))).toMatchObject({ kind: 'company', chosen: false });
    expect(adminPane([], q(''))).toEqual({ kind: 'tool', tool: 'setup', chosen: false });
  });
});

describe('search hit text', () => {
  it('names the hit and says where it is', () => {
    const [company] = searchAccounts('company', [A], []);
    expect([hitTitle(company), describeHit(company)]).toEqual(['Company', '2 sites, 2 people']);
    const [north] = searchAccounts('north', [A], []);
    expect([hitTitle(north), describeHit(north)]).toEqual(['North Garage', 'Company, 1 map']);
    const [m] = searchAccounts('main', [A], [map({})]);
    expect(hitTitle(m)).toBe('Main lot');
    expect(describeHit(m)).toMatch(/^Company, Site Name, Draft, not published, edited /);
  });
});

describe('company order on All accounts', () => {
  const list = [
    { name: 'harbor Parking', created_at: '2026-11-02T00:00:00Z' },
    { name: 'Company', created_at: '2026-12-01T00:00:00Z' },
    { name: 'Site 10', created_at: '2026-11-20T00:00:00Z' },
    { name: 'Site 2', created_at: '2026-11-25T00:00:00Z' },
    { name: 'Company', created_at: '2026-11-30T00:00:00Z' },
  ];
  const names = (order: CompanyOrder) =>
    sortCompanies(list, order).map((c) => `${c.name} ${c.created_at.slice(5, 10)}`);

  it('sorts A to Z ignoring case, with numbers in counting order', () => {
    expect(names('az')).toEqual([
      'Company 12-01',
      'Company 11-30',
      'harbor Parking 11-02',
      'Site 2 11-25',
      'Site 10 11-20',
    ]);
    expect(names('za')[0]).toBe('Site 10 11-20');
  });

  it('sorts by when the company was opened', () => {
    expect(names('newest')[0]).toBe('Company 12-01');
    expect(names('oldest')[0]).toBe('harbor Parking 11-02');
  });

  it('leaves the original list alone', () => {
    sortCompanies(list, 'za');
    expect(list[0].name).toBe('harbor Parking');
  });
});

describe('companies an order opened but nobody set up yet', () => {
  it('says so in the companies list', () => {
    const c = {
      id: 'c',
      name: 'Company',
      created_at: '2026-12-01T00:00:00Z',
      people: [],
      sites: [{ id: 's', name: 'First location', slug: 'first-location', address: null, maps: 0, published: 0 }],
    };
    expect(companySummary(c)).toBe('1 site, 0 people, setup not finished');
    expect(companySummary({ ...c, sites: [{ ...c.sites[0], name: 'North Garage', address: '1 Main St' }] })).toBe(
      '1 site, 0 people',
    );
  });
});
