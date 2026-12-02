import { useMemo, useRef, useState } from 'react';
import { useSketchReading } from '../cloud/sketchApi';
import { createMap } from '../model/factory';
import {
  clampQuickLot,
  createQuickLot,
  QUICK_LOT_DEFAULTS,
  QUICK_LOT_LIMITS,
  quickLotTotal,
  type QuickLotSpec,
} from '../model/quickLot';
import { createSketchMap, sketchTotal, type SketchPage } from '../model/sketchLayout';
import type { MapDocument } from '../model/types';
import { Dialog } from '../ui/Dialog';
import { LotPreview } from './LotPreview';
import { SketchPhotoMode } from './SketchPhotoMode';
import { setStartPhoto } from '../editor/startPhoto';
import { MAX_IMAGE_BYTES } from '../editor/imageStore';

const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';

/** Why a chosen sketch photo can't be used, in plain words, or '' when it can. */
function photoProblem(file: File): string {
  if (!PHOTO_TYPES.split(',').includes(file.type))
    return 'Use a JPG, PNG or WebP photo. iPhone photos in HEIC can be saved as JPG first.';
  if (file.size > MAX_IMAGE_BYTES) return 'That photo is larger than 15 MB. Use a smaller copy.';
  return '';
}

const FIELDS: { key: keyof QuickLotSpec; label: string; hint: string }[] = [
  { key: 'floors', label: 'Floors', hint: '1 for a surface lot' },
  { key: 'rows', label: 'Rows per floor', hint: 'Lettered A, B, C…' },
  { key: 'spacesPerRow', label: 'Spaces per row', hint: 'Numbered 1, 2, 3…' },
  { key: 'accessible', label: 'Accessible spaces', hint: 'Start of row A' },
];

/**
 * New map, built for the busy manager: answer four numbers and get a full,
 * numbered layout to adjust, have a photo of the paper sketch read into a draft
 * (or just laid under the map to draw over), or start from an empty canvas.
 */
