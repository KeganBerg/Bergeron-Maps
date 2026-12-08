import { tr } from '../i18n/appText';
/**
 * The customer workspace: the side bar sections a signed-in person can open. The same list draws
 * the full side bar on the Maps and Sites & people pages and the narrow icon rail beside the map
 * editor, so a customer moves between their maps, their people and the editor in one place.
 */
export type SectionKey = 'maps' | 'team' | 'billing' | 'branding' | 'admin' | 'support' | 'training';

export interface Section {
  key: SectionKey;
  /** The route the section opens (hash route, see router.ts). */
  to: string;
  label: string;
  /** A name from ui/icons.tsx. */
  icon: string;
  /** A shorter name for the icon rail beside the editor, where there is little room. */
  short: string;
  /** Shown at the foot of the side bar, with Help and support, apart from the day-to-day sections. */
  foot?: boolean;
}

export function workspaceSections({
  editor,
  setupDue,
  billing = false,
  branding = false,
  isAdmin,
}: {
  editor: boolean;
  setupDue: boolean;
  /** The account lead of a company opened by an order, once live payments are on (worker/billing.js). */
  billing?: boolean;
  /** The account lead of a company with the white-label add-on turned on (cloud/BrandingPage.tsx). */
  branding?: boolean;
  isAdmin: boolean;
}): Section[] {
  const list: Section[] = [];
  // Kegan's order (2026-12-02): All accounts, Sites & people, Maps, Billing. A company still being set up
  // opens on Company setup, so that comes first for its account lead.
  if (isAdmin)
    list.push({ key: 'admin', to: '/admin', label: tr('All accounts'), icon: 'accounts', short: tr('Accounts') });
  // Our team answers customers' support tickets here (cloud/SupportPage.tsx).
  if (isAdmin)
    list.push({ key: 'support', to: '/support', label: tr('Support tickets'), icon: 'inbox', short: tr('Support') });
  if (editor) {
    const team: Section = {
      key: 'team',
      to: '/team',
      label: tr('Sites & people'),
      icon: 'people',
      short: tr('People'),
    };
    // A company opened by an online order is set up (names and addresses) before its maps.
    if (setupDue)
      list.push({ key: 'maps', to: '/', label: tr('Company setup'), icon: 'accounts', short: tr('Setup') }, team);
    else list.push(team, { key: 'maps', to: '/', label: tr('Maps'), icon: 'map', short: tr('Maps') });
    if (billing)
      list.push({ key: 'billing', to: '/billing', label: tr('Billing'), icon: 'card', short: tr('Billing') });
    if (branding)
      list.push({ key: 'branding', to: '/branding', label: tr('Branding'), icon: 'palette', short: tr('Branding') });
  }
  // Bergeron Maps University. Employees have no side bar: they open their course from My Locations and the
  // account menu (OnlineApp.tsx shows each person their own course).
  if (editor || isAdmin)
    list.push({
      key: 'training',
      to: '/training',
      label: tr('Training'),
      icon: 'book',
      short: tr('Training'),
      foot: true,
    });
  return list;
}

/** Which section a route belongs to. Editing a map counts as Maps, so that item stays lit beside the editor. */
export function sectionOf(route: string | undefined): SectionKey {
  return route === 'admin' ||
    route === 'support' ||
    route === 'team' ||
    route === 'billing' ||
    route === 'branding' ||
    route === 'training'
    ? route
    : 'maps';
}
