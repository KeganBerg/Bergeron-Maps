import { COMPANY_ORDERS, type AdminCompany, type AdminMap, type CompanyOrder } from '../model/adminAccounts';
import { supabase } from './client';

/**
 * Every company (admin_overview, with its picture space) and every map, for Bergeron Maps admins. All accounts and the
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
  const [r, m, space] = await Promise.all([
    supabase!.rpc('admin_overview'),
    supabase!
      .from('maps')
      .select('id, name, company_id, facility_id, updated_at, deleted_at, revision, published_maps(revision)')
      .order('updated_at', { ascending: false })
      .limit(5000),
    supabase!.rpc('admin_picture_space'),
  ]);
  if (r.error) return { error: r.error };
  // Picture space is extra: without it (SQL not run yet) the page simply doesn't show it.
  const spaces = new Map(
    ((space.error ? [] : space.data) as { company_id: string; used_bytes: number; limit_bytes: number }[]).map((x) => [
      x.company_id,
      { usedBytes: Number(x.used_bytes), limitBytes: Number(x.limit_bytes) },
    ]),
  );
  const next = {
    data: (r.data as AdminCompany[]).map((c) => (spaces.has(c.id) ? { ...c, picture_space: spaces.get(c.id) } : c)),
    maps: m.error ? (lastSeen.get(email)?.maps ?? []) : (m.data as unknown as AdminMap[]),
  };
  lastSeen.set(email, next);
  return next;
}

/** The companies list order this admin last picked, kept in this browser. */
const ORDER_KEY = 'bm.admin-order';
export function readOrder(): CompanyOrder {
  try {
    const o = localStorage.getItem(ORDER_KEY);
    if (COMPANY_ORDERS.some((x) => x.key === o)) return o as CompanyOrder;
  } catch {
    /* no storage: the default */
  }
  return 'az';
}

export function saveOrder(order: CompanyOrder) {
  try {
    localStorage.setItem(ORDER_KEY, order);
  } catch {
    /* kept for this visit only */
  }
}
