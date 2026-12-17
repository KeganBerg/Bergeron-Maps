import { T } from '../i18n/T';
import { useTr } from '../i18n/appText';
import { CompanySetupPage, useNeedsSetup } from './CompanySetupPage';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdminPage,
  BrandingPage,
  EditorPage,
  EulaPage,
  preloadAdmin,
  preloadTeam,
  SupportPage,
  TeamPage,
  TrainingPage,
} from '../lazyPages';
import { AppHeader } from '../home/AppHeader';
import { HomePage } from '../home/HomePage';
import { navigate, useRoute } from '../router';
import { courseFor } from '../model/lessons';
import { sectionOf, workspaceSections } from '../model/workspace';
import { openTickets } from '../ui/Help';
import { WorkspaceNav } from '../ui/Workspace';
import { ViewerPage } from '../viewer/ViewerPage';
import { AccountMenu, recordCompanyUse } from './AccountMenu';
import { LanguagePicker } from '../ui/LanguagePicker';
import { setSupportCompany } from './SupportTicket';
import { useBilling } from './billing';
import { useBranding } from './brandingStore';
import { BillingPage } from './BillingPage';
import { supabase } from './client';
import { MyLocationsPage } from './MyLocationsPage';
import { QuickSwitcher } from './QuickSwitcher';
import { canEdit, canManageCompany, useSession } from './session';
import { useRememberLanguage } from './rememberLanguage';
import { SignInPage, takeReturnRoute } from './SignInPage';
import { forgetSentEmail } from './sentEmail';
import { useHandoffState } from './linkHandoff';
import { useTrainingProgress } from './trainingStore';
import { usePeopleCount } from './usePeopleCount';
import { LESSONS } from '../model/lessons';
import { lessonsLeft } from '../model/trainingProgress';
import { SupabaseRepository } from './supabaseRepository';
import { useSiteLink } from './useSiteLink';
import { EulaGate, useEula } from './EulaGate';
import { useLoadMaintenance } from './MaintenanceNotice';

const COMPANY_KEY = 'bm.company';
const readCompany = () => {
  try {
    return localStorage.getItem(COMPANY_KEY);
  } catch {
    return null;
  }
};

/**
 * Online mode. Every screen is driven by the signed-in person's memberships:
 * a site link (#/site/:id) only narrows what they see, it never grants access.
 */
