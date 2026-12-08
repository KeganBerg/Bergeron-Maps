import { describe, expect, it } from 'vitest';
import { sectionOf, workspaceSections } from './workspace';

describe('workspace sections', () => {
  it('gives people who edit maps their people and their maps', () => {
    expect(workspaceSections({ editor: true, setupDue: false, isAdmin: false }).map((s) => s.label)).toEqual([
      'Sites & people',
      'Maps',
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
    expect(keys(true)).toEqual(['team', 'maps', 'billing', 'training']);
    expect(keys(false)).toEqual(['team', 'maps', 'training']);
    expect(sectionOf('billing')).toBe('billing');
  });

  it('adds Branding after Billing for a white-label account lead', () => {
    expect(
      workspaceSections({ editor: true, setupDue: false, billing: true, branding: true, isAdmin: false }).map(
        (s) => s.key,
      ),
    ).toEqual(['team', 'maps', 'billing', 'branding', 'training']);
    expect(sectionOf('branding')).toBe('branding');
  });

  it('runs All accounts, Sites & people, Maps, Billing for an admin who leads a company', () => {
    expect(
      workspaceSections({ editor: true, setupDue: false, billing: true, isAdmin: true }).map((s) => s.label),
    ).toEqual(['All accounts', 'Support tickets', 'Sites & people', 'Maps', 'Billing', 'Training']);
    expect(workspaceSections({ editor: true, setupDue: true, isAdmin: false }).map((s) => s.label)).toEqual([
      'Company setup',
      'Sites & people',
      'Training',
    ]);
  });

  it('adds All accounts and Support tickets for Bergeron Maps admins only', () => {
    expect(workspaceSections({ editor: false, setupDue: false, isAdmin: true }).map((s) => s.key)).toEqual([
      'admin',
      'support',
      'training',
    ]);
    expect(workspaceSections({ editor: true, setupDue: false, isAdmin: false }).map((s) => s.key)).not.toContain(
      'support',
    );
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
    expect(sectionOf('support')).toBe('support');
    expect(sectionOf(undefined)).toBe('maps');
  });
});
