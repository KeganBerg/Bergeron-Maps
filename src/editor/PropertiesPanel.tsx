import { useTr } from '../i18n/appText';
import { layerName } from './layerName';
import { duplicateSpaceIds } from '../model/duplicates';
import { rowSpaces } from '../model/rows';
import { rowName } from '../model/layerTree';
import type { Floor, LabelPlacement, MapObject, SpaceObject, SpaceVariant, TextObject } from '../model/types';
import { CommitInput, CommitTextarea, toNumber } from '../ui/fields';
import { SPACES } from '../assets/catalog/spaces';
import { spaceVariant } from '../render/MapObjects';
import { NumberSizeField, StyleFields } from './StyleFields';
import { AngleFields } from './RowDialog';
import { Icon } from '../ui/icons';
import { objectDisplayName } from './CanvasStage';
import { currentFloor, useEditor } from './store';
import { ShapeFields, OrderButtons, ArrangeButtons } from './ShapeFields';
import { AssetFields } from './AssetFields';
import { useFocusOnEdit } from './useFocusOnEdit';

export function PropertiesPanel() {
  const t = useTr();
  const floor = useEditor((s) => currentFloor(s))!;
  const selection = useEditor((s) => s.selection);
  const enteredRowId = useEditor((s) => s.enteredRowId);
  const st = useEditor.getState;

  const sel = new Set(selection);
  const objs = floor.objects.filter((o) => sel.has(o.id));
  if (objs.length === 0) return null;

  const layerIds = new Set(objs.map((o) => o.layerId));
  const sharedLayer = layerIds.size === 1 ? [...layerIds][0] : '';
  const dupes = duplicateSpaceIds(floor);
  const dupeSelected = objs.filter((o) => dupes.has(o.id));
  const spaces = objs.filter((o): o is SpaceObject => o.kind === 'space');
  const rowIds = new Set(spaces.map((s) => s.rowId));
  const wholeRow =
    objs.length === spaces.length &&
    rowIds.size === 1 &&
    !rowIds.has(undefined) &&
    floor.rows[[...rowIds][0]!]?.count === spaces.length
      ? floor.rows[[...rowIds][0]!]
      : null;
  const single = objs.length === 1 ? objs[0] : null;

  return (
    <div className="properties" data-testid="properties">
      <div className="props-header">
        <strong data-testid="selected-name">
          {single
            ? objectDisplayName(single)
            : wholeRow
              ? rowTitle(floor, wholeRow.id)
              : t('{n} objects selected', { n: objs.length })}
        </strong>
        <label className="layer-chip">
          {t('Layer')}
          <select
            value={sharedLayer}
            onChange={(e) => st().moveToLayer(selection, e.target.value)}
            data-testid="object-layer"
          >
            {!sharedLayer && <option value="">{t('Several layers')}</option>}
            {floor.layers
              .filter((l) => l.role !== 'background')
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.locked ? t('{layer} (locked)', { layer: layerName(l.name) }) : layerName(l.name)}
                </option>
              ))}
          </select>
        </label>
      </div>

      {dupeSelected.length > 0 && (
        <div className="callout warning">
          <Icon name="alert" size={16} />
          <span>
            {t.n(
              dupeSelected.length,
              'This number is used more than once on this floor.',
              '{n} of these numbers are used more than once on this floor.',
            )}
          </span>
          <button className="btn small" onClick={() => st().renumber(dupeSelected.map((o) => o.id))}>
            {t('Renumber')}
          </button>
        </div>
      )}

      {single?.kind === 'space' && (
        <SpaceFields s={single} inRow={!!single.rowId} entered={enteredRowId === single.rowId} />
      )}
      {single?.kind === 'asset' && <AssetFields a={single} />}
      {single?.kind === 'text' && <TextFields text={single} />}
      {wholeRow && <RowFields rowId={wholeRow.id} />}
      {!wholeRow && spaces.length > 1 && (
        <div className="btn-row">
          <button className="btn small" onClick={() => st().renumber(spaces.map((s) => s.id))}>
            {t('Renumber selected spaces')}
          </button>
        </div>
      )}

      {spaces.length > 0 && <NumberSizeField spaces={spaces} />}
      {single && single.kind !== 'text' && (
        <div className="btn-row">
          <button
            className="btn small"
            onClick={() => window.dispatchEvent(new CustomEvent('bm:qr-sign', { detail: single.id }))}
            data-testid="qr-sign"
            title={t('Print a sign with a QR code that opens the map here, with “You are here” on this spot')}
          >
            <Icon name="qr" size={16} /> {t('“You are here” QR sign')}
          </button>
        </div>
      )}

      <StyleFields objs={objs} />

      <ShapeFields objs={objs} />

      {single && single.kind !== 'space' && <GeometryFields o={single} />}

      <OrderButtons />

      {objs.length >= 2 && <ArrangeButtons count={objs.length} />}

      <div className="btn-row">
        <button className="btn small" onClick={() => st().duplicate()} title={t('Duplicate (Ctrl+D)')}>
          <Icon name="duplicate" size={14} /> {t('Duplicate')}
        </button>
        <button className="btn small danger-text" onClick={() => st().deleteSelection()} title={t('Delete (Del)')}>
          <Icon name="trash" size={14} /> {t('Delete')}
        </button>
      </div>
    </div>
  );
}

