import { useEffect, useState } from 'react';
import { logoPalette } from '../model/branding';

/** The logo's pixels, at most this size, which is plenty to pick a color from. */
const MAX_W = 480;
const MAX_H = 160;

export interface LogoPixels {
  data: ImageData;
  /** The main colors of the logo, most used first (model/branding.ts logoPalette). */
  palette: string[];
}

/**
 * Loads a logo into a canvas to read its colors, for the branding window's eyedropper and swatches.
 * Stored logos come from Supabase Storage, which allows other sites to read them (CORS), so the
 * canvas stays readable; a logo just chosen from the computer is a local blob address.
 */
export function useLogoPixels(url: string | null): LogoPixels | null {
  const [pixels, setPixels] = useState<{ url: string; value: LogoPixels } | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!alive || !img.naturalWidth) return;
      const scale = Math.min(1, MAX_W / img.naturalWidth, MAX_H / img.naturalHeight);
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      try {
        const data = ctx.getImageData(0, 0, w, h);
        setPixels({ url, value: { data, palette: logoPalette(data.data) } });
      } catch {
        // A logo the browser won't let us read (no CORS): no eyedropper, hex codes still work.
      }
    };
    img.src = url;
    return () => {
      alive = false;
    };
  }, [url]);
  return pixels && pixels.url === url ? pixels.value : null;
}
