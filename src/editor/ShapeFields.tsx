import { msg, useTr } from '../i18n/appText';
import { ASSET_BY_KEY, defaultBlend, isShapeable, mergeKey, shapeSourceFor } from '../assets/library';
import { bandWidth, isBanded, maxCorner } from '../model/shape';
import { bandOf, canBend } from './CurveHandles';
import { curvePx, reshapedFields } from '../model/curve';
import type { MapObject } from '../model/types';
import { CommitInput, toNumber } from '../ui/fields';
import { Icon, type IconName } from '../ui/icons';
import { useEditor } from './store';
import type { OrderOp } from '../model/order';

const ORDER: [OrderOp, IconName, string, string][] = [
  ['front', 'toFront', msg('Bring to front'), msg('On top of everything (Ctrl+Shift+])')],
  ['forward', 'forward', msg('Bring forward'), msg('Up one step (Ctrl+])')],
  ['backward', 'backward', msg('Send back'), msg('Down one step (Ctrl+[)')],
  ['back', 'toBack', msg('Send to back'), msg('Behind everything (Ctrl+Shift+[)')],
];

const ALIGN: [Parameters<ReturnType<typeof useEditor.getState>['align']>[0], IconName, string][] = [
  ['left', 'alignLeft', msg('Align left')],
  ['hcenter', 'alignHCenter', msg('Align centers horizontally')],
  ['right', 'alignRight', msg('Align right')],
  ['top', 'alignTop', msg('Align top')],
  ['vcenter', 'alignVCenter', msg('Align middles')],
  ['bottom', 'alignBottom', msg('Align bottom')],
];