function rowTitle(floor: Floor, rowId: string) {
  const sp = rowSpaces(floor, rowId);
  return rowName(sp[0]?.label ?? '', sp[sp.length - 1]?.label ?? '');
}

function SpaceFields({ s, inRow, entered }: { s: SpaceObject; inRow: boolean; entered: boolean }) {
  const t = useTr();
  const ref = useFocusOnEdit();
  const st = useEditor.getState;
  return (
    <div className="fields">
      <label>
        {t('Space number')}
        <CommitInput
          ref={ref}
          value={s.label}
          maxLength={24}
          data-testid="space-label"
          onCommit={(v) => st().updateObjects([s.id], { label: v.trim() })}
        />
      </label>
      <label>
        {t('Number position')}
        <select
          value={s.labelPlacement}
          onChange={(e) => st().updateObjects([s.id], { labelPlacement: e.target.value as LabelPlacement })}
        >
          <option value="center">{t('Center')}</option>
          <option value="top">{t('Top')}</option>
          <option value="bottom">{t('Bottom')}</option>
        </select>
      </label>
      <label>
        {t('Space type')}
        <select
          value={spaceVariant(s)}
          data-testid="space-variant"
          onChange={(e) => {
            const variant = e.target.value as SpaceVariant;
            st().updateObjects([s.id], {
              variant,
              accessible: variant === 'accessible' || undefined,
            } as Partial<MapObject>);
          }}
        >
          {SPACES.map((d) => (
            <option key={d.variant} value={d.variant}>
              {d.name.replace(/ parking space$/, '').replace(/^./, (c) => c.toUpperCase())}
            </option>
          ))}
        </select>
      </label>
      {inRow && entered && (
        <p className="hint">
          {t('Editing one space in a row.')}{' '}
          <button
            className="link"
            onClick={() => {
              st().enterRow(null);
              st().clearSelection();
              st().clickObject(s.id, { additive: false });
            }}
          >
            {t('Select whole row')}
          </button>
        </p>
      )}
    </div>
  );
}