export function NewMapDialog({
  site,
  onCreate,
  onClose,
}: {
  site?: string;
  onCreate: (doc: MapDocument, site?: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'quick' | 'photo' | 'blank'>('quick');
  // "Draw over a photo of your sketch": the photo goes under the new map when the editor opens it.
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState('');
  // "From a photo of your sketch": the sketch is read into a draft map, when the server can read it.
  const canRead = useSketchReading();
  const [drawOver, setDrawOver] = useState(false);
  const [pages, setPages] = useState<SketchPage[]>([]);
  const readMode = mode === 'photo' && canRead && !drawOver;
  const sketchSpaces = useMemo(() => sketchTotal(pages), [pages]);
  // A double-click (or Enter then a click) must not create the map twice and use up two slots.
  const busy = useRef(false);
  const [creating, setCreating] = useState(false);
  const [raw, setRaw] = useState<Record<keyof QuickLotSpec, string>>({
    floors: String(QUICK_LOT_DEFAULTS.floors),
    rows: String(QUICK_LOT_DEFAULTS.rows),
    spacesPerRow: String(QUICK_LOT_DEFAULTS.spacesPerRow),
    accessible: String(QUICK_LOT_DEFAULTS.accessible),
  });
  const spec = clampQuickLot({
    floors: Number(raw.floors),
    rows: Number(raw.rows),
    spacesPerRow: Number(raw.spacesPerRow),
    accessible: Number(raw.accessible),
  });
  const preview = useMemo(
    () => createQuickLot('preview', spec),
    [spec.floors, spec.rows, spec.spacesPerRow, spec.accessible],
  );
  const total = quickLotTotal(spec);

  // A new site needs a real name; otherwise empty "Untitled site" entries pile up on the home page.
  const needsName = !site && !name.trim();
  const needsPhoto = readMode ? sketchSpaces === 0 : mode === 'photo' && !photo;
  const pickPhoto = (file: File | undefined) => {
    const problem = file ? photoProblem(file) : '';
    setPhotoError(problem);
    setPhoto(file && !problem ? file : null);
  };
  const fallback = 'New map';
  const create = async () => {
    if (needsName || needsPhoto || busy.current) return;
    busy.current = true;
    setCreating(true);
    try {
      setStartPhoto(mode === 'photo' && !readMode ? photo : null);
      const title = name.trim() || fallback;
      await onCreate(
        mode === 'quick' ? createQuickLot(title, spec) : readMode ? createSketchMap(title, pages) : createMap(title),
        site,
      );
    } finally {
      busy.current = false;
      setCreating(false);
    }
  };

  return (
    <Dialog
      title={site ? `New map at ${site}` : 'New site map'}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            onClick={() => void create()}
            disabled={needsName || needsPhoto || creating}
            title={needsName ? 'Enter a site name first' : needsPhoto ? 'Choose a photo first' : undefined}
            data-testid="create-map"
          >
            {mode === 'quick'
              ? `Create map with ${total} spaces`
              : readMode
                ? `Create map with ${sketchSpaces} spaces`
                : mode === 'photo'
                  ? 'Create map and add photo'
                  : 'Create blank map'}
          </button>
        </>
      }
    >
      <form
        className="new-map"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <label className="stack">
          {site ? 'Map name' : 'Site name'}
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={site ? 'e.g. Overflow lot' : 'Site Name'}
            maxLength={80}
            data-testid="map-name-input"
          />
        </label>

        <div className="segmented" role="radiogroup" aria-label="How to start">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'quick'}
            className={mode === 'quick' ? 'on' : ''}
            onClick={() => setMode('quick')}
            data-testid="mode-quick"
          >
            <strong>Build it for me</strong>
            <span>Answer four numbers, adjust after</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'photo'}
            className={mode === 'photo' ? 'on' : ''}
            onClick={() => setMode('photo')}
            data-testid="mode-photo"
          >
            <strong>{canRead ? 'From a photo of your sketch' : 'Draw over a photo'}</strong>
            <span>{canRead ? 'We read it and draw a draft' : 'Your sketch goes under the map'}</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'blank'}
            className={mode === 'blank' ? 'on' : ''}
            onClick={() => setMode('blank')}
            data-testid="mode-blank"
          >
            <strong>Start blank</strong>
            <span>Draw everything yourself</span>
          </button>
        </div>

        {mode === 'quick' && (
          <div className="quick-lot">
            <div className="quick-fields">
              {FIELDS.map((f) => (
                <label key={f.key} className="stack">
                  {f.label}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={QUICK_LOT_LIMITS[f.key].min}
                    max={QUICK_LOT_LIMITS[f.key].max}
                    value={raw[f.key]}
                    onChange={(e) => setRaw({ ...raw, [f.key]: e.target.value })}
                    data-testid={`quick-${f.key}`}
                  />
                  <span className="hint">{f.hint}</span>
                </label>
              ))}
            </div>
            <figure className="quick-preview">
              <LotPreview doc={preview} />
              <figcaption>
                {spec.floors > 1 ? `${spec.floors} floors, ${total} spaces. ` : `${total} spaces. `}Lanes, entrance
                {spec.floors > 1 ? ', ramps and stairs' : ' and exit'} are added for you. Move or renumber anything
                afterward.
              </figcaption>
            </figure>
          </div>
        )}
        {readMode && (
          <SketchPhotoMode name={name} pages={pages} onPages={setPages} onDrawInstead={() => setDrawOver(true)} />
        )}
        {mode === 'photo' && !readMode && (
          <div className="photo-start">
            <label className="btn">
              {photo ? 'Choose another photo' : 'Choose a photo'}
              <input
                type="file"
                accept={PHOTO_TYPES}
                hidden
                onChange={(e) => pickPhoto(e.target.files?.[0])}
                data-testid="photo-file"
              />
            </label>
            {photo && (
              <p className="muted ellipsis" data-testid="photo-name">
                {photo.name}
              </p>
            )}
            {photoError && (
              <p className="error-text" role="alert">
                {photoError}
              </p>
            )}
            <ul className="photo-tips muted small">
              <li>Take the photo from straight above, with the whole page in the picture.</li>
              <li>Use one photo for each floor.</li>
              <li>JPG, PNG or WebP, up to 15 MB.</li>
              <li>
                Sketches aren&apos;t to scale: unlock the photo in Layers and stretch it until a sketched space matches
                a drawn one.
              </li>
            </ul>
            {canRead && (
              <button type="button" className="link small" onClick={() => setDrawOver(false)}>
                Have the sketch read for you instead
              </button>
            )}
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
