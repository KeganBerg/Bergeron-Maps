import { useTr } from '../i18n/appText';
import { T } from '../i18n/T';
import { useMemo, useState } from 'react';
import { highestNumber, rowLabels } from '../model/numbering';
import { photoNeedsFit } from '../model/photoFit';
import { DEFAULT_ROW, rowAngle, rowGeometry } from '../model/rows';
import type { LabelPlacement, RowSpec } from '../model/types';
import { Dialog } from '../ui/Dialog';
import { currentFloor, useEditor } from './store';

type Form = Omit<RowSpec, 'id'> & { rotation: number };

const ANGLES = [90, 75, 60, 45, 30];

/**
 * Straight or angled stalls, and which way angled ones lean. Used by the
 * new-row dialog and by a selected row's settings.
 */
export function AngleFields({
  angle,
  lean,
  onChange,
}: {
  angle?: number;
  lean?: 'left' | 'right';
  onChange: (patch: Pick<RowSpec, 'angle' | 'lean'>) => void;
}) {
  const t = useTr();
  const a = rowAngle({ angle });
  const shown = Math.round(a * 10) / 10;
  return (
    <>
      <label>
        {t('Space angle')}
        <select
          value={String(shown)}
          data-testid="row-angle"
          onChange={(e) => {
            const v = Number(e.target.value);
            onChange({ angle: v === 90 ? undefined : v, lean: v === 90 ? undefined : lean });
          }}
        >
          {!ANGLES.includes(shown) && <option value={String(shown)}>{t('Angled {shown}°', { shown })}</option>}
          {ANGLES.map((d) => (
            <option key={d} value={String(d)}>
              {d === 90 ? t('Straight (90°)') : t('Angled {shown}°', { shown: d })}
            </option>
          ))}
        </select>
      </label>
      {a !== 90 && (
        <label>
          {t('Lean')}
          <select
            value={lean ?? 'right'}
            data-testid="row-lean"
            onChange={(e) => onChange({ angle, lean: e.target.value === 'left' ? 'left' : undefined })}
          >
            <option value="right">{t('Leans right ⁄')}</option>
            <option value="left">{t('Leans left ∖')}</option>
          </select>
        </label>
      )}
    </>
  );
}

