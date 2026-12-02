import { useEffect, useState } from 'react';
import { isAppPage } from '../model/appPages';
import { supabase } from './client';

interface FoundSite {
  key: string;
  id: string | null;
  companyId?: string;
  /** The lookup itself failed (no connection), which must not read as "this link isn't yours". */
  failed?: boolean;
}

/**
 * Site links: #/harbor-hotel (custom name) or #/site/<id>. Either way the site is looked up through
 * row-level security, so it only resolves for people who were given access.
 */
export function useSiteLink(parts: string[], signedIn: boolean) {
  const linkKey = parts[0] === 'site' ? parts[1] : parts[0] && !isAppPage(parts[0]) ? parts[0] : undefined;
  const byId = parts[0] === 'site';
  const [site, setSite] = useState<FoundSite | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!linkKey || !signedIn) return;
    let alive = true;
    supabase!
      .from('facilities')
      .select('id, company_id')
      .eq(byId ? 'id' : 'slug', byId ? linkKey : linkKey.toLowerCase())
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        const row = data as { id: string; company_id: string } | null;
        setSite({ key: linkKey, id: row?.id ?? null, companyId: row?.company_id, failed: !!error });
      });
    return () => {
      alive = false;
    };
  }, [linkKey, byId, signedIn, attempt]);

  const found = linkKey && site?.key === linkKey ? site : null;
  return {
    /** The site name or id from the address, when it is a site link. */
    linkKey,
    /** Still looking the site up. */
    resolving: !!linkKey && !found,
    /** The site's id, once found and open to this person. */
    siteId: found?.id ?? undefined,
    companyId: found?.companyId,
    failed: !!found?.failed,
    retry: () => {
      setSite(null);
      setAttempt((n) => n + 1);
    },
  };
}
