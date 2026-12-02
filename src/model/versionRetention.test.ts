import { describe, expect, it } from 'vitest';
import { versionExpired } from './versionRetention';

const now = Date.parse('2026-12-02T12:00:00Z');
const daysAgo = (d: number) => new Date(now - d * 24 * 60 * 60 * 1000).toISOString();

describe('versionExpired', () => {
  it('drops autosaves after 30 days', () => {
    expect(versionExpired({ reason: 'auto', createdAt: daysAgo(29) }, now)).toBe(false);
    expect(versionExpired({ reason: 'auto', createdAt: daysAgo(31) }, now)).toBe(true);
  });

  it('drops publish, restore and conflict copies after 90 days', () => {
    for (const reason of ['publish', 'before-restore', 'conflict'] as const) {
      expect(versionExpired({ reason, createdAt: daysAgo(89) }, now)).toBe(false);
      expect(versionExpired({ reason, createdAt: daysAgo(91) }, now)).toBe(true);
    }
  });

  it('keeps named versions forever', () => {
    expect(versionExpired({ reason: 'manual', createdAt: daysAgo(5000) }, now)).toBe(false);
  });
});
