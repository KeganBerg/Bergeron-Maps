import { describe, expect, it } from 'vitest';
import { ACCESS_TEXT, mapAccess } from './mapAccess';

describe('mapAccess', () => {
  it('a draft is for managers only, even if it was public before', () => {
    expect(mapAccess({})).toBe('managers');
    expect(mapAccess({ isPublic: true })).toBe('managers');
  });

  it('a published map is for signed-in staff unless it is public', () => {
    expect(mapAccess({ publishedAt: '2026-12-04T00:00:00Z' })).toBe('staff');
    expect(mapAccess({ publishedAt: '2026-12-04T00:00:00Z', isPublic: false })).toBe('staff');
    expect(mapAccess({ publishedAt: '2026-12-04T00:00:00Z', isPublic: true })).toBe('public');
  });

  it('every label starts with Public or Private', () => {
    for (const { label } of Object.values(ACCESS_TEXT)) expect(label).toMatch(/^(Public|Private): /);
  });
});
