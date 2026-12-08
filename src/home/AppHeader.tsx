import { useTr } from '../i18n/appText';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { navigate } from '../router';
import { BrandMark, BrandWordmark } from '../ui/Brand';
import { HelpHost } from '../ui/Help';
import { Icon } from '../ui/icons';
import { useDismiss } from '../ui/useDismiss';
import { MaintenanceNotice } from '../cloud/MaintenanceNotice';

/**
 * The app's frame: a top bar across the whole window (logo on the left,
 * account on the right) and, when there are sections, the section links.
 * Wide screens show them as a side bar beside the page, like the map editor's
 * panels; tablets as tabs under the top bar; phones as a list that the Menu
 * button opens under it (styles.css, "App frame").
 */
export function AppHeader({
  nav,
  children,
  homeLabel,
  lang,
}: {
  nav?: ReactNode;
  children?: ReactNode;
  /** The logo button's name, for pages read in another language (sign-in). */
  homeLabel?: string;
  lang?: string;
}) {
  const t = useTr();
  // Phones: the sections fold behind a Menu button instead of a row of tabs cut off at the edge.
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useDismiss<HTMLButtonElement>(open, () => setOpen(false), { also: [navRef] });
  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener('hashchange', close);
    return () => window.removeEventListener('hashchange', close);
  }, []);
  return (
    <>
      <header className="home-header" lang={lang}>
        {nav && (
          <button
            ref={menuRef}
            type="button"
            className="icon-btn nav-menu-btn"
            aria-label={t('Menu')}
            aria-expanded={open}
            aria-controls="app-sections"
            onClick={() => setOpen(!open)}
            data-testid="nav-menu"
          >
            <Icon name={open ? 'close' : 'menu'} size={22} />
          </button>
        )}
        <button className="brand" onClick={() => navigate('/')} aria-label={homeLabel ?? t('Bergeron Maps home')}>
          <BrandMark size={36} />
          <BrandWordmark height={15} />
          <h1 className="sr-only">Bergeron Maps</h1>
        </button>
        <div className="header-actions">{children}</div>
      </header>
      <MaintenanceNotice />
      {nav && (
        <nav
          ref={navRef}
          id="app-sections"
          className={`app-nav${open ? ' open' : ''}`}
          aria-label={t('Sections')}
          onClick={(e) => (e.target as HTMLElement).closest('a, button') && setOpen(false)}
        >
          {nav}
        </nav>
      )}
      {/* The side bar's Help and support opens here, on whichever page is showing. */}
      <HelpHost />
    </>
  );
}
