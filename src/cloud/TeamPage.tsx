import { useTr, tr } from '../i18n/appText';
import { useEffect, useState } from 'react';
import { isAppPage } from '../model/appPages';
import { AppHeader } from '../home/AppHeader';
import { useRoute } from '../router';
import { ConfirmDialog } from '../ui/Dialog';
import { Icon } from '../ui/icons';
import { MoreMenu } from '../ui/MoreMenu';
import { Toast } from '../ui/Toast';
import { PeopleTable } from './PeopleTable';
import { SiteLimit } from './SiteLimit';
import { useMotion } from '../ui/motion';
import { friendly, supabase } from './client';
import { publicSiteLink } from './PublicSitePage';
import { RenameForm } from './rename';
import { canManageCompany, type Membership, type Role } from './session';
import type { LanguageCode } from '../i18n/languages';
import { PictureSpaceNote } from './PictureSpaceNote';
import {
  cleanSlug,
  describe,
  sendAccessEmail,
  type Access,
  type ManagerRequest,
  type Member,
  plannedAccess,
  shortLink,
  siteLink,
  inviteText,
  type Site,
} from './teamAccess';
import {
  GiveAccessForm,
  ManagerRequests,
  MoveMemberDialog,
  RemoveMemberDialog,
  ReplaceAccessDialog,
} from './TeamPanels';
export { shortLink, siteLink } from './teamAccess';

/** What the page last showed for a company, so coming back to it draws at once while it reloads. */
interface TeamData {
  sites: Site[];
  codes: Record<string, string>;
  members: Member[] | null;
  maxSites: number | null;
  requests: ManagerRequest[];
  publicSites: Set<string>;
}
const lastSeen = new Map<string, TeamData>();

/**
 * Sites and people for one company. Access is given by email to specific
 * sites; each site has a link for its managers and a code for employees.
 */
