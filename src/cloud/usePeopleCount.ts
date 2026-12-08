import { useEffect, useState } from 'react';
import { supabase } from './client';

/**
 * How many people have access to a company (the account lead included, invitations counted), for
 * the Getting started checklist's team step. Null while loading, when not asked, or if the count
 * can't be read, so the step simply stays open.
 */
export function usePeopleCount(companyId: string | null): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    setCount(null);
    if (!companyId || !supabase) return;
    let alive = true;
    supabase.rpc('list_members', { p_company: companyId }).then(({ data, error }) => {
      if (alive && !error && Array.isArray(data)) setCount(data.length);
    });
    return () => {
      alive = false;
    };
  }, [companyId]);
  return count;
}