/** Curvature, bevel, band width, merging and cut-outs for areas, zones, roads, buildings and spaces. */
export function ShapeFields({ objs }: { objs: MapObject[] }) {
  const t = useTr();
  const st = useEditor.getState;
  const targets = objs.filter((o) =>
    o.kind === 'space'
      ? o.variant !== 'angled'
      : o.kind === 'asset' && !o.imageSrc && !!ASSET_BY_KEY[o.assetKey] && isShapeable(ASSET_BY_KEY[o.assetKey]),
  );
  if (!targets.length) return null;
  const first = targets[0];
  const ids = targets.map((o) => o.id);
  const src = (o: MapObject) => (o.kind === 'asset' ? shapeSourceFor(ASSET_BY_KEY[o.assetKey], o) : o);
  const max = Math.max(1, Math.min(...targets.map((o) => maxCorner(src(o)))));
  const corner = Math.min(first.corner ?? 0, max);
  const setCorner = (v: number) =>
    st().updateObjects(ids, { corner: v > 0 ? Math.round(Math.min(max, Math.max(0, v))) : undefined });
  const asset = first.kind === 'asset' ? first : null;
  const def = asset ? ASSET_BY_KEY[asset.assetKey] : undefined;
  const banded = isBanded(def?.outline);
  const mergeable = targets.every(
    (o) => o.kind === 'asset' && !!ASSET_BY_KEY[o.assetKey] && !!mergeKey(ASSET_BY_KEY[o.assetKey]),
  );
  const cutCount = targets.reduce((n, o) => n + (o.cuts?.length ?? 0), 0);
  return (
    <details className="geometry shape-fields" open data-testid="shape-fields">
      <summary>{t('Shape')}</summary>
      <div className="slider-field">
        <span>{t('Corners')}</span>
        <input
          type="range"
          min={0}
          max={max}
          step={1}
          value={corner}
          aria-label={t('Corner curvature')}
          onChange={(e) => setCorner(Number(e.target.value))}
          data-testid="shape-corner-slider"
        />
        <CommitInput
          type="number"
          className="num"
          value={corner}
          min={0}
          max={max}
          aria-label={t('Corner curvature in pixels')}
          onCommit={(v) => setCorner(toNumber(v, corner, 0, max))}
          data-testid="shape-corner"
        />
      </div>
      <div className="seg" role="group" aria-label={t('Corner style')}>
        <button
          className={`btn small${!first.bevel ? ' on' : ''}`}
          aria-pressed={!first.bevel}
          onClick={() => st().updateObjects(ids, { bevel: undefined })}
        >
          {t('Rounded')}
        </button>
        <button
          className={`btn small${first.bevel ? ' on' : ''}`}
          aria-pressed={!!first.bevel}
          onClick={() => st().updateObjects(ids, { bevel: true })}
          data-testid="shape-bevel"
        >
          {t('Beveled')}
        </button>
      </div>
      {asset &&
        banded &&
        targets.length === 1 &&
        (() => {
          const band = Math.round(bandWidth(src(asset)));
          const maxBand = asset.curve ? 400 : Math.floor(Math.min(asset.width, asset.height) - 2);
          // A bent curve keeps its centre line and its box grows or shrinks round the new width.
          const setBand = (v: number) =>
            st().updateObjects(
              ids,
              (asset.curve
                ? { band: v, ...reshapedFields(asset, curvePx(asset, bandOf(asset)), v) }
                : { band: v }) as Partial<MapObject>,
            );
          return (
            <div className="slider-field">
              <span>{t('Width')}</span>
              <input
                type="range"
                min={4}
                max={maxBand}
                value={band}
                aria-label={t('Band width')}
                onChange={(e) => setBand(Number(e.target.value))}
              />
              <CommitInput
                type="number"
                className="num"
                value={band}
                aria-label={t('Band width in pixels')}
                onCommit={(v) => setBand(toNumber(v, band, 4, maxBand))}
              />
            </div>
          );
        })()}
      {asset && targets.length === 1 && canBend(asset) && (
        <p className="hint" data-testid="curve-hint">
          {t(
            'Drag the square handles on the map to move the ends of the curve, and the round handles to bend it to match the photo underneath.',
          )}{' '}
          {asset.curve && (
            <button
              className="link"
              onClick={() => st().updateObjects(ids, { curve: undefined } as Partial<MapObject>)}
              data-testid="curve-reset"
            >
              {t('Reset to a quarter circle')}
            </button>
          )}
        </p>
      )}
      {mergeable && asset && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={asset.merge !== false}
              data-testid="shape-merge"
              onChange={(e) =>
                st().updateObjects(ids, { merge: e.target.checked ? undefined : false } as Partial<MapObject>)
              }
            />
            {t('Merge with nearby pieces')}
          </label>
          {asset.merge !== false && (
            <div className="slider-field">
              <span>{t('Blend')}</span>
              <input
                type="range"
                min={0}
                max={80}
                value={asset.blend ?? defaultBlend(def)}
                aria-label={t('Blend distance')}
                onChange={(e) => st().updateObjects(ids, { blend: Number(e.target.value) } as Partial<MapObject>)}
              />
              <CommitInput
                type="number"
                className="num"
                value={asset.blend ?? defaultBlend(def)}
                aria-label={t('Blend distance in pixels')}
                onCommit={(v) =>
                  st().updateObjects(ids, {
                    blend: toNumber(v, asset.blend ?? defaultBlend(def), 0, 400),
                  } as Partial<MapObject>)
                }
              />
            </div>
          )}
        </>
      )}
      {first.kind === 'asset' && (
        <p className="hint">
          {cutCount
            ? t.n(cutCount, '{n} cut-out.', '{n} cut-outs.') + ' '
            : t('To cut a notch or an L shape, use the cut tools in the top bar.') + ' '}
          {cutCount > 0 && (
            <button
              className="link"
              onClick={() => st().updateObjects(ids, { cuts: undefined })}
              data-testid="shape-clear-cuts"
            >
              {t('Remove cut-outs')}
            </button>
          )}
        </p>
      )}
    </details>
  );
}

export function OrderButtons() {
  const t = useTr();
  const st = useEditor.getState;
  return (
    <div className="order" data-testid="order">
      <span className="muted">{t('Order')}</span>
      <div className="order-grid">
        {ORDER.map(([op, icon, label, title]) => (
          <button
            key={op}
            className="btn small"
            title={t(title)}
            onClick={() => st().reorder(op)}
            data-testid={`order-${op}`}
          >
            <Icon name={icon} size={14} /> {t(label)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ArrangeButtons({ count }: { count: number }) {
  const t = useTr();
  const st = useEditor.getState;
  return (
    <div className="arrange">
      <span className="muted">{t('Align')}</span>
      <div className="icon-row">
        {ALIGN.map(([op, icon, title]) => (
          <button
            key={op}
            className="icon-btn"
            title={t(title)}
            aria-label={t(title)}
            onClick={() => st().align(op)}
            data-testid={`align-${op}`}
          >
            <Icon name={icon} size={16} />
          </button>
        ))}
        <button
          className="icon-btn"
          title={t('Distribute horizontally (3 or more)')}
          disabled={count < 3}
          onClick={() => st().distribute('horizontal')}
        >
          <Icon name="distH" size={16} />
        </button>
        <button
          className="icon-btn"
          title={t('Distribute vertically (3 or more)')}
          disabled={count < 3}
          onClick={() => st().distribute('vertical')}
        >
          <Icon name="distV" size={16} />
        </button>
      </div>
    </div>
  );
}
