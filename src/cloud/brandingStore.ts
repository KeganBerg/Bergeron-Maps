import { useCallback, useEffect, useState } from 'react';
import { BRAND_FILE_TYPES, type Branding } from '../model/branding';
import { friendly, supabase } from './client';

/**
 * A company's white-label branding in the database (migration 20261208010000_company_branding):
 * the row in company_branding and the logo and icon files in the public `brand-assets` bucket,
 * named `<company id>/<logo|icon>-<sha256>.<type>` so a file never changes once stored.
 */
export const BRAND_BUCKET = 'brand-assets';

export const NO_BRANDING: Branding = {
  enabled: false,
  displayName: null,
  logoPath: null,
  iconPath: null,
  brandColor: null,
  barColor: null,
};

type Row = {
  enabled: boolean;
  display_name: string | null;
  logo_path: string | null;
  icon_path: string | null;
  brand_color: string | null;
  bar_color: string | null;
};

/** The address a stored logo or icon loads from. */
export const brandFileUrl = (path: string | null) =>
  path && supabase ? supabase.storage.publicUrl(BRAND_BUCKET, path) : null;

/** The company's branding; `NO_BRANDING` while it loads or when it never had white-label. */
export function useBranding(companyId: string | null): { branding: Branding; loaded: boolean; reload: () => void } {
  const [state, setState] = useState<{ for: string | null; branding: Branding }>({ for: null, branding: NO_BRANDING });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!companyId || !supabase) return;
    let alive = true;
    void supabase
      .from('company_branding')
      .select('enabled, display_name, logo_path, icon_path, brand_color, bar_color')
      .eq('company_id', companyId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        const r = data as Row | null;
        setState({
          for: companyId,
          branding: r
            ? {
                enabled: r.enabled,
                displayName: r.display_name,
                logoPath: r.logo_path,
                iconPath: r.icon_path,
                brandColor: r.brand_color,
                barColor: r.bar_color,
              }
            : NO_BRANDING,
        });
      });
    return () => {
      alive = false;
    };
  }, [companyId, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const loaded = state.for === companyId;
  return { branding: loaded ? state.branding : NO_BRANDING, loaded, reload };
}

/** Stores a logo or icon file and answers its path. */
export async function uploadBrandFile(companyId: string, kind: 'logo' | 'icon', file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const path = `${companyId}/${kind}-${hash}.${BRAND_FILE_TYPES[file.type]}`;
  await supabase!.storage.upload(BRAND_BUCKET, path, file, file.type);
  return path;
}

/** Saves the branding window. Answers a message to show, or null when saved. */
export async function saveBranding(companyId: string, b: Branding): Promise<string | null> {
  const { error } = await supabase!.rpc('set_company_branding', {
    p_company: companyId,
    p_display_name: b.displayName ?? '',
    p_logo_path: b.logoPath ?? '',
    p_icon_path: b.iconPath ?? '',
    p_brand_color: b.brandColor ?? '',
    p_bar_color: b.barColor ?? '',
  });
  return error ? friendly(error) : null;
}

/** Admins only: turns the paid white-label add-on on or off for a company. */
export const setWhiteLabel = (companyId: string, on: boolean) =>
  supabase!.rpc('admin_set_white_label', { p_company: companyId, p_on: on });
