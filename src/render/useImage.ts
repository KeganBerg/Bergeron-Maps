import { useEffect, useRef, useState } from 'react';
import { needsSigning, pictureUrl } from '../model/pictureLinks';

const cache = new Map<string, HTMLImageElement>();
const MAX_CACHE = 600;

/**
 * Loads (and caches) an image for Konva. While a new source loads, the last
 * image this caller showed stays on screen, so restyling or resizing an
 * object never flickers.
 */
export function useImage(src: string | undefined): HTMLImageElement | undefined {
  const [, force] = useState(0);
  const last = useRef<HTMLImageElement>();
  const cached = src ? cache.get(src) : undefined;
  const ready = !!cached && cached.complete && cached.naturalWidth > 0;
  useEffect(() => {
    if (!src || ready) return;
    let img = cache.get(src);
    if (!img) {
      if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
      img = new Image();
      // Stored map pictures come from file storage; asking for them with CORS keeps
      // the canvas exportable (Save as picture / PDF) once they are drawn on it.
      if (/^https?:/.test(src)) img.crossOrigin = 'anonymous';
      cache.set(src, img);
      // Stored map pictures are private: they load through a short-lived signed link.
      if (needsSigning(src)) {
        const pending = img;
        // A picture that couldn't be opened (offline, say) is tried again the next time it is shown.
        pending.addEventListener('error', () => cache.get(src) === pending && cache.delete(src), { once: true });
        void pictureUrl(src).then((url) => {
          pending.src = url;
        });
      } else img.src = src;
    }
    const onLoad = () => force((n) => n + 1);
    img.addEventListener('load', onLoad);
    return () => img!.removeEventListener('load', onLoad);
  }, [src, ready]);
  if (!src) return (last.current = undefined);
  if (ready) last.current = cached;
  return last.current;
}

/**
 * Shows the picture at `url` from `dataUrl`, a copy already in memory (a
 * picture just uploaded), so it isn't downloaded straight back.
 */
export function primeImage(url: string, dataUrl: string) {
  if (cache.has(url)) return;
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
  const img = new Image();
  img.src = dataUrl;
  cache.set(url, img);
}

/** True while a picture asked for is still downloading (a printed copy of the map waits for them). */
export const imagesLoading = () => [...cache.values()].some((img) => !img.complete);
