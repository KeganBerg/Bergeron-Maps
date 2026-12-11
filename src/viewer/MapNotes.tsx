import { useEffect, useId, useRef, useState } from 'react';
import { NOTE_LIMIT, cleanNote, readNote, saveNote } from '../model/mapNotes';
import { useT } from '../i18n/useLanguage';
import { Icon } from '../ui/icons';
import { useDismiss } from '../ui/useDismiss';

/**
 * The notes button beside "Show whole floor", and the small box it opens. A worker jots down
 * something short for later, such as the VIN of the car parked in front of theirs, so they can
 * pick up the right keys. The note is kept on this device for this map (model/mapNotes.ts).
 */
export function MapNotes({ mapId }: { mapId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(() => readNote(mapId));
  const [asking, setAsking] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();

  useEffect(() => setNote(readNote(mapId)), [mapId]);

  const close = () => {
    // Focus goes back to the button only when it was in the box (not after a tap on the map).
    if (wrapRef.current?.contains(document.activeElement)) buttonRef.current?.focus();
    setOpen(false);
    setAsking(false);
  };
  const wrapRef = useDismiss<HTMLDivElement>(open, close);

  const change = (text: string) => {
    const kept = cleanNote(text);
    setNote(kept);
    saveNote(mapId, kept);
  };

  const erase = () => {
    change('');
    setAsking(false);
    boxRef.current?.focus();
  };

  const full = [...note].length >= NOTE_LIMIT;

  return (
    <div className="map-notes" ref={wrapRef}>
      <button
        ref={buttonRef}
        className={`fab notes-fab${open ? ' on' : ''}`}
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={t.notesButton}
        aria-expanded={open}
        title={t.notesButton}
        data-testid="notes-button"
      >
        <Icon name="note" />
      </button>
      {open && (
        <section className="notes-pop" role="dialog" aria-labelledby={titleId} data-testid="notes-box">
          <h2 id={titleId}>{t.notesTitle}</h2>
          <textarea
            ref={boxRef}
            autoFocus
            rows={4}
            value={note}
            placeholder={t.notesPlaceholder}
            aria-labelledby={titleId}
            onChange={(e) => change(e.target.value)}
          />
          <p className="notes-hint">{full ? t.notesLimit(NOTE_LIMIT) : t.notesPrivate}</p>
          {asking ? (
            <div className="notes-ask" role="alertdialog" aria-label={t.notesEraseAsk}>
              <p>{t.notesEraseAsk}</p>
              <div className="notes-actions">
                <button className="btn" onClick={() => setAsking(false)} autoFocus>
                  {t.no}
                </button>
                <button className="btn danger" onClick={erase} data-testid="notes-erase-yes">
                  {t.yes}
                </button>
              </div>
            </div>
          ) : (
            <div className="notes-actions">
              <button className="btn" disabled={!note} onClick={() => setAsking(true)} data-testid="notes-erase">
                {t.notesErase}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
