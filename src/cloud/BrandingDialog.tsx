import { msg, useTr } from '../i18n/appText';
import { useEffect, useRef, useState } from 'react';
import { brandFileProblem, normalizeHex, pixelHex, readableColor, type Branding } from '../model/branding';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/icons';
import { BrandingPreview } from './BrandingPreview';
import { brandFileUrl, saveBranding, uploadBrandFile } from './brandingStore';
import { useLogoPixels } from './logoPixels';

type ColorKey = 'brandColor' | 'barColor';

/** The two colors a company sets, with where each shows. */
const COLORS: { key: ColorKey; label: string; hint: string }[] = [
  {
    key: 'brandColor',
    label: msg('Brand color'),
    hint: msg('Buttons, links, the picked space and the directions route.'),
  },
  { key: 'barColor', label: msg('Top bar color'), hint: msg('The bar across the top of the app and the phone map.') },
];

/** A file chosen in the window but not stored yet, with a local address to show it. */
type Picked = { file: File; url: string };

/**
 * The branding window (white-label buyers only): name shown, logo, app icon, and the brand and top
 * bar colors by hex code or by picking from the logo, with a live preview. Nothing is stored until
 * Save, so closing the window leaves the branding as it was.
 */
export function BrandingDialog({
  companyId,
  initial,
  onClose,
  onSaved,
}: {
  companyId: string;
  initial: Branding;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTr();
  const [draft, setDraft] = useState<Branding>(initial);
  const [hex, setHex] = useState({ brandColor: initial.brandColor ?? '', barColor: initial.barColor ?? '' });
  const [logo, setLogo] = useState<Picked | null>(null);
  const [icon, setIcon] = useState<Picked | null>(null);
  const [picking, setPicking] = useState<ColorKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Local addresses of chosen files are let go when the window closes or the file is replaced.
  useEffect(() => () => void (logo && URL.revokeObjectURL(logo.url)), [logo]);
  useEffect(() => () => void (icon && URL.revokeObjectURL(icon.url)), [icon]);

  const logoUrl = logo?.url ?? brandFileUrl(draft.logoPath);
  const iconUrl = icon?.url ?? brandFileUrl(draft.iconPath);
  const pixels = useLogoPixels(logoUrl);

  const setColor = (key: ColorKey, value: string) => {
    setHex((h) => ({ ...h, [key]: value }));
    // A half-typed code leaves the preview on the last good color.
    const ok = value.trim() === '' ? null : normalizeHex(value);
    if (value.trim() === '' || ok) setDraft((d) => ({ ...d, [key]: ok }));
  };

  const choose = (kind: 'logo' | 'icon', file: File | undefined) => {
    if (!file) return;
    const problem = brandFileProblem(file);
    setError(problem);
    if (problem) return;
    const picked = { file, url: URL.createObjectURL(file) };
    if (kind === 'logo') setLogo(picked);
    else setIcon(picked);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const next = { ...draft, displayName: draft.displayName?.trim() || null };
      if (logo) next.logoPath = await uploadBrandFile(companyId, 'logo', logo.file);
      if (icon) next.iconPath = await uploadBrandFile(companyId, 'icon', icon.file);
      const problem = await saveBranding(companyId, next);
      if (problem) throw new Error(problem);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Your branding couldn’t be saved. Try again.'));
      setSaving(false);
    }
  };

  return (
    <Dialog
      title={t('Your branding')}
      large
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button className="btn primary" onClick={() => void save()} disabled={saving} data-testid="branding-save">
            {saving ? t('Saving…') : t('Save branding')}
          </button>
        </>
      }
    >
      <p className="muted">
        {t('Your name, logo and colors replace ours for your team and everyone who opens your maps.')}
      </p>
      <div className="brand-window">
        <div className="brand-form">
          <label className="brand-field">
            <span className="brand-label">{t('Company name shown')}</span>
            <input
              value={draft.displayName ?? ''}
              maxLength={120}
              onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
              data-testid="branding-name"
            />
          </label>

          <div className="brand-field">
            <span className="brand-label">{t('Logo')}</span>
            <LogoCanvas
              pixels={pixels}
              logoUrl={logoUrl}
              picking={picking}
              onPick={(color) => {
                if (picking) setColor(picking, color);
                setPicking(null);
              }}
            />
            <FileButton
              label={logoUrl ? t('Replace logo') : t('Upload logo')}
              onFile={(f) => choose('logo', f)}
              testId="branding-logo"
            />
            <span className="muted small">
              {t('PNG, JPG or WebP, up to 2 MB. A wide logo on a clear background works best.')}
            </span>
          </div>

          <div className="brand-field">
            <span className="brand-label">{t('App icon')}</span>
            <div className="brand-icon-row">
              {iconUrl ? (
                <img src={iconUrl} alt={t('Your app icon')} className="brand-icon" />
              ) : (
                <span className="brand-icon empty" />
              )}
              <FileButton
                label={iconUrl ? t('Replace') : t('Upload')}
                onFile={(f) => choose('icon', f)}
                testId="branding-icon"
              />
            </div>
            <span className="muted small">{t('A square picture for the browser tab and phone home screen.')}</span>
          </div>

          {COLORS.map((c) => {
            const value = draft[c.key];
            const shown = value ? readableColor(value) : null;
            return (
              <div className="brand-field" key={c.key}>
                <label className="brand-label" htmlFor={`brand-${c.key}`}>
                  {t(c.label)}
                </label>
                <div className="brand-color-row">
                  <span className="brand-swatch" style={{ background: value ?? 'transparent' }} />
                  <input
                    id={`brand-${c.key}`}
                    className="brand-hex"
                    value={hex[c.key]}
                    placeholder="#1d4ed8"
                    spellCheck={false}
                    onChange={(e) => setColor(c.key, e.target.value)}
                    onBlur={() => value && setHex((h) => ({ ...h, [c.key]: value }))}
                    aria-describedby={`brand-${c.key}-hint`}
                    data-testid={`branding-${c.key}`}
                  />
                  <button
                    type="button"
                    className={`btn small${picking === c.key ? ' on' : ''}`}
                    aria-pressed={picking === c.key}
                    disabled={!pixels}
                    onClick={() => setPicking(picking === c.key ? null : c.key)}
                  >
                    <Icon name="eyedropper" size={16} /> {t('Pick from logo')}
                  </button>
                </div>
                <span className="muted small" id={`brand-${c.key}-hint`}>
                  {t(c.hint)}
                </span>
                {shown?.adjusted && (
                  <span className="brand-note small">
                    {t('Text on this color is hard to read, so a slightly darker shade is used: {color}.', {
                      color: shown.color,
                    })}
                  </span>
                )}
              </div>
            );
          })}

          {pixels && pixels.palette.length > 0 && (
            <div className="brand-palette">
              <span className="muted small">{t('From your logo:')}</span>
              {pixels.palette.map((p) => (
                <button
                  key={p}
                  type="button"
                  className="brand-swatch button"
                  style={{ background: p }}
                  aria-label={t('Use {color} as the brand color', { color: p })}
                  title={p}
                  onClick={() => setColor('brandColor', p)}
                />
              ))}
            </div>
          )}
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="brand-preview-col">
          <span className="brand-label">{t('Live preview')}</span>
          <BrandingPreview branding={draft} logoUrl={logoUrl} iconUrl={iconUrl} />
        </div>
      </div>
    </Dialog>
  );
}