export function OnlineApp() {
  const t = useTr();
  const s = useSession();
  const { parts, query } = useRoute();
  const [companyId, setCompanyId] = useState(readCompany);
  // A tab opened from the sign-in email that handed the link to the tab the person started in stays on
  // the sign-in screen ("You're signed in"), even though it picks up the sign-in too.
  const handingOver = useHandoffState() !== 'idle';
  useRememberLanguage(s.session);
  // Everyone signed in agrees to the End User License Agreement once, before anything else.
  const eula = useEula(s.session?.user.id ?? null);
  // The scheduled maintenance notice under the top bar (MaintenanceNotice.tsx).
  useLoadMaintenance(!!s.session);

  // After the email link brings someone back, return them to where they started (e.g. their site link).
  useEffect(() => {
    // The tab the person started in takes them back to where they were, not the tab the email opened.
    if (!s.session || handingOver) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('code')) {
      url.searchParams.delete('code');
      window.history.replaceState(null, '', url.toString());
    }
    // Signed in: a reload no longer needs to come back on "Check your email".
    forgetSentEmail();
    const back = takeReturnRoute();
    if (back && back !== '/') navigate(back);
  }, [!!s.session, handingOver]);

  // The link in a support reply email (#/tickets/<id>) opens that ticket under Help and support, over Maps.
  useEffect(() => {
    if (!s.session || parts[0] !== 'tickets') return;
    navigate('/');
    openTickets(parts[1]);
  }, [!!s.session, parts[0], parts[1]]);

  // Bergeron Maps admins start on All accounts, their dashboard, not inside one of the companies
  // they belong to (test purchases make them the account lead of placeholder companies). Only the
  // first screen after the page opens; a link to somewhere else, or Maps clicked later, still works.
  const landed = useRef(false);
  useEffect(() => {
    if (s.loading || !s.session || landed.current) return;
    landed.current = true;
    const hash = window.location.hash.replace(/^#/, '');
    if (s.isAdmin && (hash === '' || hash === '/')) navigate('/admin');
  }, [s.loading, !!s.session]);

  const {
    linkKey,
    resolving,
    siteId: siteParam,
    companyId: siteCompany,
    failed: siteFailed,
    retry,
  } = useSiteLink(parts, !!s.session && !s.loading);
  const membership = useMemo(() => {
    if (!s.memberships.length) return undefined;
    if (siteParam && siteCompany) {
      const bySite = s.memberships.find((m) => m.companyId === siteCompany);
      if (bySite) return bySite;
    }
    return s.memberships.find((m) => m.companyId === companyId) ?? s.memberships[0];
  }, [s.memberships, companyId, siteParam, siteCompany]);
  const repo = useMemo(
    () => (membership ? new SupabaseRepository(supabase!, membership.companyId, siteParam) : null),
    [membership, siteParam],
  );

  // Open manager requests, shown on the Sites & people tab for the people who can answer them.
  const [requests, setRequests] = useState(0);
  // Videos left to watch, shown as a count on Training in the side bar.
  const training = useTrainingProgress();
  const [requestsTick, setRequestsTick] = useState(0);
  const answersRequests = !!membership && canManageCompany(membership);
  useEffect(() => {
    if (!answersRequests || !membership) return setRequests(0);
    let alive = true;
    supabase!
      .from('manager_requests')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', membership.companyId)
      .eq('status', 'pending')
      .then(({ count }) => {
        if (alive) setRequests(count ?? 0);
      });
    return () => {
      alive = false;
    };
  }, [answersRequests, membership?.companyId, parts[0], requestsTick]);

  // A company opened by an online order starts with a placeholder site: its account lead sets the
  // company up (names and addresses) before anything else. Bergeron Maps admins never get this
  // screen, even in a company they lead (a test purchase): they set companies up from All accounts.
  const [setupTick, setSetupTick] = useState(0);
  // Only the account lead's home shows the checklist, so only they ask who has access.
  const leadsHome = membership?.role === 'owner' && !siteParam && parts[0] === undefined;
  const people = usePeopleCount(leadsHome ? membership!.companyId : null);
  const setupDue = useNeedsSetup(
    membership?.companyId ?? null,
    membership?.role === 'owner' && !siteParam && !s.isAdmin,
    setupTick,
  );

  // Billing shows for the account lead of a company opened by an order, once live payments are on.
  const billing = useBilling(membership?.companyId ?? null, membership?.role === 'owner' && !siteParam);
  // Branding shows for the account lead once the white-label add-on is turned on (cloud/BrandingPage.tsx).
  const branding = useBranding(membership?.role === 'owner' ? membership.companyId : null);
  const brandingOn = membership?.role === 'owner' && !siteParam && branding.branding.enabled;

  // Fetch the code for the tabs this person can open while they look at the current one.
  const mayEdit = !!membership && canEdit(membership);
  useEffect(() => {
    if (!mayEdit && !s.isAdmin) return;
    const go = () => {
      if (mayEdit) preloadTeam();
      if (s.isAdmin) preloadAdmin();
    };
    if ('requestIdleCallback' in window) {
      const h = window.requestIdleCallback(go);
      return () => window.cancelIdleCallback(h);
    }
    const t = setTimeout(go, 1500);
    return () => clearTimeout(t);
  }, [mayEdit, s.isAdmin]);

  // The agreement can be read without signing in: the "I agree" screen links to it.
  if (parts[0] === 'eula') return <EulaPage />;
  if (handingOver || (!s.loading && !s.session)) return <SignInPage siteLink={!!linkKey} />;
  if (s.loading || eula.state === 'checking' || (resolving && s.memberships.length))
    return (
      <div className="page-message">
        <p>{t('Loading…')}</p>
      </div>
    );
  // A failed lookup must not look like "you have no access".
  if (s.error && !s.memberships.length)
    return (
      <div className="page-message" role="alert">
        <p>{t('Your sites couldn’t be loaded. Check your connection and try again.')}</p>
        <button className="btn" onClick={s.reload}>
          {t('Try again')}
        </button>
      </div>
    );
  if (eula.state === 'new' || eula.state === 'changed')
    return (
      <EulaGate
        state={eula.state}
        companyId={membership?.companyId ?? null}
        siteId={siteParam ?? null}
        onAgreed={eula.agreed}
      />
    );
  const switchCompany = (id: string, to = '/') => {
    recordCompanyUse(id);
    try {
      localStorage.setItem(COMPANY_KEY, id);
    } catch {
      /* stays for this visit */
    }
    setCompanyId(id);
    navigate(to);
  };
  // Ctrl K jumps to any company, site or map from every page an admin can open (cloud/QuickSwitcher.tsx).
  const switcher = s.isAdmin ? <QuickSwitcher email={s.email ?? ''} onOpen={switchCompany} /> : null;
  const screen = (() => {
    // The globe sits beside the account menu on every signed-in page, so the whole app can switch language.
    const accountMenu = (
      <>
        <LanguagePicker compact />
        <AccountMenu
          email={s.email ?? ''}
          memberships={s.memberships}
          current={membership}
          onSwitch={switchCompany}
          showLocations={!s.isAdmin && !s.memberships.some(canEdit)}
        />
      </>
    );
    const editor = !!membership && canEdit(membership);
    // Support tickets are for the people who manage the company (cloud/SupportTicket.tsx).
    setSupportCompany(editor && membership ? { id: membership.companyId, name: membership.companyName } : null);
    const sections = workspaceSections({
      editor,
      setupDue: !!setupDue,
      billing: billing.kind === 'on' || billing.kind === 'failed',
      branding: brandingOn,
      isAdmin: s.isAdmin,
    });
    const nav = sections.length ? (
      <WorkspaceNav
        sections={sections}
        current={sectionOf(parts[0])}
        requests={requests}
        trainingLeft={lessonsLeft(training, LESSONS)}
      />
    ) : undefined;

    // Every site this person joined, in any company, and the place to join another with a code.
    const accessKey = s.memberships.map((m) => `${m.companyId}:${m.role}:${m.siteIds?.join(',') ?? '*'}`).join('|');
    const locations = (
      <MyLocationsPage
        email={s.email ?? ''}
        account={accountMenu}
        nav={nav}
        accessKey={accessKey}
        onChanged={s.refresh}
        openOnlyMap={parts[0] !== 'locations'}
      />
    );
    if (parts[0] === 'locations') return locations;
    // Training (Bergeron Maps University): the managers' course for anyone who can change a map anywhere,
    // the employees' course (view only: finding spaces, directions, sites) for everyone else.
    if (parts[0] === 'training')
      return (
        <TrainingPage
          nav={nav}
          account={accountMenu}
          part={parts[1]}
          email={s.email ?? ''}
          company={membership?.companyName ?? ''}
          own={courseFor(s.isAdmin || s.memberships.some(canEdit))}
        />
      );
    // Support tickets: our team answers what customers sent from Help and support.
    if (parts[0] === 'support' && s.isAdmin) return <SupportPage nav={nav} account={accountMenu} ticket={parts[1]} />;
    if (s.isAdmin && (parts[0] === 'admin' || !membership))
      return (
        <AdminPage nav={nav} account={accountMenu} email={s.email ?? ''} onOpen={switchCompany} onCreated={s.refresh} />
      );
    if (!membership || !repo) return locations;

    if (parts[0] === 'view' && parts[1])
      return (
        <ViewerPage key={parts[1]} mapId={parts[1]} repo={repo} preview={editor && query.get('preview') === '1'} />
      );
    if (parts[0] === 'edit' && parts[1] && editor)
      return <EditorPage key={parts[1]} mapId={parts[1]} repo={repo} sections={sections} />;
    if (parts[0] === 'team' && editor)
      return (
        <TeamPage
          membership={membership}
          email={s.email ?? ''}
          nav={nav}
          account={accountMenu}
          onRequestsChanged={() => setRequestsTick((t) => t + 1)}
          onRenamed={s.refresh}
          canBuyLocations={billing.kind === 'on'}
        />
      );
    if (parts[0] === 'billing' && membership.role === 'owner' && billing.kind !== 'off')
      return (
        <BillingPage
          companyId={membership.companyId}
          companyName={membership.companyName}
          state={billing}
          nav={nav}
          account={accountMenu}
          added={query.get('added')}
        />
      );

    if (parts[0] === 'branding' && brandingOn)
      return (
        <BrandingPage
          companyId={membership.companyId}
          companyName={membership.companyName}
          branding={branding.branding}
          onSaved={branding.reload}
          nav={nav}
          account={accountMenu}
        />
      );
    // Opening #/branding directly: wait for the branding row rather than show the Maps page first.
    if (parts[0] === 'branding' && membership.role === 'owner' && !branding.loaded)
      return (
        <div className="page-message">
          <p>{t('Loading…')}</p>
        </div>
      );

    if (linkKey && !siteParam && siteFailed)
      return (
        <div className="page-message" role="alert">
          <p>{t('This site link couldn’t be opened. Check your connection and try again.')}</p>
          <button className="btn" onClick={retry}>
            {t('Try again')}
          </button>
        </div>
      );
    if (linkKey && !siteParam)
      return (
        <div className="home">
          <AppHeader nav={nav}>{accountMenu}</AppHeader>
          <main className="signin">
            <div className="signin-card">
              <h2>{t('This site link isn’t available to you')}</h2>
              <p>
                <T
                  text="You’re signed in as {email}. Check the link, or ask your admin to add this email to the site and then open the link again."
                  email={<strong>{s.email}</strong>}
                />
              </p>
              <button className="btn" onClick={() => navigate('/')}>
                {t('Go to my sites')}
              </button>
            </div>
          </main>
        </div>
      );

    if (!editor) return locations;
    if (setupDue === null && membership.role === 'owner' && !siteParam)
      return (
        <div className="page-message">
          <p>{t('Loading…')}</p>
        </div>
      );
    if (setupDue)
      return (
        <CompanySetupPage
          companyId={membership.companyId}
          nav={nav}
          account={accountMenu}
          onDone={() => {
            setSetupTick((t) => t + 1);
            s.refresh();
          }}
        />
      );
    return (
      <HomePage
        key={`${membership.companyId}:${siteParam ?? ''}`}
        repo={repo}
        nav={nav}
        headerExtra={accountMenu}
        banner={null}
        title={siteParam ? t('Your site') : t('{company} sites', { company: membership.companyName })}
        canAddSite={canManageCompany(membership) && !siteParam}
        gettingStarted={membership.role === 'owner' && !siteParam}
        people={people}
        startNewMap={query.get('start') === 'map'}
        company={membership.companyName}
      />
    );
  })();
  return (
    <>
      {screen}
      {switcher}
    </>
  );
}