export function TeamPage({
  membership,
  email: myEmail = '',
  nav,
  account,
  onRequestsChanged,
  onRenamed,
  canBuyLocations = false,
}: {
  /** The Billing page is on, so more locations can be bought there. */
  canBuyLocations?: boolean;
  membership: Membership;
  email?: string;
  nav: React.ReactNode;
  account: React.ReactNode;
  onRequestsChanged?: () => void;
  /** The company was renamed: the header and account menu read the name from access, so reload it. */
  onRenamed?: () => void;
}) {
  const t = useTr();
  const company = membership.companyId;
  const full = canManageCompany(membership);
  const seenKey = `${myEmail}:${company}:${membership.role}:${membership.siteIds?.join(',') ?? '*'}`;
  const [seen] = useState(() => lastSeen.get(seenKey));
  const [sites, setSites] = useState<Site[]>(seen?.sites ?? []);
  const [codes, setCodes] = useState<Record<string, string>>(seen?.codes ?? {});
  const [members, setMembers] = useState<Member[] | null>(seen?.members ?? null);
  const [email, setEmail] = useState('');
  const [emailLang, setEmailLang] = useState<LanguageCode>('en');
  const [access, setAccess] = useState<Access>('site-manager');
  const [siteId, setSiteId] = useState(seen?.sites[0]?.id ?? '');
  const [newSite, setNewSite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** The app sends no access email of its own, so after Give access there is a message ready to paste. */
  const [invite, setInvite] = useState<{ note: string; text: string } | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [rotating, setRotating] = useState<Site | null>(null);
  const [editingLink, setEditingLink] = useState<{ id: string; value: string } | null>(null);
  const [maxSites, setMaxSites] = useState<number | null>(seen?.maxSites ?? null);
  const [requests, setRequests] = useState<ManagerRequest[]>(seen?.requests ?? []);
  const [moving, setMoving] = useState<{ member: Member; from: string; to: string } | null>(null);
  const [replacing, setReplacing] = useState<{ member: Member; role: Role; ids: string[] | null } | null>(null);
  /** Sites with at least one public, live map: only those have a public link worth sending. */
  const [publicSites, setPublicSites] = useState<Set<string>>(seen?.publicSites ?? new Set());
  const { query } = useRoute();
  const motion = useMotion();
  const listMotion = useMotion();
  const requestMotion = useMotion();
  const peopleCard = useMotion();
  const accessForm = useMotion();
  const [find, setFind] = useState(() => query.get('q') ?? '');
  const [renamingCompany, setRenamingCompany] = useState(false);
  const [renamingSite, setRenamingSite] = useState<string | null>(null);
  /** The new company name, shown until the reloaded access carries it. */
  const [newName, setNewName] = useState<{ id: string; name: string } | null>(null);
  const companyName = newName?.id === company ? newName.name : membership.companyName;
  const f = find.trim().toLowerCase();
  const shownSites = f
    ? sites.filter((x) => x.name.toLowerCase().includes(f) || x.slug.includes(f) || codes[x.id]?.toLowerCase() === f)
    : sites;

  const saveLink = async () => {
    if (!editingLink) return;
    const slug = cleanSlug(editingLink.value);
    if (!slug) return setError(tr('Use letters and numbers in the link name.'));
    if (isAppPage(slug))
      return setError(
        t('“{slug}” is used by the app itself. Try another, e.g. {example}.', {
          slug,
          example: `${slug}-${cleanSlug(sites.find((x) => x.id === editingLink.id)?.name ?? 'site') || 'site'}`,
        }),
      );
    const r = await supabase!.from('facilities').update({ slug }).eq('id', editingLink.id).select('slug');
    if (r.error) {
      return setError(
        /duplicate key/i.test(r.error.message)
          ? t('“{slug}” is already taken by another site. Try adding the city, e.g. {example}.', {
              slug,
              example: `${slug}-miami`,
            })
          : /check constraint/i.test(r.error.message)
            ? t('“{slug}” can’t be used as a link name. Try another.', { slug })
            : friendly(r.error),
      );
    }
    if (!r.data?.length) return setError(tr('Only owners and regional managers can change site links.'));
    setEditingLink(null);
    setNote(t('Site link changed. The old link no longer works.'));
    await load();
  };

  /** Everything the page shows, asked for at once and shown together, so the page fills in one step rather than in waves. */
  const load = async () => {
    const db = supabase!;
    const s = await db.from('facilities').select('id, name, slug, address').eq('company_id', company).order('name');
    if (s.error) return setError(friendly(s.error));
    const list = (s.data ?? []) as Site[];
    const mine = membership.siteIds === null ? list : list.filter((x) => membership.siteIds!.includes(x.id));
    const [codeList, pub, contract, pending, m] = await Promise.all([
      Promise.all(
        mine.map(async (x) => {
          const r = await db.rpc('get_join_code', { p_facility: x.id });
          return [x.id, r.error ? null : (r.data as string)] as const;
        }),
      ),
      db
        .from('maps')
        .select('facility_id, is_public, published_maps(map_id)')
        .eq('company_id', company)
        .eq('is_public', true)
        .is('deleted_at', null),
      full ? db.from('companies').select('max_sites').eq('id', company).maybeSingle() : null,
      full
        ? db
            .from('manager_requests')
            .select('id, email, facility_id, note, created_at')
            .eq('company_id', company)
            .eq('status', 'pending')
            .order('created_at')
        : null,
      db.rpc('list_members', { p_company: company }),
    ]);
    const pubRows = (pub.data ?? []) as unknown as {
      facility_id: string;
      is_public: boolean;
      published_maps: unknown;
    }[];
    const next: TeamData = {
      sites: mine,
      codes: Object.fromEntries(codeList.filter((c): c is readonly [string, string] => c[1] !== null)),
      publicSites: new Set(pubRows.filter((r) => r.is_public && r.published_maps).map((r) => r.facility_id)),
      maxSites: (contract?.data as { max_sites: number | null } | null | undefined)?.max_sites ?? null,
      requests: (pending?.data ?? []) as ManagerRequest[],
      members: m.error ? members : (m.data as Member[]),
    };
    setSites(next.sites);
    setSiteId((cur) => cur || mine[0]?.id || '');
    setCodes(next.codes);
    setPublicSites(next.publicSites);
    setMaxSites(next.maxSites);
    setRequests(next.requests);
    if (m.error) setError(friendly(m.error));
    else setMembers(next.members);
    lastSeen.set(seenKey, next);
  };
  useEffect(() => {
    void load();
  }, [company]);

  const grant = async (who: string, role: Role, ids: string[] | null, changed: boolean) => {
    const r = await supabase!.rpc('add_member', {
      p_company: company,
      p_email: who,
      p_role: role,
      p_facility_ids: ids,
    });
    if (r.error) return setError(friendly(r.error));
    const what = describe({ email: who, role, facility_ids: ids, user_id: null, pending: false }, sites);
    const msg = changed
      ? t('{who}’s access is now {what}.', { who, what })
      : r.data === 'added'
        ? t('{who} now has access. Send them the site link.', { who })
        : t('{who} will get access as soon as they sign in with that email. Send them the site link.', { who });
    // Once the email has gone, the note says so instead of asking them to send the link.
    const emailed = changed
      ? msg
      : r.data === 'added'
        ? t('{who} now has access. We’ve emailed them where to go and how to sign in.', { who })
        : t(
            '{who} will get access as soon as they sign in with that email. We’ve emailed them where to go and how to sign in.',
            { who },
          );
    setNote(msg);
    // A ready-to-send message for the person: where to go and how to sign in.
    setInvite({ note: msg, text: inviteText({ lang: emailLang, role, ids, sites, companyName, who }) });
    setEmail('');
    await load();
    // Email them too (worker/index.js, /api/access). If that isn't available, the copy button stays the way to tell them.
    if (!changed && (await sendAccessEmail(company, who, emailLang))) {
      const sent = emailed;
      setNote(sent);
      setInvite((i) => (i ? { ...i, note: sent } : i));
    }
  };

  const add = async () => {
    setError(null);
    setNote(null);
    const role: Role = access === 'employee' ? 'employee' : 'manager';
    const scope = access === 'regional' ? null : [siteId];
    const who = email.trim().toLowerCase();
    // Someone who already has access: a person has one role per company, so adding them again
    // changes what they have. Add the site when it's the same role; otherwise say what changes first.
    const existing = members?.find((m) => m.email.toLowerCase() === who);
    if (!existing) return grant(who, role, scope, false);
    if (existing.role === 'owner') return setError(t('{who} is an account lead and already has every site.', { who }));
    if (!full && existing.facility_ids?.some((id) => !sites.some((x) => x.id === id)))
      return setError(
        t('{who} also has access at sites you don’t manage. Ask an owner or regional manager to change it.', { who }),
      );
    const plan = plannedAccess(existing, role, scope);
    if (plan.same)
      return setNote(t('{who} already has that access: {describe}.', { who, describe: describe(existing, sites) }));
    if (plan.takesAway) return setReplacing({ member: existing, role, ids: plan.ids });
    return grant(who, role, plan.ids, true);
  };

  /** What a site manager's Remove takes away: everything, or only their own sites when the person works at others too. */
  const mySites = membership.siteIds;
  const onlyMySites = (m: Member) =>
    !!mySites && !!m.facility_ids && m.facility_ids.some((id) => !mySites.includes(id));
  const canRemove = (m: Member) => {
    if (myEmail && m.email.toLowerCase() === myEmail.toLowerCase()) return false;
    if (m.role === 'owner') return membership.role === 'owner';
    if (full) return true;
    return m.role === 'employee' && !!m.facility_ids && m.facility_ids.some((id) => mySites?.includes(id));
  };

  const remove = async (m: Member) => {
    const r =
      m.pending || !m.user_id
        ? await supabase!.rpc('cancel_invitation', { p_company: company, p_email: m.email })
        : await supabase!.rpc('remove_member', { p_company: company, p_user: m.user_id });
    setRemoving(null);
    if (r.error) return setError(friendly(r.error));
    await load();
  };

  const decide = async (q: ManagerRequest, approve: boolean) => {
    setError(null);
    setNote(null);
    const r = await supabase!.rpc('decide_manager_request', { p_request: q.id, p_approve: approve });
    if (r.error) return setError(friendly(r.error));
    const where = sites.find((x) => x.id === q.facility_id)?.name ?? 'the site';
    setNote(
      approve
        ? t('{email} is now the site manager of {where}.', { email: q.email, where })
        : t('Request from {email} denied. Their access didn’t change.', { email: q.email }),
    );
    onRequestsChanged?.();
    await load();
  };

  const move = async () => {
    if (!moving) return;
    const { member, from, to } = moving;
    setMoving(null);
    const r = await supabase!.rpc('move_member', { p_company: company, p_email: member.email, p_from: from, p_to: to });
    if (r.error) return setError(friendly(r.error));
    const name = (id: string) => sites.find((x) => x.id === id)?.name ?? 'a site';
    setNote(
      t('{email} moved from {name} to {name2}. Their next visit opens {name3}.', {
        email: member.email,
        name: name(from),
        name2: name(to),
        name3: name(to),
      }),
    );
    await load();
  };

  const atLimit = maxSites !== null && sites.length >= maxSites;

  const addSite = async () => {
    const r = await supabase!.from('facilities').insert({ company_id: company, name: newSite.trim() });
    if (r.error) return setError(friendly(r.error));
    setNewSite('');
    await load();
  };

  const rotate = async (s: Site) => {
    setRotating(null);
    const r = await supabase!.rpc('rotate_join_code', { p_facility: s.id });
    if (r.error) return setError(friendly(r.error));
    setCodes((c) => ({ ...c, [s.id]: r.data as string }));
  };

  const copy = (text: string, copied: string) => {
    void navigator.clipboard?.writeText(text).then(
      () => setNote(copied),
      () => setNote(text),
    );
  };

  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className="home-main team" ref={motion}>
        <div className="page-head">
          {renamingCompany ? (
            <RenameForm
              kind="company"
              id={company}
              current={companyName}
              onCancel={() => setRenamingCompany(false)}
              onDone={(name) => {
                setRenamingCompany(false);
                setNewName({ id: company, name });
                setNote(t('The company is now called {name}.', { name }));
                onRenamed?.();
              }}
            />
          ) : (
            <h2>
              {t('Sites and people')} <span className="page-sub">{companyName}</span>
              {full && (
                <button
                  className="link rename-link"
                  onClick={() => setRenamingCompany(true)}
                  data-testid="rename-company"
                >
                  {t('Rename')}
                </button>
              )}
            </h2>
          )}
          <input
            type="search"
            className="page-search"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            placeholder={t('Search sites, people or a join code')}
            aria-label={t('Search sites and people')}
            data-testid="team-search"
          />
        </div>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        {/* After Give access the message to send stays in the page with its Copy button; other results are a passing notice. */}
        {note && invite?.note === note ? (
          <div className="ok-text invite-note" role="status">
            <span>{note}</span>
            <button
              className="btn small"
              onClick={() => copy(invite.text, t('Invite message copied.'))}
              data-testid="copy-invite"
            >
              {t('Copy invite message')}
            </button>
          </div>
        ) : (
          <Toast note={note} onClose={() => setNote(null)} />
        )}

        <div className="team-cols">
          <div className="team-col">
            <section className="panel-card">
              <h3>{t('Sites')}</h3>
              <p className="muted small">
                {t(
                  'Send managers their site link. It only works for emails you’ve added below. Employees join a single site with its code and can only view published maps. A site gets a public link (no sign-in) once one of its live maps is made public on the Maps page.',
                )}
              </p>
              <ul className="site-list" ref={listMotion}>
                {f && shownSites.length === 0 && (
                  <li className="muted small">{t('No site matches “{search}”.', { search: find.trim() })}</li>
                )}
                {shownSites.map((s) => (
                  <li key={s.id} data-testid={`team-site-${s.name}`}>
                    <span className="site-name">
                      {renamingSite === s.id ? (
                        <RenameForm
                          kind="site"
                          id={s.id}
                          current={s.name}
                          others={sites.filter((x) => x.id !== s.id).map((x) => x.name)}
                          onCancel={() => setRenamingSite(null)}
                          onDone={(name) => {
                            setRenamingSite(null);
                            setNote(t('Site renamed to {name}. Its link and join code stay the same.', { name }));
                            void load();
                          }}
                        />
                      ) : (
                        <strong>{s.name}</strong>
                      )}
                      {s.address && <span className="muted small">{s.address}</span>}
                      {editingLink?.id === s.id ? (
                        <form
                          className="link-edit"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void saveLink();
                          }}
                        >
                          <span className="muted small">…/#/</span>
                          <input
                            autoFocus
                            value={editingLink.value}
                            maxLength={50}
                            aria-label={t('Link name')}
                            data-testid="slug-input"
                            onChange={(e) => setEditingLink({ id: s.id, value: e.target.value })}
                          />
                          <button className="btn small primary">{t('Save')}</button>
                          <button type="button" className="btn small" onClick={() => setEditingLink(null)}>
                            {t('Cancel')}
                          </button>
                          <span className="muted small link-warning" data-testid="slug-warning">
                            {t(
                              'Printed QR signs and links already shared with the old name stop working. Print new signs after you change it.',
                            )}
                          </span>
                        </form>
                      ) : (
                        <span className="muted small site-url">{shortLink(siteLink(s.slug))}</span>
                      )}
                    </span>
                    <span className="site-actions">
                      {codes[s.id] && (
                        <span className="code-chip" title={t('Employee join code')}>
                          {codes[s.id]}
                        </span>
                      )}
                      <button className="btn small" onClick={() => copy(siteLink(s.slug), t('Site link copied.'))}>
                        {t('Copy link')}
                      </button>
                      <MoreMenu
                        label={t('More for {name}', { name: s.name })}
                        testId={`more-site-${s.name}`}
                        items={[
                          ...(publicSites.has(s.id)
                            ? [
                                {
                                  label: t('Copy public link'),
                                  onClick: () => copy(publicSiteLink(s.slug), t('Public link copied.')),
                                  title: t('Opens this site’s public maps without signing in.'),
                                  testId: `public-link-${s.name}`,
                                },
                              ]
                            : []),
                          ...(full && renamingSite !== s.id
                            ? [{ label: t('Rename'), onClick: () => setRenamingSite(s.id), testId: `rename-${s.name}` }]
                            : []),
                          ...(full && editingLink?.id !== s.id
                            ? [
                                {
                                  label: t('Edit link'),
                                  onClick: () => setEditingLink({ id: s.id, value: s.slug }),
                                  testId: `edit-link-${s.name}`,
                                },
                              ]
                            : []),
                          ...(codes[s.id]
                            ? [
                                {
                                  label: t('New join code'),
                                  onClick: () => setRotating(s),
                                  testId: `new-code-${s.name}`,
                                },
                              ]
                            : []),
                        ]}
                      />
                    </span>
                  </li>
                ))}
              </ul>
              {full && maxSites !== null && <SiteLimit count={sites.length} max={maxSites} canBuy={canBuyLocations} />}
              {full && <PictureSpaceNote companyId={company} />}
              {full && !atLimit && (
                <form
                  className="inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addSite();
                  }}
                >
                  <input
                    value={newSite}
                    onChange={(e) => setNewSite(e.target.value)}
                    placeholder={t('Site Name')}
                    maxLength={120}
                  />
                  <button className="btn" disabled={!newSite.trim()}>
                    <Icon name="plus" size={14} /> {t('Add site')}
                  </button>
                </form>
              )}
            </section>

            {full && requests.length > 0 && (
              <ManagerRequests requests={requests} sites={sites} decide={decide} listRef={requestMotion} />
            )}
          </div>
          <div className="team-col">
            <GiveAccessForm
              email={email}
              setEmail={setEmail}
              emailLang={emailLang}
              setEmailLang={setEmailLang}
              access={access}
              setAccess={setAccess}
              siteId={siteId}
              setSiteId={setSiteId}
              sites={sites}
              full={full}
              onAdd={() => void add()}
              formRef={accessForm}
            />
          </div>
        </div>

        <section className="panel-card" ref={peopleCard}>
          <h3>{t('People')}</h3>
          <PeopleTable
            people={members}
            sites={sites}
            find={f}
            actions={(m) => [
              ...(full && m.role !== 'owner' && m.facility_ids !== null && sites.length > 1
                ? [
                    {
                      label: t('Move to another site'),
                      testId: `move-${m.email}`,
                      onClick: () =>
                        setMoving({
                          member: m,
                          from: m.facility_ids![0],
                          to: sites.find((x) => !m.facility_ids!.includes(x.id))?.id ?? '',
                        }),
                    },
                  ]
                : []),
              ...(canRemove(m)
                ? [
                    {
                      label: onlyMySites(m) ? t('Remove from my sites') : t('Remove access'),
                      danger: true,
                      testId: `remove-${m.email}`,
                      onClick: () => setRemoving(m),
                    },
                  ]
                : []),
            ]}
          />
        </section>
      </main>
      {removing && (
        <RemoveMemberDialog
          member={removing}
          losesOnly={
            onlyMySites(removing)
              ? removing
                  .facility_ids!.filter((id) => mySites!.includes(id))
                  .map((id) => sites.find((x) => x.id === id)?.name ?? 'your site')
              : null
          }
          onCancel={() => setRemoving(null)}
          onConfirm={() => void remove(removing)}
        />
      )}
      {moving && <MoveMemberDialog moving={moving} setMoving={setMoving} sites={sites} onMove={() => void move()} />}
      {replacing && (
        <ReplaceAccessDialog
          replacing={replacing}
          sites={sites}
          onCancel={() => setReplacing(null)}
          onConfirm={() => {
            const x = replacing;
            setReplacing(null);
            void grant(x.member.email, x.role, x.ids, true);
          }}
        />
      )}
      {rotating && (
        <ConfirmDialog
          title={t('New code for {name}?', { name: rotating.name })}
          confirmLabel={t('Make new code')}
          onCancel={() => setRotating(null)}
          onConfirm={() => void rotate(rotating)}
          message={<p>{t('The old code stops working. People who already joined keep their access.')}</p>}
        />
      )}
    </div>
  );
}
