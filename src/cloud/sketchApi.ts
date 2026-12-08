import { tr } from '../i18n/appText';
import { useEffect, useState } from 'react';
import { parseSketchReading } from '../model/sketchReading';
import type { SketchPage } from '../model/sketchLayout';
import { supabase } from './client';

/**
 * Reads a photo of a hand-drawn sketch through the site's Worker (worker/sketch.js, which asks
 * Claude). The photo is shrunk on the device first: Claude reads a photo about 1,568 px on its
 * long side as well as a larger one, and a smaller upload is quicker on a phone connection.
 */

const LONG_SIDE = 1568;

/** Whether the Worker can read sketches (signed in, and the key is set on the server). */
export function useSketchReading(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    fetch('/api/sketch')
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { on?: boolean } | null) => alive && setOn(b?.on === true))
      .catch(() => alive && setOn(false));
    return () => {
      alive = false;
    };
  }, []);
  return on;
}

/** Loads the picture and redraws it as a JPEG no longer than LONG_SIDE, the way it will be read. */
async function shrink(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(tr('This photo format isn’t supported. Use a JPG or PNG photo.')));
      i.src = url;
    });
    const scale = Math.min(1, LONG_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.round(img.naturalWidth * scale);
    const height = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(tr('This device couldn’t prepare the photo. Try another browser.'));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.85), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Sends one photo to be read. Answers the page to build from, or throws with a message to show. */
export async function readSketchPhoto(file: File): Promise<SketchPage> {
  if (!file.type.startsWith('image/'))
    throw new Error(tr('That file isn’t a photo. Use a JPG or PNG photo of the sketch.'));
  const { data } = await supabase!.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error(tr('Sign in again, then try the photo again.'));
  const photo = await shrink(file);
  const r = await fetch('/api/sketch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ image: photo.dataUrl.slice(photo.dataUrl.indexOf(',') + 1), mediaType: 'image/jpeg' }),
  }).catch(() => null);
  if (!r) throw new Error(tr('The photo couldn’t be sent. Check the connection and try again.'));
  const body = (await r.json().catch(() => null)) as { success?: boolean; error?: string; reading?: unknown } | null;
  if (!r.ok || !body?.success)
    throw new Error(body?.error || tr('The photo could not be read just now. Try again in a minute.'));
  const floors = parseSketchReading(body.reading);
  if (!floors.length)
    throw new Error(tr('No parking rows were found in this photo. Try a clearer photo taken from straight above.'));
  return { width: photo.width, height: photo.height, floors, photo: photo.dataUrl, fileName: file.name };
}