function RowFields({ rowId }: { rowId: string }) {
  const t = useTr();
  const floor = useEditor((s) => currentFloor(s))!;
  const spec = floor.rows[rowId];
  const st = useEditor.getState;
  if (!spec) return null;
  const up = (patch: Parameters<ReturnType<typeof st>['updateRow']>[1]) => st().updateRow(rowId, patch);
  return (
    <div className="fields" data-testid="row-fields">
      <label>
        {t('Spaces')}
        <CommitInput
          type="number"
          value={spec.count}
          min={1}
          max={500}
          data-testid="row-edit-count"
          onCommit={(v) => up({ count: toNumber(v, spec.count, 1, 500) })}
        />
      </label>
      <label>
        {t('Prefix')}
        <CommitInput
          value={spec.prefix}
          maxLength={12}
          data-testid="row-edit-prefix"
          onCommit={(v) => up({ prefix: v })}
        />
      </label>
      <label>
        {t('Start at')}
        <CommitInput
          type="number"
          value={spec.start}
          data-testid="row-edit-start"
          onCommit={(v) => up({ start: Math.round(toNumber(v, spec.start)) })}
        />
      </label>
      <label>
        {t('Digits')}
        <select value={spec.digits} onChange={(e) => up({ digits: Number(e.target.value) })}>
          <option value={1}>1, 2, 3</option>
          <option value={2}>01, 02, 03</option>
          <option value={3}>001, 002, 003</option>
        </select>
      </label>
      <AngleFields angle={spec.angle} lean={spec.lean} onChange={(patch) => up(patch)} />
      <label>
        {t('Gap')}
        <CommitInput
          type="number"
          value={spec.gap}
          min={0}
          onCommit={(v) => up({ gap: toNumber(v, spec.gap, 0, 500) })}
        />
      </label>
      <label>
        {t('Width × depth')}
        <span className="pair">
          <CommitInput
            type="number"
            value={spec.spaceWidth}
            onCommit={(v) => up({ spaceWidth: toNumber(v, spec.spaceWidth, 5, 1000) })}
          />
          <CommitInput
            type="number"
            value={spec.spaceDepth}
            onCommit={(v) => up({ spaceDepth: toNumber(v, spec.spaceDepth, 5, 1000) })}
          />
        </span>
      </label>
      <label>
        {t('Number position')}
        <select value={spec.labelPlacement} onChange={(e) => up({ labelPlacement: e.target.value as LabelPlacement })}>
          <option value="center">{t('Center')}</option>
          <option value="top">{t('Top')}</option>
          <option value="bottom">{t('Bottom')}</option>
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={spec.reverse}
          onChange={(e) => up({ reverse: e.target.checked })}
          data-testid="row-reverse"
        />
        {t('Number from the other end')}
      </label>
      <p className="hint">
        {t('Changing these rebuilds the row’s numbers. Double-click a space to edit just that one.')}
      </p>
    </div>
  );
}

function TextFields({ text: o }: { text: TextObject }) {
  const t = useTr();
  const ref = useFocusOnEdit();
  const st = useEditor.getState;
  return (
    <div className="fields">
      <label>
        {t('Text')}
        {o.text.includes('\n') || o.text.length > 40 ? (
          <CommitTextarea
            value={o.text}
            maxLength={600}
            rows={4}
            data-testid="text-value"
            onCommit={(v) => st().updateObjects([o.id], { text: v })}
          />
        ) : (
          <CommitInput
            ref={ref}
            value={o.text}
            maxLength={600}
            data-testid="text-value"
            onCommit={(v) => st().updateObjects([o.id], { text: v })}
          />
        )}
      </label>
      <label>
        {t('Size')}
        <CommitInput
          type="number"
          value={o.fontSize}
          onCommit={(v) => st().updateObjects([o.id], { fontSize: toNumber(v, o.fontSize, 6, 200) })}
        />
      </label>
      <label>
        {t('Text color')}
        <input type="color" value={o.color} onChange={(e) => st().updateObjects([o.id], { color: e.target.value })} />
      </label>
    </div>
  );
}

function GeometryFields({ o }: { o: MapObject }) {
  const t = useTr();
  const st = useEditor.getState;
  const r = (n: number) => Math.round(n * 10) / 10;
  const up = (patch: Partial<MapObject>) => st().updateObjects([o.id], patch);
  return (
    <details className="geometry">
      <summary>{t('Position and size')}</summary>
      <div className="fields two">
        <label>
          X<CommitInput type="number" value={r(o.x)} onCommit={(v) => up({ x: toNumber(v, o.x) })} />
        </label>
        <label>
          Y<CommitInput type="number" value={r(o.y)} onCommit={(v) => up({ y: toNumber(v, o.y) })} />
        </label>
        <label>
          {t('Width')}
          <CommitInput type="number" value={r(o.width)} onCommit={(v) => up({ width: toNumber(v, o.width, 2) })} />
        </label>
        <label>
          {t('Height')}
          <CommitInput type="number" value={r(o.height)} onCommit={(v) => up({ height: toNumber(v, o.height, 2) })} />
        </label>
        <label>
          {t('Rotation°')}
          <CommitInput
            type="number"
            value={r(o.rotation)}
            onCommit={(v) => up({ rotation: ((toNumber(v, o.rotation) % 360) + 360) % 360 })}
          />
        </label>
      </div>
    </details>
  );
}
