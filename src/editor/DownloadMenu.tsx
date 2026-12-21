import { msg, tr, useTr } from '../i18n/appText';
import { useRef, useState } from 'react';
import { inlineImages } from '../cloud/mapImages';
import { mapFileName, serializeMapFile } from '../storage/mapFile';
import { Icon } from '../ui/icons';
import { useDismiss } from '../ui/useDismiss';
import { useMenuPlacement } from '../ui/useMenuPlacement';
import { useEditor } from './store';
import { downloadFloorImage, openPrintFloor } from './view';

/** Saves the map as a file people can open anywhere, with its pictures inside it. */
async function downloadMapFile() {
  const st = useEditor.getState;
  // Pictures kept in file storage go back inside the file, so it opens anywhere on its own.
  let doc = st().doc!;
  try {
    doc = await inlineImages(doc);
  } catch {
    st().notify({
      tone: 'error',
      message: tr(
        'A picture in this map couldn’t be downloaded, so the map file wasn’t saved. Check your connection and try again.',
      ),
    });
    return;
  }
  const url = URL.createObjectURL(new Blob([serializeMapFile(doc)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = mapFileName(doc);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const CHOICES = [
  { label: msg('Map file (backup)'), testId: 'download-file', run: downloadMapFile },
  { label: msg('This floor as an image (PNG)'), testId: 'download-image', run: downloadFloorImage },
  { label: msg('Print or save as PDF'), testId: 'download-print', run: openPrintFloor },
];

/**
 * The editor top bar's Download button and its menu. The menu opens below the button, lined up
 * with its right edge (the button sits near the right of the bar), and closes on a pick, a press
 * elsewhere or Escape.
 */
export function DownloadMenu() {
  const t = useTr();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const wrap = useDismiss<HTMLDivElement>(open, () => {
    if (wrap.current?.contains(document.activeElement)) button.current?.focus();
    setOpen(false);
  });
  const place = useMenuPlacement(open, button, menu, 'end');
  return (
    <div className="dropdown" ref={wrap}>
      <button
        ref={button}
        className="btn small"
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="download-map"
        title={t('Download a backup file of the map, save the floor as a picture, or print it')}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="download" size={14} /> {t('Download')}
      </button>
      {open && (
        <div className="menu download-menu" role="menu" ref={menu} style={place}>
          {CHOICES.map((c) => (
            <button
              key={c.testId}
              role="menuitem"
              data-testid={c.testId}
              onClick={() => {
                setOpen(false);
                void c.run();
              }}
            >
              <span>{t(c.label)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
