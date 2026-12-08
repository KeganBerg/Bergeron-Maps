import { msg } from '../i18n/msg';
/**
 * Who can see a map, in words a manager reads on the Maps page. Online, a map is one of:
 *   - a draft: only people who can edit the site (managers) see it;
 *   - published and private: also everyone signed in to the site (employees);
 *   - published and public: also anyone with the site's public link, without signing in.
 * The database keeps a map public only while it is published (migration
 * 20261204000000_public_only_while_live.sql), so a map that isn't published is never public here.
 */
export type MapAccess = 'managers' | 'staff' | 'public';

export function mapAccess(m: { publishedAt?: string; isPublic?: boolean }): MapAccess {
  if (!m.publishedAt) return 'managers';
  return m.isPublic ? 'public' : 'staff';
}

export const ACCESS_TEXT: Record<MapAccess, { label: string; detail: string }> = {
  managers: {
    label: msg('Private: managers only'),
    detail: msg('Not published. Only managers of this site can see it.'),
  },
  staff: {
    label: msg('Private: signed-in staff only'),
    detail: msg('Only people who sign in and belong to this site can see it.'),
  },
  public: {
    label: msg('Public: anyone with the link'),
    detail: msg('Anyone with the site’s public link can see the published map without signing in.'),
  },
};
