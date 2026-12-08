/**
 * The first part of every app address that opens a page (#/team, #/billing, ...), so no site can
 * take one of them as its link name (#/harbor-hotel). One list for the app's router and the site
 * name check; the database keeps its own copy in facilities_slug_check (supabase/migrations), and
 * appPages.test.ts fails when the two drift apart. "login" is no page today but stays reserved, so
 * old sign-in links never land on a site.
 */
export const APP_PAGES: ReadonlySet<string> = new Set([
  'edit',
  'view',
  'team',
  'site',
  'admin',
  'login',
  'locations',
  'billing',
  'training',
  'support',
  'tickets',
  'branding',
]);

/** Whether a site link name is free, i.e. not the address of an app page. */
export const isAppPage = (name: string) => APP_PAGES.has(name.toLowerCase());
