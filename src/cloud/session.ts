import type { Session } from '@supabase/auth-js';
import { useCallback, useEffect, useState } from 'react';
import { friendly, supabase } from './client';
import { reportError } from '../errors/report';

export type Role = 'owner' | 'manager' | 'employee';

export interface Membership {
  companyId: string;
  companyName: string;
  role: Role;
  /** null = every site in the company (owners, regional managers). */
  siteIds: string[] | null;
  /** Reached as a Bergeron Maps admin rather than as a member of the company. */
  viaAdmin?: boolean;
}

export interface SessionState {
  loading: boolean;
  session: Session | null;
  email: string | null;
  memberships: Membership[];
  isAdmin: boolean;
  error: string | null;
  /** Reloads access behind a loading screen. */
  reload: () => void;
  /** Checks access again quietly; the screen only changes if access did. */
  refresh: () => void;
}

export const canEdit = (m: Membership) => m.role !== 'employee';
export const canManageCompany = (m: Membership) => m.role === 'owner' || (m.role === 'manager' && m.siteIds === null);

/**
 * Who is signed in and where they have access. Access always comes from the
 * database (memberships), never from the link someone opened, so there is no
 * role to pick and nothing a person can change about their own access.
 */
export function useSession(): SessionState {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadedFor, setLoadedFor] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const [nudge, setNudge] = useState(0);
  const refresh = useCallback(() => setNudge((n) => n + 1), []);

  useEffect(() => {
    if (!supabase) return;
    // Reading the saved sign-in can fail (storage blocked, a refresh that can't reach the
    // server): carry on signed out rather than sitting on "Loading…" forever.
    supabase.auth.getSession().then(
      ({ data }) => {
        setSession(data.session);
        setReady(true);
      },
      (e) => {
        reportError(e, 'sign-in', { step: 'restore session' });
        setReady(true);
      },
    );
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!supabase || !userId) {
      setMemberships([]);
      setIsAdmin(false);
      return;
    }
    let alive = true;
    setError(null);
    loadAccess(userId)
      .catch((e: unknown) => ({ list: [] as Membership[], admin: false, error: friendly(e) }))
      .then((r) => {
        if (!alive) return;
        if (r.error) setError(r.error);
        setMemberships(r.list);
        setIsAdmin(r.admin);
        setLoadedFor(`${userId}:${tick}`);
      });
    return () => {
      alive = false;
    };
  }, [userId, tick]);

  // Access can be taken away while someone has the app open (removed, moved
  // to another site). Check again every minute and whenever the tab comes
  // back, and update quietly, without a loading screen, only if it changed.
  useEffect(() => {
    if (!supabase || !userId) return;
    let alive = true;
    // Coming back to the tab fires both focus and visibilitychange: one check covers both.
    let last = 0;
    const check = () => {
      if (document.visibilityState === 'hidden' || Date.now() - last < 5000) return;
      last = Date.now();
      void loadAccess(userId).then(
        (r) => {
          if (!alive || r.error) return;
          setMemberships((cur) => (accessKey(cur) === accessKey(r.list) ? cur : r.list));
          setIsAdmin(r.admin);
        },
        () => {
          /* offline for a moment: the next check tries again */
        },
      );
    };
    if (nudge) check();
    const timer = window.setInterval(check, 60_000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [userId, nudge]);

  return {
    loading: !ready || (!!userId && loadedFor !== `${userId}:${tick}`),
    session,
    email: session?.user.email ?? null,
    memberships,
    isAdmin,
    error,
    reload,
    refresh,
  };
}

// The company name is part of it so a rename reaches the header and account menu without a reload.
const accessKey = (list: Membership[]) =>
  JSON.stringify(list.map((m) => [m.companyId, m.companyName, m.role, m.siteIds, m.viaAdmin ?? false]));

/** The signed-in person's memberships, plus every company when they are a Bergeron Maps admin. */
async function loadAccess(userId: string): Promise<{ list: Membership[]; admin: boolean; error: string | null }> {
  const db = supabase!;
  const [m, a] = await Promise.all([
    db.from('memberships').select('company_id, role, facility_ids, companies(name)').eq('user_id', userId),
    db.rpc('is_platform_admin'),
  ]);
  const error = (m.error ?? a.error)?.message ?? null;
  const rows = (m.data ?? []) as unknown as {
    company_id: string;
    role: Role;
    facility_ids: string[] | null;
    companies: { name: string } | null;
  }[];
  const list: Membership[] = rows.map((r) => ({
    companyId: r.company_id,
    companyName: r.companies?.name ?? 'Company',
    role: r.role,
    siteIds: r.facility_ids,
  }));
  const admin = a.data === true;
  if (admin) {
    // Admins can open every company, as if they were its owner.
    // That includes a company where they also have a smaller role of their own (say they joined one of its
    // sites with a code, or a client added their email as an employee): the database treats them as owner there too.
    const all = await db.from('companies').select('id, name');
    for (const c of (all.data ?? []) as { id: string; name: string }[]) {
      const own = list.findIndex((x) => x.companyId === c.id);
      if (own >= 0 && list[own].role === 'owner' && list[own].siteIds === null) continue;
      const entry: Membership = { companyId: c.id, companyName: c.name, role: 'owner', siteIds: null, viaAdmin: true };
      if (own >= 0) list[own] = entry;
      else list.push(entry);
    }
  }
  return { list: list.sort((x, y) => x.companyName.localeCompare(y.companyName)), admin, error };
}
