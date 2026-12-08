import { useTr } from '../i18n/appText';
import { useEffect, useRef, useState } from 'react';
import type { Floor } from '../model/types';
import { ConfirmDialog } from '../ui/Dialog';
import { CommitInput } from '../ui/fields';
import { Icon } from '../ui/icons';
import { buildingName, buildingOf, floorGroup } from '../model/interiors';
import { currentFloor, useEditor } from './store';
import { floorVars } from '../theme';
import { useMenuPlacement } from '../ui/useMenuPlacement';

export function FloorTabs() {
  const t = useTr();
  const doc = useEditor((s) => s.doc)!;
  const floorId = useEditor((s) => s.floorId);
  const st = useEditor.getState;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string } | null>(null);
  const [deleting, setDeleting] = useState<Floor | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  // The floor's tab: its menu opens above it (the tabs sit at the bottom of the window), kept on screen.
  const tabRef = useRef<HTMLElement | null>(null);
  const place = useMenuPlacement(!!menu, tabRef, menuRef);
  useEffect(() => {
    if (!menu) return;
    const opener = document.activeElement as HTMLElement | null;
    const close = () => setMenu(null);
    // Keyboard: the menu takes focus, arrows move through it, Escape closes it and returns focus.
    const onKey = (e: KeyboardEvent) => {
      const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
        opener?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
      } else if (e.key === 'Tab') close();
    };
    menuRef.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus();
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [menu]);

  const openMenu = (id: string, el: HTMLElement) => {
    tabRef.current = el;
    setMenu({ id });
  };
  const cur = currentFloor({ doc, floorId })!;
  const inside = buildingOf(doc, cur);
  const group = floorGroup(doc, cur);
  const idx = (id: string) => group.findIndex((f) => f.id === id);
  const lastSite = !inside && group.length <= 1;

  return (
    <nav className={`floor-tabs${inside ? ' inside' : ''}`} aria-label={t('Floors')}>
      {inside && (
        <div className="building-crumb">
          <button
            className="btn"
            onClick={() => st().exitBuilding()}
            data-testid="exit-building"
            title={t('Back to {floor}', { floor: inside.floor.name })}
          >
            <Icon name="back" size={16} /> {inside.floor.name}
          </button>
          <span className="crumb-name" data-testid="building-crumb">
            {buildingName(inside.building, t('Building'))}
          </span>
        </div>
      )}
      <div className="tabs-scroll">
        {group.map((f, i) => {
          const active = f.id === floorId;
          return (
            <div
              key={f.id}
              className={`floor-tab${active ? ' active' : ''}`}
              style={floorVars(i)}
              onClick={() => st().setFloor(f.id)}
              onDoubleClick={() => setRenaming(f.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                openMenu(f.id, e.currentTarget);
              }}
              data-testid={`floor-tab-${f.name}`}
              title={t('Double-click to rename. Right-click for more.')}
            >
              {renaming === f.id ? (
                <CommitInput
                  value={f.name}
                  autoFocus
                  maxLength={40}
                  className="tab-input"
                  onCommit={(v) => st().renameFloor(f.id, v)}
                  onBlur={() => setRenaming(null)}
                  data-testid="floor-rename"
                />
              ) : (
                // A real button, so the floor can be reached with Tab and opened with Enter or Space.
                <button type="button" className="floor-tab-name" aria-pressed={active}>
                  <span className="floor-dot" aria-hidden="true" />
                  <span>{f.name}</span>
                </button>
              )}
              {active && renaming !== f.id && (
                <button
                  className="icon-btn tiny"
                  title={t('Floor options')}
                  aria-label={t('Options for {floor}', { floor: f.name })}
                  aria-haspopup="menu"
                  aria-expanded={menu?.id === f.id}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    openMenu(f.id, e.currentTarget.parentElement!);
                  }}
                  data-testid="floor-menu"
                >
                  <Icon name="more" size={14} />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button className="btn add-floor" onClick={() => st().addFloor()} data-testid="add-floor">
        <Icon name="plus" size={16} /> {t('Add floor')}
      </button>

      {menu && (
        <div
          className="menu floor-menu"
          style={place}
          onPointerDown={(e) => e.stopPropagation()}
          role="menu"
          aria-label={t('Floor options')}
          ref={menuRef}
        >
          <button
            role="menuitem"
            onClick={() => {
              setRenaming(menu.id);
              setMenu(null);
            }}
          >
            {t('Rename')}
          </button>
          <button
            role="menuitem"
            onClick={() => {
              st().duplicateFloor(menu.id);
              setMenu(null);
            }}
            data-testid="floor-duplicate"
          >
            {t('Duplicate floor')}
          </button>
          <button
            role="menuitem"
            disabled={idx(menu.id) === 0}
            onClick={() => {
              st().moveFloor(menu.id, -1);
              setMenu(null);
            }}
          >
            {t('Move left')}
          </button>
          <button
            role="menuitem"
            disabled={idx(menu.id) === group.length - 1}
            onClick={() => {
              st().moveFloor(menu.id, 1);
              setMenu(null);
            }}
          >
            {t('Move right')}
          </button>
          <hr />
          <button
            role="menuitem"
            className="danger-text"
            disabled={lastSite}
            onClick={() => {
              setDeleting(group[idx(menu.id)]);
              setMenu(null);
            }}
            data-testid="floor-delete"
          >
            {inside && group.length <= 1 ? t('Delete floor plan…') : t('Delete floor…')}
          </button>
        </div>
      )}
      {deleting && (
        <ConfirmDialog
          title={t('Delete “{floor}”?', { floor: deleting.name })}
          danger
          confirmLabel={t('Delete floor')}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            st().deleteFloor(deleting.id);
            setDeleting(null);
          }}
          message={
            <p>
              {!deleting.interiorOf &&
              doc.floors.some((f) => f.interiorOf && deleting.objects.some((o) => o.id === f.interiorOf))
                ? t.n(
                    deleting.objects.length,
                    'This removes the floor and its {n} object from the map, along with the floor plans of the buildings on it. You can undo with Ctrl+Z, or restore it later from version history.',
                    'This removes the floor and its {n} objects from the map, along with the floor plans of the buildings on it. You can undo with Ctrl+Z, or restore it later from version history.',
                  )
                : t.n(
                    deleting.objects.length,
                    'This removes the floor and its {n} object from the map. You can undo with Ctrl+Z, or restore it later from version history.',
                    'This removes the floor and its {n} objects from the map. You can undo with Ctrl+Z, or restore it later from version history.',
                  )}
            </p>
          }
        />
      )}
    </nav>
  );
}
