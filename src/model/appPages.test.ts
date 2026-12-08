import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_PAGES, isAppPage } from './appPages';
import { workspaceSections } from './workspace';

describe('app page names', () => {
  it('include every side bar section, so a site can never hide one', () => {
    const sections = workspaceSections({ editor: true, setupDue: false, billing: true, branding: true, isAdmin: true });
    for (const s of sections) {
      const first = s.to.split('/')[1];
      if (first) expect(APP_PAGES.has(first), s.to).toBe(true);
    }
  });

  it('match the names the database refuses as site link names', () => {
    const dir = 'supabase/migrations';
    const newest = readdirSync(dir)
      .sort()
      .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
      .filter((sql) => sql.includes('facilities_slug_check'))
      .at(-1)!;
    const list = /slug not in \(([^)]*)\)/.exec(newest)![1];
    const names = [...list.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
    expect(new Set(names)).toEqual(APP_PAGES);
  });

  it('ignore case', () => {
    expect(isAppPage('Training')).toBe(true);
    expect(isAppPage('harbor-hotel')).toBe(false);
  });
});
