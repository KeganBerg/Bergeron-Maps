/**
 * The customer workspace: the side bar sections a signed-in person can open. The same list draws
 * the full side bar on the Maps and Sites & people pages and the narrow icon rail beside the map
 * editor, so a customer moves between their maps, their people and the editor in one place.
 */
export type SectionKey = 'maps' | 'team' | 'admin';

export interface Section {
  key: SectionKey;
  /** The route the section opens (hash route, see router.ts). */
  to: string;
  label: string;
  /** A name from ui/icons.tsx. */
  icon: string;
  /** A shorter name for the icon rail beside the editor, where there is little room. */
  short: string;
}

export function workspaceSections({
  editor,
  setupDue,
  isAdmin,
}: {
  editor: boolean;
  setupDue: boolean;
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
  }
  if (isAdmin) list.push({ key: 'admin', to: '/admin', label: 'All accounts', icon: 'accounts', short: 'Accounts' });
  return list;
}

/** Which section a route belongs to. Editing a map counts as Maps, so that item stays lit beside the editor. */
export function sectionOf(route: string | undefined): SectionKey {
  return route === 'admin' ? 'admin' : route === 'team' ? 'team' : 'maps';
}
