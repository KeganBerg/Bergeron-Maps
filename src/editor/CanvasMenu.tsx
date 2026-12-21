import { useTr } from '../i18n/appText';
import { useAssetName } from '../i18n/assetNames';
import { useLanguage } from '../i18n/useLanguage';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { canHaveInterior, ASSET_BY_KEY } from '../assets/library';
import type { MapObject } from '../model/types';
import { spaceAssetKey, typeKey, typePlural } from '../model/objectTypes';
import { currentFloor, editableIds, useEditor } from './store';
import { modLabel } from './useKeyboard';
import { downloadFloorImage, fitFloor, printFloor, zoomTo100, zoomToSelection } from './view';

type Item =
  | { label: string; keys?: string; run: () => void; disabled?: boolean; danger?: boolean; testId?: string }
  | 'sep';

/**
 * The map's right-click menu, as in Figma and PowerPoint: what can be done with
 * the selection, or with the map when nothing is under the pointer.
 */
export function CanvasMenu({
  x,
  y,
  id,
  touch,
  onClose,
}: {
  x: number;
  y: number;
  id: string | null;
  touch?: boolean;
  onClose: () => void;
}) {
  const t = useTr();
  const english = useLanguage((l) => l.code) === 'en';
  const assetName = useAssetName();
  /** "EV charging spaces" in English; other languages name the kind once ("Seleccionar todo: Columna"), since their plurals can't be made by rule. */
  const kindsName = (o: MapObject) => {
    if (english) return typePlural(o).toLowerCase().replace(/^ev /, 'EV ').replace(/^vip /, 'VIP ');
    if (o.kind === 'text') return t('Text labels');
    if (o.kind === 'asset' && o.imageSrc) return t('Images');
    const key = o.kind === 'space' ? spaceAssetKey(o) : o.assetKey;
    const def = ASSET_BY_KEY[key];
    return def ? assetName(def) : t('Objects');
  };
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [focus, setFocus] = useState(-1);
  const st = useEditor.getState;
  const s = st();
  /**
   * Locked and hidden objects can't be clicked any more, so say where they went and
   * offer the way back (it used to be only the Layers tab, with no hint).
   */
  const setFlag = (ids: string[], key: 'locked' | 'hidden') => {
    st().setObjectFlag(ids, key, true);
    const n = ids.length;
    st().notify({
      tone: 'info',
      message:
        key === 'locked'
          ? t.n(
              n,
              'It’s locked, so it can’t be picked on the map. Unlock it from the Layers tab or a right-click on empty map.',
              '{n} objects locked, so they can’t be picked on the map. Unlock them from the Layers tab or a right-click on empty map.',
            )
          : t.n(
              n,
              'It’s hidden. Show it again from the Layers tab or a right-click on empty map.',
              '{n} objects hidden. Show them again from the Layers tab or a right-click on empty map.',
            ),
      action: { label: key === 'locked' ? t('Unlock') : t('Show'), run: () => st().setObjectFlag(ids, key, false) },
    });
  };
  const floor = currentFloor(s)!;
  const sel = s.selection;
  const target = id ? floor.objects.find((o) => o.id === id) : undefined;
  const lockedHere = floor.objects.filter((o) => o.locked).map((o) => o.id);
  const hiddenHere = floor.objects.filter((o) => o.hidden).map((o) => o.id);

  // A finger can't Shift-click or drag a selection box (a drag pans), so the menu opened by
  // pressing and holding offers the box instead.
  const boxSelect: Item[] = touch
    ? [
        {
          label: t('Select an area'),
          run: () => window.dispatchEvent(new CustomEvent('bm:box-select')),
          disabled: !floor.objects.length,
          testId: 'menu-box-select',
        },
      ]
    : [];
  const items: Item[] = [];
  if (sel.length && target) {
    const sameType = editableIds(
      floor,
      floor.objects.filter((o) => typeKey(o) === typeKey(target)).map((o) => o.id),
    ).length;
    const def = target.kind === 'asset' ? ASSET_BY_KEY[target.assetKey] : undefined;
    items.push(
      { label: t('Cut'), keys: `${modLabel}X`, run: () => st().cut() },
      { label: t('Copy'), keys: `${modLabel}C`, run: () => st().copy(), testId: 'menu-copy' },
      { label: t('Paste'), keys: `${modLabel}V`, run: () => st().paste(), disabled: !s.clipboard },
      { label: t('Duplicate'), keys: `${modLabel}D`, run: () => st().duplicate(), testId: 'menu-duplicate' },
      { label: t('Delete'), keys: t('Del'), run: () => st().deleteSelection(), danger: true, testId: 'menu-delete' },
      'sep',
      {
        label: t('Bring to front'),
        keys: `${modLabel}Shift+]`,
        run: () => st().reorder('front'),
        testId: 'menu-front',
      },
      { label: t('Bring forward'), keys: `${modLabel}]`, run: () => st().reorder('forward') },
      { label: t('Send backward'), keys: `${modLabel}[`, run: () => st().reorder('backward') },
      { label: t('Send to back'), keys: `${modLabel}Shift+[`, run: () => st().reorder('back'), testId: 'menu-back' },
      'sep',
      {
        label: t('Select all {kinds} ({n})', { kinds: kindsName(target), n: sameType }),
        run: () => st().selectSameType(target.id),
        testId: 'menu-select-type',
      },
      ...boxSelect,
      { label: t('Zoom to selection'), keys: 'Shift+2', run: zoomToSelection },
      'sep',
      { label: sel.length > 1 ? t('Lock these') : t('Lock'), run: () => setFlag(sel, 'locked'), testId: 'menu-lock' },
      { label: sel.length > 1 ? t('Hide these') : t('Hide'), run: () => setFlag(sel, 'hidden'), testId: 'menu-hide' },
    );
    if (sel.length === 1 && target.kind !== 'text') {
      items.push('sep', {
        label: t('Make a “You are here” QR sign'),
        run: () => window.dispatchEvent(new CustomEvent('bm:qr-sign', { detail: target.id })),
        testId: 'menu-qr-sign',
      });
    }
    if (def && canHaveInterior(def) && !floor.interiorOf && sel.length === 1) {
      items.push('sep', { label: t('Go inside'), run: () => st().enterBuilding(target.id), testId: 'menu-enter' });
    }
  } else {
    items.push(
      {
        label: t('Paste'),
        keys: `${modLabel}V`,
        run: () => st().paste(),
        disabled: !s.clipboard,
        testId: 'menu-paste',
      },
      {
        label: t('Select all'),
        keys: `${modLabel}A`,
        run: () => st().selectAll(),
        disabled: !floor.objects.length,
        testId: 'menu-select-all',
      },
      ...boxSelect,
      {
        label: t('Find on map'),
        keys: `${modLabel}F`,
        run: () => window.dispatchEvent(new CustomEvent('bm:find')),
        testId: 'menu-find',
      },
      ...(lockedHere.length || hiddenHere.length ? ['sep' as const] : []),
      ...(lockedHere.length
        ? [
            {
              label: t('Unlock all on this floor ({n})', { n: lockedHere.length }),
              run: () => st().setObjectFlag(lockedHere, 'locked', false),
              testId: 'menu-unlock-all',
            },
          ]
        : []),
      ...(hiddenHere.length
        ? [
            {
              label: t('Show hidden objects ({n})', { n: hiddenHere.length }),
              run: () => st().setObjectFlag(hiddenHere, 'hidden', false),
              testId: 'menu-show-all',
            },
          ]
        : []),
      'sep',
      { label: t('Fit floor to screen'), keys: 'Shift+1', run: fitFloor },
      { label: t('Zoom to 100%'), keys: `${modLabel}0`, run: zoomTo100 },
      'sep',
      {
        label: t('Save floor as image'),
        run: () => void downloadFloorImage(),
        disabled: !floor.objects.length,
        testId: 'menu-image',
      },
      {
        label: t('Print or save as PDF'),
        run: () => void printFloor(),
        disabled: !floor.objects.length,
        testId: 'menu-print',
      },
      'sep',
      {
        label: t('Keyboard shortcuts'),
        keys: '?',
        run: () => window.dispatchEvent(new CustomEvent('bm:shortcuts')),
        testId: 'menu-shortcuts',
      },
    );
  }
  const actionable = items.map((it, i) => (it !== 'sep' && !it.disabled ? i : -1)).filter((i) => i >= 0);

  // Keep the menu on screen: flip it left or up when it would run past the edge.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      left: x + r.width > window.innerWidth - 8 ? Math.max(8, x - r.width) : x,
      top: y + r.height > window.innerHeight - 8 ? Math.max(8, y - r.height) : y,
    });
  }, [x, y]);

  // Closes on a press anywhere else, on scroll or resize, and on Escape. Arrow keys and Enter work in it.
  useEffect(() => {
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === 'Escape') onClose();
      else if (k === 'ArrowDown' || k === 'ArrowUp') {
        const at = actionable.indexOf(focus);
        const next =
          k === 'ArrowDown'
            ? actionable[(at + 1) % actionable.length]
            : actionable[(at - 1 + actionable.length) % actionable.length];
        setFocus(next);
      } else if (k === 'Enter' && focus >= 0) {
        const it = items[focus];
        if (it !== 'sep') {
          onClose();
          it.run();
        }
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('wheel', onClose, true);
    window.addEventListener('resize', onClose);
    window.addEventListener('blur', onClose);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('wheel', onClose, true);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('keydown', key, true);
    };
  });

  return (
    <div
      className="menu canvas-menu"
      ref={ref}
      style={pos}
      role="menu"
      aria-label={t('Map actions')}
      data-testid="canvas-menu"
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map(
        (it, i): ReactNode =>
          it === 'sep' ? (
            <hr key={i} />
          ) : (
            <button
              key={i}
              role="menuitem"
              disabled={it.disabled}
              className={`${it.danger ? 'danger-text' : ''}${focus === i ? ' focused' : ''}`}
              data-testid={it.testId}
              onMouseEnter={() => setFocus(i)}
              onClick={() => {
                onClose();
                it.run();
              }}
            >
              <span>{it.label}</span>
              {it.keys && <kbd>{it.keys}</kbd>}
            </button>
          ),
      )}
    </div>
  );
}
