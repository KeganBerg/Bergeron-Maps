import { BrandMark, BrandWordmark } from '../ui/Brand';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMotion, useMotionGroup } from '../ui/motion';
import { newId } from '../model/ids';
import { MAP_FILE_EXTENSION, MAX_MAP_FILE_BYTES, parseMapFile } from '../storage/mapFile';
import {
  SITE_LIVE_MAPS,
  SITE_MAP_SLOTS,
  TRASH_RETENTION_DAYS,
  type MapRepository,
  type MapSummary,
} from '../storage/repository';
import { preloadEditor } from '../lazyPages';
import { navigate } from '../router';
import { friendly } from '../errors/friendly';
import { ConfirmDialog, Dialog } from '../ui/Dialog';
import { NewMapDialog } from './NewMapDialog';
import { MapThumb } from './MapThumb';
import { HelpHost } from '../ui/Help';
import { Icon } from '../ui/icons';
import { GettingStarted } from './GettingStarted';
import { Welcome } from './Welcome';
import { FIRST_SITE_NAME } from '../model/gettingStarted';

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

function groupBySite(maps: MapSummary[], sites: string[] = []): [string, MapSummary[]][] {
  const by = new Map<string, MapSummary[]>(sites.map((s) => [s, []]));
  for (const m of maps) by.set(m.site, [...(by.get(m.site) ?? []), m]);
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * A site's maps laid out in its numbered slots. Maps without a slot (only
 * possible for sites that had more than the limit before slots existed) come
 * after the slots.
 */
function slotLayout(list: MapSummary[]): { slots: (MapSummary | null)[]; extra: MapSummary[] } {
  const slots: (MapSummary | null)[] = Array.from({ length: SITE_MAP_SLOTS }, () => null);
  const extra: MapSummary[] = [];
  for (const m of list) {
    if (m.slot && m.slot <= SITE_MAP_SLOTS && !slots[m.slot - 1]) slots[m.slot - 1] = m;
    else extra.push(m);
  }
  return { slots, extra };
}

const SLOTS_FULL = `All ${SITE_MAP_SLOTS} slots are in use. Delete a map to free a slot.`;

function publishStatus(m: MapSummary): { text: string; tone: string } {
  if (!m.publishedAt) return { text: 'Draft', tone: 'draft' };
  if (m.publishedRevision !== m.revision) return { text: 'Unpublished changes', tone: 'changes' };
  return { text: 'Published', tone: 'live' };
}

/**
 * The app's frame: a top bar across the whole window (logo on the left,
 * account on the right) and, when there are sections, the section links.
 * Wide screens show them as a side bar beside the page, like the map editor's
 * panels; narrow screens as tabs under the top bar (styles.css, "App frame").
 */
export function AppHeader({
  nav,
  children,
  homeLabel = 'Bergeron Maps home',
  lang,
}: {
  nav?: ReactNode;
  children?: ReactNode;
  /** The logo button's name, for pages read in another language (sign-in). */
  homeLabel?: string;
  lang?: string;
}) {
  return (
    <>
      <header className="home-header" lang={lang}>
        <button className="brand" onClick={() => navigate('/')} aria-label={homeLabel}>
          <BrandMark size={36} />
          <BrandWordmark height={15} />
          <h1 className="sr-only">Bergeron Maps</h1>
        </button>
        <div className="header-actions">{children}</div>
      </header>
      {nav && (
        <nav className="app-nav" aria-label="Sections">
          {nav}
        </nav>
      )}
      {/* The side bar's Help and support opens here, on whichever page is showing. */}
      <HelpHost />
    </>
  );
}

const LOCAL_BANNER = 'Browser-only mode: maps are saved in this browser and nobody else can see them.';

/** What the page last showed for each company's maps, so coming back to Maps draws at once while it reloads. */
const lastSeen = new WeakMap<MapRepository, { maps: MapSummary[]; sites: string[]; trash: MapSummary[] }>();

