import { tr, useTr } from '../i18n/appText';
import { produce } from 'immer';
import { useEffect, useMemo, useRef, useState } from 'react';
import { readSketchPhoto } from '../cloud/sketchApi';
import { createSketchMap, type SketchPage } from '../model/sketchLayout';
import { SKETCH_LIMITS } from '../model/sketchReading';
import { Icon } from '../ui/icons';
import { LotPreview } from './LotPreview';
import { askForTilt, canUseCamera, SketchCamera } from './SketchCamera';

/** Photos one new map may be read from: a few pages of sketches, not a whole notebook. */
export const MAX_SKETCH_PHOTOS = 6;

/**
 * "From a photo of your sketch": the manager picks one photo per page of sketches, the app has
 * them read (src/cloud/sketchApi.ts), and shows the draft map beside every row it found, so each
 * count can be checked against the paper before the map is made. Anything the reader could not
 * read for sure is listed under "Check these".
 */
export function SketchPhotoMode({
  name,
  pages,
  onPages,
  onDrawInstead,
}: {
  name: string;
  pages: SketchPage[];
  onPages: (pages: SketchPage[]) => void;
  onDrawInstead: () => void;
}) {
  const t = useTr();
  const [reading, setReading] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [camera, setCamera] = useState(false);
  const [hasCamera] = useState(canUseCamera);
  // Photos are read one after another; a count changed while the next one is still being read must
  // not be lost when it arrives, so each new page joins the latest pages, not the ones at the start.
  const latest = useRef(pages);
  useEffect(() => {
    latest.current = pages;
  }, [pages]);
  const draft = useMemo(() => (pages.length ? createSketchMap(name || tr('Preview'), pages) : null), [name, pages]);

  const pick = async (files: File[]) => {
    setError('');
    const room = MAX_SKETCH_PHOTOS - pages.length - reading.length;
    const chosen = files.slice(0, Math.max(0, room));
    if (files.length > chosen.length) setError(tr('Up to {n} photos for one map.', { n: MAX_SKETCH_PHOTOS }));
    setReading((r) => [...r, ...chosen.map((f) => f.name)]);
    for (const file of chosen) {
      try {
        const page = await readSketchPhoto(file);
        latest.current = [...latest.current, page];
        onPages(latest.current);
      } catch (e) {
        setError(e instanceof Error ? e.message : tr('The photo could not be read.'));
      } finally {
        setReading((r) => r.filter((_, i) => i !== r.indexOf(file.name)));
      }
    }
  };
  const edit = (recipe: (draft: SketchPage[]) => void) => onPages(produce(pages, recipe));

  return (
    <div className="sketch-read">
      <div className="photo-start">
        {hasCamera && (
          <button
            type="button"
            className={`btn${pages.length ? '' : ' primary'}`}
            disabled={reading.length > 0 || pages.length >= MAX_SKETCH_PHOTOS}
            onClick={() => {
              askForTilt();
              setCamera(true);
            }}
            data-testid="sketch-camera-open"
          >
            {pages.length ? t('Take a photo of another page') : t('Take a photo of your sketch')}
          </button>
        )}
        <label className={`btn${pages.length || hasCamera ? '' : ' primary'}`}>
          {hasCamera
            ? t('Choose from your photos')
            : pages.length
              ? t('Add a photo of another page')
              : t('Choose photos of your sketch')}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            disabled={reading.length > 0 || pages.length >= MAX_SKETCH_PHOTOS}
            onChange={(e) => {
              void pick(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
            data-testid="sketch-file"
          />
        </label>
        {reading.length > 0 && (
          <p className="muted" role="status" data-testid="sketch-reading">
            {reading.length === 1
              ? t('Reading your sketch. This takes about a minute for each photo.')
              : t('Reading {n} photos. This takes about a minute for each photo.', { n: reading.length })}
          </p>
        )}
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        {!pages.length && !reading.length && (
          <ul className="photo-tips muted small">
            <li>{t('Take each photo from straight above, with the whole page in the picture and good light.')}</li>
            <li>{t('One photo for each page. A page may hold more than one floor.')}</li>
            <li>
              {t(
                'Write the number of spaces next to each row, such as “23 spaces”. The map is sized from them.',
              )}
            </li>
            <li>{t('You check every count before the map is made, and can change anything after.')}</li>
          </ul>
        )}
        {camera && (
          <SketchCamera
            onClose={() => setCamera(false)}
            onPhoto={(file) => {
              setCamera(false);
              void pick([file]);
            }}
          />
        )}
        <button type="button" className="link small" onClick={onDrawInstead} data-testid="draw-instead">
          {t('Rather draw over the photo yourself?')}
        </button>
      </div>

      {draft && (
        <div className="quick-lot">
          <figure className="quick-preview">
            <LotPreview doc={draft} />
            <figcaption>
              {t('Your photo is under the draft so you can compare. It stays on the map, faded, until you remove it.')}
            </figcaption>
          </figure>
          <div className="sketch-check" data-testid="sketch-check">
            {pages.map((page, p) =>
              page.floors.map((floor, f) => (
                <section key={`${p}-${f}`} className="sketch-floor">
                  <label className="stack">
                    {t('Floor name')}
                    <input
                      value={floor.name}
                      maxLength={40}
                      onChange={(e) => edit((d) => void (d[p].floors[f].name = e.target.value))}
                    />
                  </label>
                  <table className="sketch-rows">
                    <thead>
                      <tr>
                        <th>{t('Row')}</th>
                        <th>{t('Spaces')}</th>
                        <th>
                          <span className="sr-only">{t('Remove')}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {floor.rows.map((row, r) => (
                        <tr key={r}>
                          <td>
                            {row.label}
                            {!row.countWritten && (
                              <span className="hint"> {t('(counted from the drawing, please check)')}</span>
                            )}
                          </td>
                          <td>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={SKETCH_LIMITS.spacesPerRow}
                              value={row.count ?? ''}
                              placeholder="?"
                              aria-label={t('Spaces in {row}', { row: row.label })}
                              onChange={(e) =>
                                edit((d) => {
                                  const n = Math.round(Number(e.target.value));
                                  d[p].floors[f].rows[r].count =
                                    e.target.value && n > 0 ? Math.min(n, SKETCH_LIMITS.spacesPerRow) : null;
                                  d[p].floors[f].rows[r].countWritten = true;
                                })
                              }
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="icon-btn"
                              title={t('Remove this row')}
                              aria-label={`Remove ${row.label}`}
                              onClick={() => edit((d) => void d[p].floors[f].rows.splice(r, 1))}
                            >
                              <Icon name="close" size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {floor.unsure.length > 0 && (
                    <div className="sketch-unsure">
                      <strong>{t('Check these')}</strong>
                      <ul>
                        {floor.unsure.map((u, i) => (
                          <li key={i}>{u}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
