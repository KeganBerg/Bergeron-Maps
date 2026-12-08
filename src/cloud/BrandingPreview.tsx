import type React from 'react';
import { brandVars, type Branding } from '../model/branding';

/**
 * The branding window's live preview: a small copy of the app (top bar, side bar, a site's maps)
 * and of the phone viewer with a space picked, painted with the colors and logo being chosen. It
 * uses the same CSS variables the branded app will (model/branding.ts brandVars), so what the
 * account lead sees here is what their team and visitors get.
 */
export function BrandingPreview({
  branding,
  logoUrl,
  iconUrl,
}: {
  branding: Branding;
  logoUrl: string | null;
  iconUrl: string | null;
}) {
  const vars = brandVars(branding) as React.CSSProperties;
  const name = branding.displayName?.trim() || 'Your company';
  const mark = iconUrl ?? logoUrl;
  return (
    <div className="brand-preview" style={vars} aria-label="Live preview" role="img" data-testid="brand-preview">
      <div className="brand-preview-app">
        <div className="brand-preview-bar">
          {logoUrl ? (
            <img src={logoUrl} alt="" className="brand-preview-logo" />
          ) : (
            <span className="brand-preview-name">{name}</span>
          )}
          <span className="brand-preview-user">Account</span>
        </div>
        <div className="brand-preview-body">
          <div className="brand-preview-nav">
            <span className="on">Maps</span>
            <span>Sites &amp; people</span>
            <span>Training</span>
          </div>
          <div className="brand-preview-main">
            <div className="brand-preview-head">
              <strong>Site Name</strong>
              <span className="brand-preview-btn">New map</span>
            </div>
            <div className="brand-preview-row">
              North lot<span>Live</span>
            </div>
            <div className="brand-preview-row">
              Garage<span>Draft</span>
            </div>
          </div>
        </div>
      </div>
      <div className="brand-preview-phone">
        <div className="brand-preview-bar">
          {mark && <img src={mark} alt="" className="brand-preview-icon" />}
          <span className="brand-preview-name">North lot</span>
        </div>
        <div className="brand-preview-lot">
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} className={i === 9 ? 'picked' : undefined}>
              {i + 1}
            </span>
          ))}
        </div>
        <div className="brand-preview-card">
          <span>Space 10</span>
          <span className="brand-preview-btn">Directions</span>
        </div>
      </div>
    </div>
  );
}