/** The logo drawn from its pixels; while picking, a click takes the color under the pointer. */
function LogoCanvas({
  pixels,
  logoUrl,
  picking,
  onPick,
}: {
  pixels: ReturnType<typeof useLogoPixels>;
  logoUrl: string | null;
  picking: ColorKey | null;
  onPick: (hex: string) => void;
}) {
  const t = useTr();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (pixels && ref.current) ref.current.getContext('2d')?.putImageData(pixels.data, 0, 0);
  }, [pixels]);
  if (!logoUrl) return <div className="brand-logo-box empty">{t('No logo yet')}</div>;
  if (!pixels)
    return (
      <div className="brand-logo-box">
        <img src={logoUrl} alt={t('Your logo')} />
      </div>
    );
  return (
    <div className={`brand-logo-box${picking ? ' picking' : ''}`}>
      <canvas
        ref={ref}
        width={pixels.data.width}
        height={pixels.data.height}
        role="img"
        aria-label={t('Your logo')}
        data-testid="branding-logo-canvas"
        onClick={(e) => {
          if (!picking) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * pixels.data.width;
          const y = ((e.clientY - r.top) / r.height) * pixels.data.height;
          const color = pixelHex(pixels.data.data, pixels.data.width, x, y);
          if (color) onPick(color);
        }}
      />
      {picking && <p className="brand-pick-hint small">{t('Click a color in your logo.')}</p>}
    </div>
  );
}

/** A button that opens the file picker for one picture. */
function FileButton({
  label,
  onFile,
  testId,
}: {
  label: string;
  onFile: (f: File | undefined) => void;
  testId: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn small" onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        data-testid={testId}
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </>
  );
}
