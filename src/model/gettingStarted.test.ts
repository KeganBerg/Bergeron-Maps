import { describe, expect, it } from 'vitest';
import { FIRST_SITE_NAME, gettingStartedSteps, mapToOpen, showGettingStarted } from './gettingStarted';

const fresh = { sites: [FIRST_SITE_NAME], maps: [], signPrinted: false, people: 1 };

describe('getting started', () => {
  it('starts with nothing done for a fresh paid account', () => {
    const steps = gettingStartedSteps(fresh);
    expect(steps.map((s) => s.key)).toEqual(['name', 'map', 'publish', 'sign', 'team']);
    expect(steps.every((s) => !s.done)).toBe(true);
    expect(showGettingStarted(steps, false)).toBe(true);
  });

  it('ticks steps off as the account lead works', () => {
    const steps = gettingStartedSteps({ ...fresh, sites: ['North Garage'], maps: [{ publishedAt: null }] });
    expect(steps.map((s) => s.done)).toEqual([true, true, false, false, false]);
  });

  it('stays after the map is live until signs are printed and someone else has access', () => {
    const live = { ...fresh, sites: ['North Garage'], maps: [{ publishedAt: '2026-11-24T00:00:00Z' }] };
    expect(showGettingStarted(gettingStartedSteps(live), false)).toBe(true);
    expect(showGettingStarted(gettingStartedSteps({ ...live, signPrinted: true }), false)).toBe(true);
    expect(showGettingStarted(gettingStartedSteps({ ...live, signPrinted: true, people: 2 }), false)).toBe(false);
  });

  it('keeps the team step open while the count is loading', () => {
    expect(gettingStartedSteps({ ...fresh, people: null }).find((s) => s.key === 'team')?.done).toBe(false);
  });

  it('goes away when hidden', () => {
    expect(showGettingStarted(gettingStartedSteps(fresh), true)).toBe(false);
  });

  it('opens the live map for signs, or the first draft when none is live', () => {
    const draft = { id: 'a', publishedAt: null };
    const live = { id: 'b', publishedAt: '2026-11-24T00:00:00Z' };
    expect(mapToOpen([draft, live])).toBe(live);
    expect(mapToOpen([draft])).toBe(draft);
    expect(mapToOpen([])).toBeUndefined();
  });
});
