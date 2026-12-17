import { useEffect, useMemo, useState } from 'react';
import { AppHeader } from '../home/AppHeader';
import { ViewerPage } from '../viewer/ViewerPage';
import { supabase } from './client';
import { publicSiteRepository, type PublicMap, type PublicMapStamp } from './publicSiteRepository';
import { useLanguageInfo, useT } from '../i18n/useLanguage';

/**
 * Public map link: …/#/view/<site-link>/<map id>. Anyone can open it; no sign-in. The map id is a
 * random UUID, so the link can't be guessed from the site's name (pen test, 2026-12-17: the site
 * link alone used to open every public map of the site).
 */
export const publicSiteLink = (slug: string, mapId: string) =>
  `${window.location.origin}${window.location.pathname}#/view/${slug}/${mapId}`;

/** Site links are lowercase letters, digits and dashes; map ids online are UUIDs, and browser-only ids contain "_". */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isPublicSiteRoute = (parts: string[]) =>
  parts[0] === 'view' && !!parts[1] && /^[a-z0-9-]+$/i.test(parts[1]) && !UUID.test(parts[1]);

/**
 * One public map, read with get_public_site: only a map a manager made public, and only its
 * published version. A link without the map's id (the old short site link) finds nothing.
 */
export function PublicSitePage({ slug, mapId }: { slug: string; mapId?: string }) {
  const t = useT();
  const lang = useLanguageInfo();
  const [maps, setMaps] = useState<PublicMap[] | null>(null);
  const [failed, setFailed] = useState(false);
  const known = !!mapId && UUID.test(mapId);
  const fetchSite = async () => {
    if (!known) return { list: [] as PublicMap[], error: null };
    const { data, error } = await supabase!.rpc('get_public_site', { p_slug: slug, p_map: mapId });
    return { list: (data ?? []) as PublicMap[], error };
  };
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    void fetchSite().then(({ list, error }) => {
      if (!alive) return;
      setFailed(!!error);
      setMaps(list);
    });
    return () => {
      alive = false;
    };
  }, [slug, mapId, attempt]);

  const fetchStamps = async () => {
    if (!known) return [];
    const { data, error } = await supabase!
      .rpc('get_public_site', { p_slug: slug, p_map: mapId })
      .select('map_id, published_at');
    if (error) throw error;
    return (data ?? []) as PublicMapStamp[];
  };

  // The viewer reads through a repository that only knows this public map. It checks for a newer
  // version cheaply and downloads the map again only when one was published.
  const repo = useMemo(
    () =>
      publicSiteRepository(
        maps ?? [],
        async () => {
          const r = await fetchSite();
          if (r.error) throw r.error;
          return r.list;
        },
        fetchStamps,
      ),
    // Made once per map: the list it starts from is the one this page just loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [maps === null, slug, mapId],
  );

  if (maps === null)
    return (
      <div className="page-message" lang={lang.htmlLang}>
        <p>{t.loading}</p>
      </div>
    );
  const open = maps.find((m) => m.map_id === mapId);
  if (open) return <ViewerPage key={open.map_id} mapId={open.map_id} repo={repo} preview={false} backTo={null} />;

  return (
    <div className="home">
      <AppHeader />
      <main className="home-main locations" lang={lang.htmlLang}>
        <div className="empty-state" data-testid="public-none">
          <p>{failed ? t.publicFailed : t.publicNone}</p>
          {failed && (
            <button
              className="btn primary"
              onClick={() => {
                setMaps(null);
                setAttempt((n) => n + 1);
              }}
              data-testid="public-retry"
            >
              {t.tryAgain}
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
