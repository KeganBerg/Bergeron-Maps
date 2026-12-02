import { describe, expect, it } from 'vitest';
import { sectionOf, workspaceSections } from './workspace';

describe('workspace sections', () => {
  it('gives people who edit maps their maps and their people', () => {
    expect(workspaceSections({ editor: true, setupDue: false, isAdmin: false }).map((s) => s.label)).toEqual([
      'Maps',
      'Sites & people',
      'Training',
    ]);
  });

  it('starts a new paid company on Company setup', () => {
    expect(workspaceSections({ editor: true, setupDue: true, isAdmin: false })[0]).toMatchObject({
      to: '/',
      label: 'Company setup',
    });
  });

  it('adds Billing for the account lead once payments are live', () => {
    const keys = (billing: boolean) =>
      workspaceSections({ editor: true, setupDue: false, billing, isAdmin: false }).map((s) => s.key);
    expect(keys(true)).toEqual(['maps', 'team', 'billing', 'training']);
    expect(keys(false)).toEqual(['maps', 'team', 'training']);
    expect(sectionOf('billing')).toBe('billing');
  });

  it('adds All accounts for Bergeron Maps admins only', () => {
    expect(workspaceSections({ editor: false, setupDue: false, isAdmin: true }).map((s) => s.key)).toEqual([
      'admin',
      'training',
    ]);
    expect(workspaceSections({ editor: false, setupDue: false, isAdmin: false })).toEqual([]);
  });

  it('puts Training at the foot of the side bar, for people who build maps and admins only', () => {
    const t = workspaceSections({ editor: true, setupDue: false, isAdmin: false }).find((s) => s.key === 'training');
    expect(t).toMatchObject({ to: '/training', foot: true });
  });

  it('keeps Maps lit while a map is open in the editor', () => {
    expect(sectionOf('edit')).toBe('maps');
    expect(sectionOf('team')).toBe('team');
    expect(sectionOf('admin')).toBe('admin');
    expect(sectionOf('training')).toBe('training');
    expect(sectionOf(undefined)).toBe('maps');
  });
});
