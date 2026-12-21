import { msg, useTr } from '../i18n/appText';
import { useState } from 'react';
import { PRINT_SHADES, printPalette, type PrintShade } from '../theme';
import { Dialog } from '../ui/Dialog';
import { printFloor } from './view';

const SHADES: Record<PrintShade, { label: string; use: string }> = {
  light: { label: msg('Light'), use: msg('A white page that uses the least ink.') },
  dark: { label: msg('Dark'), use: msg('Dark colors, for viewing on a screen.') },
};

/** Picks the colours of a printed floor before the browser's print preview opens. Light unless changed. */
export function PrintFloorDialog({ onClose }: { onClose: () => void }) {
  const t = useTr();
  const [shade, setShade] = useState<PrintShade>('light');
  return (
    <Dialog
      title={t('Print this floor')}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button
            className="btn primary"
            data-testid="print-floor"
            onClick={() => {
              // The print window opens straight from this click, so pop-up blockers allow it.
              void printFloor(printPalette(shade));
              onClose();
            }}
          >
            {t('Print')}
          </button>
        </>
      }
    >
      <fieldset className="print-choices">
        <legend>{t('Colors')}</legend>
        {PRINT_SHADES.map((s) => (
          <label key={s} className="check">
            <input
              type="radio"
              name="print-shade"
              checked={shade === s}
              onChange={() => setShade(s)}
              data-testid={`print-shade-${s}`}
            />
            <span>
              <strong>{t(SHADES[s].label)}</strong>
              <br />
              <span className="muted small">{t(SHADES[s].use)}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </Dialog>
  );
}
