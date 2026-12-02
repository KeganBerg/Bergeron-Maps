/**
 * The customer workspace: the side bar sections a signed-in person can open. The same list draws
 * the full side bar on the Maps and Sites & people pages and the narrow icon rail beside the map
 * editor, so a customer moves between their maps, their people and the editor in one place.
 */
export type SectionKey = 'maps' | 'team' | 'billing' | 'admin' | 'training';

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
  isAdmin,
}: {
  editor: boolean;
  setupDue: boolean;
  /** The account lead of a company opened by an order, once live payments are on (worker/billing.js). */
  billing?: boolean;
  isAdmin: boolean;
}): Section[] {
  const list: Section[] = [];
  if (editor) {
    // A company opened by an online order is set up (names and addresses) before its maps.
    list.push(
      setupDue
        ? { key: 'maps', to: '/', label: 'Company setup', icon: 'accounts', short: 'Setup' }
        : { key: 'maps', to: '/', label: 'Maps', icon: 'map', short: 'Maps' },
    );
    list.push({ key: 'team', to: '/team', label: 'Sites & people', icon: 'people', short: 'People' });
    if (billing) list.push({ key: 'billing', to: '/billing', label: 'Billing', icon: 'card', short: 'Billing' });
  }
  if (isAdmin) list.push({ key: 'admin', to: '/admin', label: 'All accounts', icon: 'accounts', short: 'Accounts' });
  // Bergeron Maps University: for the people who build and manage maps, not for employees.
  if (editor || isAdmin)
    list.push({ key: 'training', to: '/training', label: 'Training', icon: 'book', short: 'Training', foot: true });
  return list;
}

/** Which section a route belongs to. Editing a map counts as Maps, so that item stays lit beside the editor. */
export function sectionOf(route: string | undefined): SectionKey {
  return route === 'admin' || route === 'team' || route === 'billing' || route === 'training' ? route : 'maps';
}