/**
 * The manager's home: every site they can edit, each with its maps and their
 * publish status. `banner` and `headerExtra` let online mode add the company
 * name, team link and account menu.
 */
export function HomePage({
  repo,
  banner = LOCAL_BANNER,
  headerExtra,
  nav,
  title = 'Your sites',
  canAddSite = true,
  gettingStarted = false,
  startNewMap = false,
}: {
  repo: MapRepository;
  banner?: ReactNode;
  headerExtra?: ReactNode;
  nav?: ReactNode;
  title?: string;
  canAddSite?: boolean;
  /** The account lead's first-steps checklist (online, owners only). */
  gettingStarted?: boolean;
  /** Just finished Company setup: open New map for the first site straight away (how to build it is the next question). */
  startNewMap?: boolean;
}) {
  const [seen] = useState(() => lastSeen.get(repo));
  const [sites, setSites] = useState<string[]>(seen?.sites ?? []);
  const [maps, setMaps] = useState<MapSummary[] | null>(seen?.maps ?? null);
  const motion = useMotion();
  const sitesMotion = useMotion();
  const grids = useMotionGroup();
  const [trash, setTrash] = useState<MapSummary[]>(seen?.trash ?? []);
  const [creating, setCreating] = useState<false | { site?: string; slot?: number }>(false);
  const [trashing, setTrashing] = useState<MapSummary | null>(null);
  const [unpublishing, setUnpublishing] = useState<MapSummary | null>(null);
  const [purging, setPurging] = useState<MapSummary | null>(null);
  const [sharing, setSharing] = useState<MapSummary | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  /** Runs a change, shows what went wrong if it failed, and reloads the list either way. */
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(friendly(e, 'That didn’t go through. Try again.'));
    }
    await refresh();
  };

  const refresh = async () => {
    try {
      await repo.purgeExpiredTrash();
      // One round trip's wait instead of three: the lists don't depend on each other.
      const [maps, sites, trash] = await Promise.all([repo.listMaps(), repo.listSites?.(), repo.listTrash()]);
      setMaps(maps);
      if (sites) setSites(sites);
      setTrash(trash);
      lastSeen.set(repo, { maps, sites: sites ?? [], trash });
    } catch (e) {
      setError(`Your maps couldn’t be loaded. ${friendly(e, '')}`.trim());
      setMaps([]);
    }
  };
  useEffect(() => {
    void refresh();
    // The editor is a separate download: fetch it while the page sits idle, so Edit opens at once.
    if ('requestIdleCallback' in window) window.requestIdleCallback(preloadEditor);
    else setTimeout(preloadEditor, 1500);
    // refresh only on mount
  }, []);

  // The link keeps asking (?start=map) until the dialog is closed, so the page reloading its data
  // right after setup can't lose it. The list remembered from before setup still says
  // FIRST_SITE_NAME, so wait for the fresh one and open New map on the name just saved.
  const firstSite = sites.includes(FIRST_SITE_NAME) ? undefined : sites[0];
  useEffect(() => {
    if (startNewMap && maps?.length === 0 && firstSite) setCreating((c) => c || { site: firstSite });
  }, [startNewMap, maps?.length, firstSite]);

  const copying = useRef(false);
  const copyMap = async (m: MapSummary) => {
    // A double-click on Copy must not make two copies.
    if (copying.current) return;
    copying.current = true;
    try {
      await copyOnce(m);
    } finally {
      copying.current = false;
    }
  };
  const copyOnce = async (m: MapSummary) => {
    setError(null);
    const src = await repo.getMap(m.id).catch(() => null);
    if (!src) {
      setError(`“${m.name}” couldn’t be copied. It may have been deleted. Refresh the page and try again.`);
      return;
    }
    const now = new Date().toISOString();
    const copy = {
      ...structuredClone(src),
      id: newId('map'),
      name: `${src.name} (copy)`,
      createdAt: now,
      updatedAt: now,
      revision: 0,
    };
    try {
      await repo.createMap(copy, m.site);
    } catch (e) {
      setError(friendly(e));
    }
    await refresh();
  };

  const importing = useRef(false);
  const importFile = async (file: File | undefined) => {
    if (!file || importing.current) return;
    importing.current = true;
    setError(null);
    try {
      if (file.size > MAX_MAP_FILE_BYTES) throw new Error('This file is too large to be a map file.');
      const doc = parseMapFile(await file.text());
      const stored = await repo.createMap(doc);
      navigate(`/edit/${stored.id}`);
    } catch (e) {
      setError(`“${file.name}” couldn’t be imported. ${e instanceof Error ? e.message : ''}`);
    } finally {
      importing.current = false;
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <div className="home">
      <AppHeader nav={nav}>{headerExtra}</AppHeader>

      <main className="home-main" ref={motion}>
        {banner && <div className="notice-banner">{banner}</div>}
        {error && <p className="error-text">{error}</p>}
        <div className="page-head">
          <h2>{title}</h2>
          {canAddSite && (
            <div className="page-actions">
              <button
                className="btn"
                onClick={() => fileInput.current?.click()}
                title="Open a map file downloaded from Bergeron Maps"
                data-testid="import-map"
              >
                Import map file
              </button>
              <input
                ref={fileInput}
                type="file"
                accept={`${MAP_FILE_EXTENSION},.json,application/json`}
                hidden
                onChange={(e) => void importFile(e.target.files?.[0])}
                data-testid="import-map-input"
              />
              <button className="btn primary" onClick={() => setCreating({})} data-testid="new-map">
                <Icon name="plus" size={16} /> New site
              </button>
            </div>
          )}
        </div>
        {gettingStarted && maps !== null && (
          <Welcome hasMaps={maps.length > 0} onBuild={() => setCreating({ site: sites[0] })} />
        )}
        {gettingStarted && maps !== null && (
          <GettingStarted sites={sites} maps={maps} onBuild={() => setCreating({ site: sites[0] })} />
        )}
        {maps === null ? (
          <p className="muted">Loading…</p>
        ) : maps.length === 0 && sites.length === 0 ? (
          <div className="empty-state">
            <p>No maps yet. Create your first site map to get started. It takes about a minute.</p>
            <button className="btn primary" onClick={() => setCreating({})}>
              Create a map
            </button>
          </div>
        ) : (
          <div className="sites" data-testid="map-list" ref={sitesMotion}>
            {groupBySite(maps, sites).map(([site, list]) => {
              const { slots, extra } = slotLayout(list);
              const full = list.length >= SITE_MAP_SLOTS;
              const freeSlot = full ? 0 : slots.findIndex((m) => !m) + 1;
              const live = list.filter((m) => m.publishedAt).length;
              const spaces = list.reduce((n, m) => n + m.spaceCount, 0);
              const card = (m: MapSummary, label: string) => {
                const st = publishStatus(m);
                return (
                  <li key={m.id} className="map-card map-card-filled" data-testid={`slot-${site}-${m.slot ?? 'extra'}`}>
                    <button
                      className="map-open"
                      onClick={() => navigate(`/edit/${m.id}`)}
                      data-testid={`open-${m.name}`}
                    >
                      <MapThumb repo={repo} id={m.id} revision={m.revision} />
                      <span className="card-top">
                        <span className="slot-num">{label}</span>
                        <span className={`pub-pill ${st.tone}`}>{st.text}</span>
                      </span>
                      <strong>{m.name}</strong>
                      <span className="map-meta">
                        {plural(m.floorCount, 'floor')}, {plural(m.spaceCount, 'space')}
                      </span>
                      <span className="map-edited">Edited {when(m.updatedAt)}</span>
                    </button>
                    <div className="card-actions">
                      <button
                        className="btn small"
                        onClick={() => navigate(m.publishedAt ? `/view/${m.id}` : `/view/${m.id}?preview=1`)}
                      >
                        {m.publishedAt ? 'Employee view' : 'Preview'}
                      </button>
                      <button
                        className="btn small"
                        onClick={() => copyMap(m)}
                        disabled={full}
                        title={full ? SLOTS_FULL : 'Use as a starting point for another map at this site'}
                      >
                        Copy
                      </button>
                      {m.publishedAt && repo.setMapPublic && m.siteSlug && (
                        <button
                          className={`btn small${m.isPublic ? ' is-public' : ''}`}
                          onClick={() => {
                            setCopied(false);
                            setSharing(m);
                          }}
                          data-testid={`public-${m.name}`}
                          title={
                            m.isPublic
                              ? 'Anyone with the site’s public link can see this map'
                              : 'Let anyone see this map without signing in'
                          }
                        >
                          {m.isPublic ? 'Public link' : 'Make public'}
                        </button>
                      )}
                      {m.publishedAt && (
                        <button
                          className="btn small"
                          onClick={() => setUnpublishing(m)}
                          data-testid={`unpublish-${m.name}`}
                          title="Stop showing this map to employees. The map itself is kept."
                        >
                          Unpublish
                        </button>
                      )}
                      <button
                        className="btn small card-delete"
                        onClick={() => setTrashing(m)}
                        data-testid={`delete-${m.name}`}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              };
              return (
                <section key={site} className="site" data-testid={`site-${site}`}>
                  <header className="site-head">
                    <span className="kind-tag">Site</span>
                    <h3>{site}</h3>
                    <span className="site-meta" data-testid={`site-meta-${site}`}>
                      {list.length} of {SITE_MAP_SLOTS} slots used, {live} of {SITE_LIVE_MAPS} published,{' '}
                      {plural(spaces, 'space')}
                    </span>
                    <button
                      className="btn small"
                      onClick={() => setCreating({ site })}
                      disabled={full}
                      title={full ? SLOTS_FULL : undefined}
                      data-testid={`add-map-${site}`}
                    >
                      <Icon name="plus" size={14} /> Add map
                    </button>
                  </header>
                  {full && (
                    <p className="site-note" data-testid={`slots-full-${site}`}>
                      {SLOTS_FULL}
                    </p>
                  )}
                  <ul className="map-grid slot-grid" ref={grids(site)}>
                    {slots.map((m, i) => m && card(m, `Slot ${i + 1}`))}
                    {/* One tile for adding, in the first free slot, instead of a dashed box for every empty slot. */}
                    {freeSlot > 0 && (
                      <li className="map-card map-card-empty" data-testid={`slot-${site}-${freeSlot}`}>
                        <button className="map-add" onClick={() => setCreating({ site, slot: freeSlot })}>
                          <Icon name="plus" size={18} />
                          <strong>{list.length === 0 ? 'Add the first map' : 'Add a map'}</strong>
                          <span>
                            {list.length === 0
                              ? 'Build one from a few numbers in about a minute.'
                              : `${plural(SITE_MAP_SLOTS - list.length, 'slot')} free`}
                          </span>
                          <span className="sr-only"> ({site})</span>
                        </button>
                      </li>
                    )}
                    {extra.map((m) => card(m, 'No slot'))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}

        {trash.length > 0 && (
          <section className="trash">
            <h2>Recently deleted</h2>
            <p className="muted">
              Deleted maps can be restored for {TRASH_RETENTION_DAYS} days, then they are removed permanently.
            </p>
            <ul className="trash-list" data-testid="trash-list">
              {trash.map((m) => (
                <li key={m.id}>
                  <span>
                    <strong>{m.name}</strong> <span className="muted small">deleted {when(m.deletedAt!)}</span>
                  </span>
                  <span className="btn-row">
                    <button
                      className="btn small"
                      onClick={() => void act(() => repo.restoreMap(m.id))}
                      data-testid={`restore-${m.name}`}
                    >
                      <Icon name="restore" size={14} /> Restore
                    </button>
                    <button className="btn small danger-text" onClick={() => setPurging(m)}>
                      Delete forever
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {creating && (
        <NewMapDialog
          site={creating.site}
          onClose={() => {
            setCreating(false);
            if (startNewMap) navigate('/');
          }}
          onCreate={async (doc, site) => {
            try {
              const stored = await repo.createMap(doc, site, creating.slot);
              navigate(`/edit/${stored.id}`);
            } catch (e) {
              setCreating(false);
              setError(friendly(e));
            }
          }}
        />
      )}
      {trashing && (
        <ConfirmDialog
          title={`Delete “${trashing.name}”?`}
          confirmLabel="Move to Recently deleted"
          danger
          onCancel={() => setTrashing(null)}
          onConfirm={async () => {
            setTrashing(null);
            await act(() => repo.trashMap(trashing.id));
          }}
          message={<p>You can restore it from “Recently deleted” for {TRASH_RETENTION_DAYS} days.</p>}
        />
      )}
      {unpublishing && (
        <ConfirmDialog
          title={`Unpublish “${unpublishing.name}”?`}
          confirmLabel="Unpublish"
          onCancel={() => setUnpublishing(null)}
          onConfirm={async () => {
            setUnpublishing(null);
            await act(() => repo.unpublishMap(unpublishing.id));
          }}
          message={
            <p>
              Employees will stop seeing this map. It stays in its slot, and you can publish it again any time. Each
              site can have one published map at once.
            </p>
          }
        />
      )}
      {sharing &&
        (() => {
          const link = `${window.location.origin}${window.location.pathname}#/view/${sharing.siteSlug}`;
          const setPublic = async (on: boolean) => {
            const m = sharing;
            try {
              await repo.setMapPublic!(m.id, on);
              setSharing(on ? { ...m, isPublic: true } : null);
            } catch (e) {
              setSharing(null);
              setError(friendly(e, 'That didn’t go through. Try again.'));
            }
            await refresh();
          };
          return (
            <Dialog
              title={sharing.isPublic ? `“${sharing.name}” is public` : `Make “${sharing.name}” public?`}
              onClose={() => setSharing(null)}
              footer={
                sharing.isPublic ? (
                  <>
                    <button
                      className="btn danger-text"
                      onClick={() => void setPublic(false)}
                      data-testid="make-private"
                    >
                      Make private
                    </button>
                    <button className="btn primary" onClick={() => setSharing(null)}>
                      Done
                    </button>
                  </>
                ) : (
                  <>
                    <button className="btn" onClick={() => setSharing(null)}>
                      Cancel
                    </button>
                    <button className="btn primary" onClick={() => void setPublic(true)} data-testid="make-public">
                      Make public
                    </button>
                  </>
                )
              }
            >
              {sharing.isPublic ? (
                <>
                  <p>
                    Anyone with this link sees the published version of the public maps at {sharing.site}, without
                    signing in.
                  </p>
                  <div className="share-link">
                    <input
                      readOnly
                      value={link}
                      aria-label="Public link"
                      onFocus={(e) => e.currentTarget.select()}
                      data-testid="public-link"
                    />
                    <button
                      className="btn"
                      onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true))}
                    >
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </>
              ) : (
                <p>
                  Anyone with the site’s public link will see the published version of this map, without signing in.
                  Drafts and unpublished changes stay private.
                </p>
              )}
            </Dialog>
          );
        })()}
      {purging && (
        <ConfirmDialog
          title={`Permanently delete “${purging.name}”?`}
          confirmLabel="Delete forever"
          danger
          onCancel={() => setPurging(null)}
          onConfirm={async () => {
            setPurging(null);
            await act(() => repo.purgeMap(purging.id));
          }}
          message={<p>This removes the map and all of its versions. It can’t be undone.</p>}
        />
      )}
    </div>
  );
}
