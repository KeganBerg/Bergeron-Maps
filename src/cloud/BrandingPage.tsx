import { useTr } from '../i18n/appText';
import { useState, type ReactNode } from 'react';
import { AppHeader } from '../home/AppHeader';
import type { Branding } from '../model/branding';
import { BrandingDialog } from './BrandingDialog';
import { BrandingPreview } from './BrandingPreview';
import { brandFileUrl } from './brandingStore';

/**
 * Branding, for the account lead of a company that bought the white-label add-on: what is set
 * today, with a live preview, and the button that opens the branding window.
 */
export function BrandingPage({
  companyId,
  companyName,
  branding,
  onSaved,
  nav,
  account,
}: {
  companyId: string;
  companyName: string;
  branding: Branding;
  onSaved: () => void;
  nav?: ReactNode;
  account?: ReactNode;
}) {
  const t = useTr();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const set = !!(branding.logoPath || branding.brandColor || branding.barColor || branding.displayName);
  const facts: [string, ReactNode][] = [
    [t('Company name shown'), branding.displayName || companyName],
    [t('Logo'), branding.logoPath ? t('Uploaded') : t('Not set')],
    [t('App icon'), branding.iconPath ? t('Uploaded') : branding.logoPath ? t('Uses your logo') : t('Not set')],
    [t('Brand color'), <ColorFact key="b" value={branding.brandColor} />],
    [t('Top bar color'), <ColorFact key="t" value={branding.barColor} />],
  ];
  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className="home-main branding" data-testid="branding-page">
        <div className="page-head">
          <h2>
            {t('Branding')} <span className="page-sub">{companyName}</span>
          </h2>
          {branding.enabled && (
            <button className="btn primary" onClick={() => setOpen(true)} data-testid="branding-edit">
              {set ? t('Edit branding') : t('Set up branding')}
            </button>
          )}
        </div>
        {!branding.enabled ? (
          <section className="panel-card billing-card">
            <p className="muted">
              {t('White-label isn’t turned on for this company. It can be turned on from All accounts.')}
            </p>
          </section>
        ) : (
          <div className="branding-cols">
            <section className="panel-card">
              {saved && (
                <p className="billing-status" role="status">
                  {t('Branding saved.')}
                </p>
              )}
              <dl className="billing-rows">
                {facts.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="panel-card">
              <h3>{t('Preview')}</h3>
              <BrandingPreview
                branding={branding}
                logoUrl={brandFileUrl(branding.logoPath)}
                iconUrl={brandFileUrl(branding.iconPath)}
              />
            </section>
          </div>
        )}
      </main>
      {open && (
        <BrandingDialog
          companyId={companyId}
          initial={branding}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            setSaved(true);
            onSaved();
          }}
        />
      )}
    </div>
  );
}

function ColorFact({ value }: { value: string | null }) {
  const t = useTr();
  if (!value) return <>{t('Not set')}</>;
  return (
    <span className="brand-color-fact">
      <span className="brand-swatch small" style={{ background: value }} /> {value}
    </span>
  );
}
