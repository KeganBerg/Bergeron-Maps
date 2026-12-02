import { describe, expect, it } from 'vitest';
import { countUse, quickCompanies, searchCompanies } from './companySwitch';

const co = (name: string) => ({ companyId: name.toLowerCase().replace(/\s+/g, '-'), companyName: name });
const few = ['Harbor Parking', 'Airport Garage', 'Test Company 1'].map(co);
const many = [
  'Harbor Parking',
  'Airport Garage',
  'Test Company 1',
  'City Lots',
  'Beach Deck',
  'Mall Garage',
  'Uptown',
].map(co);
const names = (l: { companyName: string }[]) => l.map((m) => m.companyName);

describe('company switcher', () => {
  it('lists a handful of companies A to Z', () => {
    expect(names(quickCompanies(few, {}))).toEqual(['Airport Garage', 'Harbor Parking', 'Test Company 1']);
  });

  it('shows only the three most used when there are many', () => {
    const uses = { uptown: 9, 'city-lots': 4, 'beach-deck': 2, 'airport-garage': 1 };
    expect(names(quickCompanies(many, uses, 'uptown'))).toEqual(['Uptown', 'City Lots', 'Beach Deck']);
  });

  it('always includes the company that is open', () => {
    const uses = { uptown: 9, 'city-lots': 4, 'beach-deck': 2 };
    expect(names(quickCompanies(many, uses, 'mall-garage'))).toEqual(['Uptown', 'City Lots', 'Mall Garage']);
  });

  it('with no history yet, starts A to Z', () => {
    expect(names(quickCompanies(many, {}))).toEqual(['Airport Garage', 'Beach Deck', 'City Lots']);
  });

  it('searches every company by any part of its name', () => {
    expect(names(searchCompanies(many, 'garage'))).toEqual(['Airport Garage', 'Mall Garage']);
    expect(names(searchCompanies(many, 'test 1'))).toEqual(['Test Company 1']);
    expect(searchCompanies(many, 'nothing')).toEqual([]);
  });

  it('counts each open', () => {
    expect(countUse(countUse({}, 'uptown'), 'uptown')).toEqual({ uptown: 2 });
  });
});