export function RowDialog() {
  const t = useTr();
  const dlg = useEditor((s) => s.rowDialog)!;
  const floor = useEditor((s) => currentFloor(s))!;
  const close = useEditor((s) => s.closeRowDialog);
  const addRow = useEditor((s) => s.addRow);

  const existing = useMemo(() => floor.objects.flatMap((o) => (o.kind === 'space' ? [o.label] : [])), [floor]);
  const nextStart = (prefix: string, suffix: string) => (highestNumber(existing, prefix, suffix) ?? 0) + 1;

  const [form, setForm] = useState<Form>(() => ({
    ...DEFAULT_ROW,
    count: dlg.count ?? DEFAULT_ROW.count,
    start: nextStart('', ''),
    rotation: dlg.anchor.rotation,
  }));
  const [startTouched, setStartTouched] = useState(false);
  const [more, setMore] = useState(false);
  // Drawn along a sketch photo: offer to resize the photo so the line fits the real count.
  const [fitPhoto, setFitPhoto] = useState(true);
  const drawn = floor.background ? dlg.drawn : undefined;
  const offerFit = !!drawn && photoNeedsFit(drawn.length, form.count * rowGeometry(form).pitch);

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => {
      const next = { ...f, [k]: v };
      if ((k === 'prefix' || k === 'suffix') && !startTouched) next.start = nextStart(next.prefix, next.suffix);
      return next;
    });
  const num = (v: string, min: number, max: number, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };

  const labels = rowLabels(form);
  const clashes = labels.filter((l) => existing.some((e) => e.trim().toUpperCase() === l.toUpperCase()));
  const preview =
    labels.length <= 4 ? labels.join(', ') : `${labels.slice(0, 3).join(', ')}, … ${labels[labels.length - 1]}`;

  const submit = () => {
    const { rotation, ...spec } = form;
    addRow(spec, { ...dlg.anchor, rotation }, offerFit && fitPhoto ? drawn : undefined);
  };

  return (
    <Dialog
      title={t('Add a row of parking spaces')}
      onClose={close}
      footer={
        <>
          <button className="btn" onClick={close}>
            {t('Cancel')}
          </button>
          <button className="btn primary" onClick={submit} data-testid="create-row">
            {t.n(form.count, 'Create {n} space', 'Create {n} spaces')}
          </button>
        </>
      }
    >
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label>
          {t('Number of spaces')}
          <input
            type="number"
            min={1}
            max={500}
            value={form.count}
            autoFocus
            data-testid="row-count"
            onChange={(e) => set('count', num(e.target.value, 1, 500, 1))}
          />
        </label>
        <label>
          {t('Prefix')}
          <input
            value={form.prefix}
            maxLength={12}
            placeholder={t('e.g. A or B-')}
            data-testid="row-prefix"
            onChange={(e) => set('prefix', e.target.value)}
          />
        </label>
        <label>
          {t('Start at')}
          <input
            type="number"
            value={form.start}
            data-testid="row-start"
            onChange={(e) => {
              setStartTouched(true);
              set('start', Math.round(num(e.target.value, -9999, 99999, 1)));
            }}
          />
        </label>
        <label>
          {t('Digits')}
          <select value={form.digits} onChange={(e) => set('digits', Number(e.target.value))}>
            <option value={1}>1, 2, 3</option>
            <option value={2}>01, 02, 03</option>
            <option value={3}>001, 002, 003</option>
          </select>
        </label>
        <AngleFields angle={form.angle} lean={form.lean} onChange={(p) => setForm((f) => ({ ...f, ...p }))} />
        {offerFit && (
          <label className="check">
            <input
              type="checkbox"
              checked={fitPhoto}
              data-testid="row-fit-photo"
              onChange={(e) => setFitPhoto(e.target.checked)}
            />
            {t('Resize the sketch photo so this row fits')}
          </label>
        )}
        {more && (
          <>
            <label>
              {t('Suffix')}
              <input value={form.suffix} maxLength={12} onChange={(e) => set('suffix', e.target.value)} />
            </label>
            <label>
              {t('Row direction')}
              <select value={String(form.rotation)} onChange={(e) => set('rotation', Number(e.target.value))}>
                {![0, 90, 180, 270].includes(form.rotation) && (
                  <option value={form.rotation}>
                    {t('As drawn ({round}°)', { round: Math.round(form.rotation) })}
                  </option>
                )}
                <option value="0">{t('Left to right')}</option>
                <option value="180">{t('Right to left')}</option>
                <option value="90">{t('Top to bottom')}</option>
                <option value="270">{t('Bottom to top')}</option>
              </select>
            </label>
            <label>
              {t('Space width')}
              <input
                type="number"
                min={5}
                value={form.spaceWidth}
                onChange={(e) => set('spaceWidth', num(e.target.value, 5, 1000, 45))}
              />
            </label>
            <label>
              {t('Space depth')}
              <input
                type="number"
                min={5}
                value={form.spaceDepth}
                onChange={(e) => set('spaceDepth', num(e.target.value, 5, 1000, 90))}
              />
            </label>
            <label>
              {t('Gap between spaces')}
              <input
                type="number"
                min={0}
                value={form.gap}
                onChange={(e) => set('gap', num(e.target.value, 0, 500, 0))}
              />
            </label>
            <label>
              {t('Number position')}
              <select
                value={form.labelPlacement}
                onChange={(e) => set('labelPlacement', e.target.value as LabelPlacement)}
              >
                <option value="center">{t('Center')}</option>
                <option value="top">{t('Top')}</option>
                <option value="bottom">{t('Bottom')}</option>
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={form.reverse} onChange={(e) => set('reverse', e.target.checked)} />
              {t('Number from the other end')}
            </label>
          </>
        )}
        <button type="submit" hidden />
      </form>
      <button className="link" onClick={() => setMore((m) => !m)}>
        {more ? t('Fewer options') : t('More options (size, spacing, direction)')}
      </button>
      <p className="preview" data-testid="row-preview">
        <T text="Spaces will be numbered {numbers}" numbers={<strong>{preview}</strong>} />
      </p>
      {clashes.length > 0 && (
        <p className="warning-text">
          {t.n(
            clashes.length,
            '{n} of these numbers already exists on this floor ({numbers}). Change the prefix or starting number to avoid duplicates.',
            '{n} of these numbers already exist on this floor ({numbers}). Change the prefix or starting number to avoid duplicates.',
            { numbers: clashes.slice(0, 3).join(', ') + (clashes.length > 3 ? '…' : '') },
          )}
        </p>
      )}
    </Dialog>
  );
}
