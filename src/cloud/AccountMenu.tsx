import { useTr } from '../i18n/appText';
import { useState } from 'react';
import {
  countUse,
  quickCompanies,
  searchCompanies,
  SWITCH_LIST_ALL_UP_TO,
  type CompanyUses,
} from '../model/companySwitch';
import { navigate } from '../router';
import { Icon } from '../ui/icons';
import { supabase } from './client';
import type { Membership } from './session';
import { useDismiss } from '../ui/useDismiss';

/** How often this device opened each company, for the switcher's most-used list (model/companySwitch.ts). */
const USES_KEY = 'bm.company-uses';
function readUses(): CompanyUses {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(USES_KEY) || '{}');
    return v && typeof v === 'object' ? (v as CompanyUses) : {};
  } catch {
    return {};
  }
}
/** Called whenever someone opens a company (the switcher, or Open maps on All accounts). */
export function recordCompanyUse(companyId: string) {
  try {
    localStorage.setItem(USES_KEY, JSON.stringify(countUse(readUses(), companyId)));
  } catch {
    /* no storage: the list just stays A to Z */
  }
}

/**
 * Signs out of this device only (supabase-js signs out everywhere by default,
 * which would also end the sign-in on the person's phone or office computer),
 * and forgets which company and page this device last used, so the next
 * person on a shared computer starts fresh.
 */
export async function signOutHere() {
  await supabase?.auth.signOut({ scope: 'local' });
  try {
    localStorage.removeItem('bm.company');
    localStorage.removeItem('bm.returnTo');
    localStorage.removeItem(USES_KEY);
  } catch {
    /* nothing stored */
  }
  window.location.replace(window.location.pathname);
}

/**
 * The header button (the open company's name) and its menu: the signed-in email, a company
 * switcher for people in several companies (model/companySwitch.ts), My Locations and sign out.
 */
export function AccountMenu({
  email,
  memberships = [],
  current,
  onSwitch,
  showLocations = true,
}: {
  email: string;
  memberships?: Membership[];
  current?: Membership;
  onSwitch?: (companyId: string) => void;
  /** My Locations and Training are here for employees; managers, account leads and admins have them in the side bar. */
  showLocations?: boolean;
}) {
  const t = useTr();
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  const many = memberships.length > SWITCH_LIST_ALL_UP_TO;
  const shown =
    many && find.trim()
      ? searchCompanies(memberships, find)
      : quickCompanies(memberships, open ? readUses() : {}, current?.companyId);
  // A press anywhere else closes it; Escape closes it and puts the keyboard back on the button.
  const wrap = useDismiss<HTMLDivElement>(open, () => {
    setOpen(false);
    setFind('');
    if (wrap.current?.contains(document.activeElement))
      wrap.current.querySelector<HTMLElement>('.account-btn')?.focus();
  });
  return (
    <div className="account" ref={wrap}>
      <button
        className="btn account-btn"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        data-testid="account-menu"
      >
        <span className="account-text">
          <span className="account-name">{current ? current.companyName : email}</span>
        </span>
        <svg className="account-caret" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {open && (
        <div className="menu account-menu" role="menu">
          <p className="account-email muted small" title={email}>
            {email}
          </p>
          {memberships.length > 1 && (
            <div className="menu-group" data-testid="menu-companies">
              {many && (
                <input
                  type="search"
                  className="menu-search"
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                  placeholder={t('Search {length} companies', { length: memberships.length })}
                  aria-label={t('Search companies')}
                  data-testid="menu-company-search"
                />
              )}
              <p className="menu-label muted small">{many && !find.trim() ? t('Most used') : t('Switch company')}</p>
              {many && find.trim() && shown.length === 0 && (
                <p className="muted small">{t('No company matches “{search}”.', { search: find.trim() })}</p>
              )}
              {shown.map((m) => {
                const on = m.companyId === current?.companyId;
                return (
                  <button
                    key={m.companyId}
                    role="menuitem"
                    className="menu-row"
                    aria-current={on ? 'true' : undefined}
                    onClick={() => {
                      onSwitch?.(m.companyId);
                      setOpen(false);
                      setFind('');
                    }}
                  >
                    <span className="menu-row-text">{m.companyName}</span>
                    {on && <Icon name="check" size={16} className="menu-check" />}
                  </button>
                );
              })}
            </div>
          )}
          {showLocations && (
            <div className="menu-group">
              <button
                role="menuitem"
                className="menu-row"
                onClick={() => {
                  setOpen(false);
                  navigate('/locations');
                }}
                data-testid="menu-locations"
              >
                <Icon name="locate" size={16} />
                <span className="menu-row-text">{t('My Locations')}</span>
              </button>
              {/* Employees have no side bar, so their training course is here and on My Locations. */}
              <button
                role="menuitem"
                className="menu-row"
                onClick={() => {
                  setOpen(false);
                  navigate('/training');
                }}
                data-testid="menu-training"
              >
                <Icon name="book" size={16} />
                <span className="menu-row-text">{t('Training')}</span>
              </button>
            </div>
          )}
          <button role="menuitem" className="menu-row" onClick={() => void signOutHere()} data-testid="sign-out">
            {t('Sign out')}
          </button>
        </div>
      )}
    </div>
  );
}
