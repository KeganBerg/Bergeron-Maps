import { describe, expect, it } from 'vitest';
import { openMapChoices, siteReview } from './siteReview';

const maps = [
  { name: 'Garage', facility_id: 's1', deleted_at: null },
  { name: 'Old', facility_id: 's1', deleted_at: '2026-11-01' },
  { name: 'Other site map', facility_id: 's2', deleted_at: null },
];

describe('siteReview', () => {
  it('lists the site’s own maps, leaving out deleted ones and other sites', () => {
    expect(siteReview({ id: 's1', published: 1 }, maps).mapNames).toEqual(['Garage']);
  });
  it('flags a site with two live maps only', () => {
    expect(siteReview({ id: 's1', published: 1 }, maps).flag).toBeNull();
    expect(siteReview({ id: 's1', published: 2 }, maps).flag).toMatch(/same location/);
  });
});

describe('openMapChoices', () => {
  const map = (id: string, name: string, facility_id = 's1', deleted_at: string | null = null) => ({
    id,
    name,
    facility_id,
    deleted_at,
  });

  it('offers one "Open map" for a site with one map', () => {
    expect(openMapChoices('s1', [map('a', 'Garage'), map('b', 'Other', 's2')])).toEqual([
      { mapId: 'a', label: 'Open map' },
    ]);
  });

  it('names each map, A to Z, when a site has several, and skips deleted ones', () => {
    expect(
      openMapChoices('s1', [map('a', 'Level 2'), map('b', 'Level 10'), map('c', 'Old', 's1', '2026-11-01')]),
    ).toEqual([
      { mapId: 'a', label: 'Open Level 2' },
      { mapId: 'b', label: 'Open Level 10' },
    ]);
  });

  it('offers nothing for a site with no maps', () => {
    expect(openMapChoices('s1', [])).toEqual([]);
  });
});
