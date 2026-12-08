import { useTr } from './i18n/appText';
import { lazy, Suspense, type ComponentProps, type ReactNode } from 'react';
import { AppHeader } from './home/AppHeader';

/**
 * Pages most visitors never open load on first use, so the map viewer (what
 * employees and public links open, often on a phone) downloads less code.
 * While a page's code arrives, the same placeholder the page itself shows
 * while it loads is on screen, so nothing looks different.
 */
const Editor = lazy(() => import('./editor/EditorPage').then((m) => ({ default: m.EditorPage })));

export function EditorPage(props: ComponentProps<typeof Editor>) {
  const t = useTr();
  return (
    <Suspense
      fallback={
        <div className="page-message">
          <p>{t('Opening map…')}</p>
        </div>
      }
    >
      <Editor {...props} />
    </Suspense>
  );
}

/** Starts downloading the editor ahead of time (when someone is likely to open it next). */
export const preloadEditor = () => void import('./editor/EditorPage');

/*
 * Pages only Bergeron Maps admins (All accounts) and company managers (Sites &
 * people, Training) open. Employees opening a map on a phone never download them.
 */
const Admin = lazy(() => import('./cloud/AdminPage').then((m) => ({ default: m.AdminPage })));
const Team = lazy(() => import('./cloud/TeamPage').then((m) => ({ default: m.TeamPage })));
const Training = lazy(() => import('./cloud/TrainingPage').then((m) => ({ default: m.TrainingPage })));
const Support = lazy(() => import('./cloud/SupportPage').then((m) => ({ default: m.SupportPage })));
/** Only white-label account leads open Branding (cloud/BrandingPage.tsx). */
const Branding = lazy(() => import('./cloud/BrandingPage').then((m) => ({ default: m.BrandingPage })));
/** While a page's code arrives, the top bar and side bar stay put and only the page area waits, so the frame never blinks. */
function loadingPage({ nav, account }: { nav?: ReactNode; account?: ReactNode }) {
  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className="home-main" aria-busy="true" />
    </div>
  );
}

export function AdminPage(props: ComponentProps<typeof Admin>) {
  return (
    <Suspense fallback={loadingPage(props)}>
      <Admin {...props} />
    </Suspense>
  );
}
export function BrandingPage(props: ComponentProps<typeof Branding>) {
  return (
    <Suspense fallback={loadingPage(props)}>
      <Branding {...props} />
    </Suspense>
  );
}
export function TeamPage(props: ComponentProps<typeof Team>) {
  return (
    <Suspense fallback={loadingPage(props)}>
      <Team {...props} />
    </Suspense>
  );
}
export function TrainingPage(props: ComponentProps<typeof Training>) {
  return (
    <Suspense fallback={loadingPage(props)}>
      <Training {...props} />
    </Suspense>
  );
}
export function SupportPage(props: ComponentProps<typeof Support>) {
  return (
    <Suspense fallback={loadingPage(props)}>
      <Support {...props} />
    </Suspense>
  );
}
/** Starts downloading the admin and manager pages once someone who can open them is signed in. */
export const preloadAdmin = () => void import('./cloud/AdminPage');
export const preloadTeam = () => void import('./cloud/TeamPage');

/** The End User License Agreement's text is long and read rarely, so it loads only when opened. */
const Eula = lazy(() => import('./cloud/EulaPage').then((m) => ({ default: m.EulaPage })));
export function EulaPage() {
  return (
    <Suspense fallback={loadingPage({})}>
      <Eula />
    </Suspense>
  );
}
