import type { AdminCompany, AdminMap } from '../model/adminAccounts';
import { supabase } from './client';

/**
 * Every company (admin_overview) and every map, for Bergeron Maps admins. All accounts and the
 * Ctrl K switcher share it, and the last result is kept for this visit, so either draws at once
 * while a fresh copy loads.
 */
export interface AdminData {
  data: AdminCompany[];
  maps: AdminMap[];
}

/** What was last loaded, per signed-in admin email. */
export const lastSeen = new Map<string, AdminData>();

/**
 * Loads both at once. Admins can read every company's maps (row-level security allows it), so map
 * search needs no extra setup. A failed map read keeps the maps from last time; a failed overview is
 * an error, because without it there is nothing to show.
 */
export async function loadAdminData(email: string): Promise<{ error: unknown } | AdminData> {
  const [r, m] = await Promise.all([
    supabase!.rpc('admin_overview'),
    supabase!
      .from('maps')
      .select('id, name, company_id, facility_id, updated_at, deleted_at, revision, published_maps(revision)')
      .order('updated_at', { ascending: false })
      .limit(5000),
  ]);
  if (r.error) return { error: r.error };
  const next = {
    data: r.data as AdminCompany[],
    maps: m.error ? (lastSeen.get(email)?.maps ?? []) : (m.data as unknown as AdminMap[]),
  };
  lastSeen.set(email, next);
  return next;
}
