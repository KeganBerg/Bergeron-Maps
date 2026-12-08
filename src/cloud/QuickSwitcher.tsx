import { T } from '../i18n/T';
import { useTr } from '../i18n/appText';
import { useEffect, useRef, useState } from 'react';
import { describeHit, hitTitle, KIND_LABEL, type Hit } from '../model/adminAccounts';
import { moveSelection, switcherItems, type SwitchItem } from '../model/quickSwitch';
import { navigate } from '../router';
import { Icon } from '../ui/icons';
import { lastSeen, loadAdminData, type AdminData } from './adminData';

const OPEN_EVENT = 'bm:quick-switcher';

/** Opens the switcher from a button (the hint in the All accounts search box). */
export function openQuickSwitcher() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/**
 * Bergeron Maps admins only: Ctrl K (Cmd K on a Mac) on any page opens a box that jumps to any
 * company, site or map, or to Set up a company. Up and Down move, Enter opens, Escape closes.
 * It reads the same data as All accounts (cloud/adminData.ts), loading it the first time.
 */
export function QuickSwitcher({ email, onOpen }: { email: string; onOpen: (companyId: string, to?: string) => void }) {
  const t = useTr();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState<AdminData | null>(() => lastSeen.get(email) ?? null);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const show = () => {
      opener.current = document.activeElement as HTMLElement | null;
      setQuery('');
      setIndex(0);
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    setLoaded(lastSeen.get(email) ?? null);
    setFailed(false);
    let alive = true;
    void loadAdminData(email).then((r) => {
      if (!alive) return;
      if ('error' in r) setFailed(!lastSeen.has(email));
      else setLoaded(r);
    });
    return () => {
      alive = false;
    };
  }, [open, email]);

  if (!open) return null;
  const items = loaded ? switcherItems(query, loaded.data, loaded.maps) : [];
  const chosen = Math.min(index, Math.max(items.length - 1, 0));

  const close = () => {
    setOpen(false);
    opener.current?.focus?.();
  };
  const go = (item: SwitchItem) => {
    setOpen(false);
    if (item.kind === 'setup') return navigate('/admin?tool=setup');
    const h: Hit = item.hit;
    // A map opens in the editor (a deleted one opens its company's maps, where Recently deleted is); anything else opens its company.
    if (h.kind === 'map') return onOpen(h.company.id, h.map.deleted_at ? '/' : `/edit/${h.map.id}`);
    navigate(`/admin?company=${h.company.id}`);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex(moveSelection(chosen, items.length, e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Tab') {
      // The box is the only thing to use while it is open.
      e.preventDefault();
    } else if (e.key === 'Enter' && items[chosen]) {
      e.preventDefault();
      go(items[chosen]);
    }
  };

  return (
    <div className="switcher-scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="switcher" role="dialog" aria-modal="true" aria-label={t('Jump to')} onKeyDown={onKey}>
        <div className="switcher-query">
          <Icon name="search" size={18} />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            placeholder={t('Jump to a company, site or map')}
            aria-label={t('Jump to a company, site or map')}
            role="combobox"
            aria-expanded="true"
            aria-controls="switcher-list"
            aria-activedescendant={items[chosen] ? `switch-${items[chosen].key}` : undefined}
            data-testid="switcher-input"
          />
          <kbd>{t('Esc')}</kbd>
        </div>
        <ul id="switcher-list" role="listbox" aria-label={t('Results')} data-testid="switcher-list">
          {!loaded && (
            <li className="muted small switcher-note">{failed ? t('Accounts couldn’t be loaded.') : t('Loading…')}</li>
          )}
          {loaded && items.length === 0 && (
            <li className="muted small switcher-note">{t('Nothing matches “{search}”.', { search: query.trim() })}</li>
          )}
          {items.map((item, i) => (
            <li
              key={item.key}
              id={`switch-${item.key}`}
              role="option"
              aria-selected={i === chosen}
              className={i === chosen ? 'on' : undefined}
              onMouseMove={() => i !== chosen && setIndex(i)}
              onClick={() => go(item)}
            >
              {item.kind === 'setup' ? (
                <>
                  <span className="switcher-kind">
                    <Icon name="plus" size={16} />
                  </span>
                  <span className="switcher-text">
                    <strong>{t('Set up a company')}</strong>
                  </span>
                </>
              ) : (
                <>
                  <span className="switcher-kind">{t(KIND_LABEL[item.hit.kind])}</span>
                  <span className="switcher-text">
                    <strong>{hitTitle(item.hit)}</strong>
                    <span className="muted small">{describeHit(item.hit)}</span>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
        <p className="switcher-foot muted small">
          <span>
            <T text="{up} {down} to move" up={<kbd>{t('Up')}</kbd>} down={<kbd>{t('Down')}</kbd>} />
          </span>
          <span>
            <T text="{enter} to open" enter={<kbd>{t('Enter')}</kbd>} />
          </span>
          <span>
            <T text="{ctrl} {k} on any page" ctrl={<kbd>{t('Ctrl')}</kbd>} k={<kbd>K</kbd>} />
          </span>
        </p>
      </div>
    </div>
  );
}
