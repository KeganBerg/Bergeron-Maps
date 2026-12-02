import { describe, expect, it } from 'vitest';
import { onlyMap } from './myLocations';

const map = (map_id: string, facility_id: string) => ({ map_id, facility_id });

describe('onlyMap', () => {
  it('opens the map of an employee with one site and one published map', () => {
    expect(onlyMap(['s1'], [map('m1', 's1')])).toBe('m1');
  });

  it('shows the page for several sites, no map yet, or more than one map', () => {
    expect(onlyMap(['s1', 's2'], [map('m1', 's1')])).toBeNull();
    expect(onlyMap(['s1'], [])).toBeNull();
    expect(onlyMap(['s1'], [map('m1', 's1'), map('m2', 's1')])).toBeNull();
    expect(onlyMap([], [])).toBeNull();
  });

  it('ignores maps of sites the person is not in', () => {
    expect(onlyMap(['s1'], [map('m9', 's9')])).toBeNull();
  });
});
