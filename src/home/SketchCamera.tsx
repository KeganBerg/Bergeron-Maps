import { useTr } from '../i18n/appText';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  checkFrame,
  FRAME_HINTS,
  pageFrame,
  screenToVideo,
  tiltFromFlat,
  toGrey,
  type FrameHint,
  type Rect,
} from '../model/sketchFrame';

/** Width of the small grey copy the guide checks; enough to see the page, cheap to check often. */
const LOOK_WIDTH = 160;
const LOOK_EVERY_MS = 250;
/** A little of the table is kept around the page so a corner just outside the frame isn't cut off. */
const CROP_MARGIN = 0.04;

/** Phones and tablets, where the camera is the natural way to get the sketch in. */
export function canUseCamera(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof matchMedia !== 'undefined' &&
    matchMedia('(pointer: coarse)').matches
  );
}

type OrientationPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

/**
 * iPhones only report tilt after asking, and only from a tap. Called from the tap that opens the
 * camera; if the person says no, the guide works without the "hold flat" check.
 */
export function askForTilt() {
  const ask = (globalThis.DeviceOrientationEvent as unknown as OrientationPermission | undefined)?.requestPermission;
  if (ask) void ask().catch(() => undefined);
}

/**
 * Full-screen camera for photographing a paper sketch. A page-shaped frame shows where the page
 * goes, and one plain hint at a time (model/sketchFrame.ts) says what to change: hold flat, more
 * light, move closer, hold still. The frame turns green when the shot is good. The photo is cropped
 * to the frame, so the reader gets the page and little else.
 */
export function SketchCamera({ onPhoto, onClose }: { onPhoto: (file: File) => void; onClose: () => void }) {
  const t = useTr();
  const video = useRef<HTMLVideoElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hint, setHint] = useState<FrameHint | null>(null);
  const [failed, setFailed] = useState(false);
  const tilt = useRef<number | null>(null);

  // The camera: the back one on a phone. It stops when the screen closes.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let alive = true;
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      })
      .then((s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => undefined);
        }
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    const onTilt = (e: DeviceOrientationEvent) => {
      tilt.current = tiltFromFlat(e.beta, e.gamma);
    };
    window.addEventListener('deviceorientation', onTilt);
    return () => window.removeEventListener('deviceorientation', onTilt);
  }, []);

  useEffect(() => {
    const el = view.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const frame = size.width ? pageFrame(size.width, size.height) : null;

  /** The frame in the camera picture's own pixels. */
  const frameInVideo = (v: HTMLVideoElement, f: Rect) =>
    screenToVideo(f, size, { width: v.videoWidth, height: v.videoHeight });

  // A few looks a second: a small grey copy of the picture goes through the checks.
  useEffect(() => {
    if (!frame) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let before: Uint8ClampedArray | null = null;
    const look = () => {
      const v = video.current;
      if (!ctx || !v || !v.videoWidth) return;
      const k = LOOK_WIDTH / v.videoWidth;
      canvas.width = LOOK_WIDTH;
      canvas.height = Math.round(v.videoHeight * k);
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const grey = toGrey(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      const f = frameInVideo(v, frame);
      const out = checkFrame(
        grey,
        { x: f.x * k, y: f.y * k, width: f.width * k, height: f.height * k },
        tilt.current,
        before,
      );
      before = out.sample;
      setHint(out.hint);
    };
    const timer = setInterval(look, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [frame?.width, frame?.height]); // eslint-disable-line react-hooks/exhaustive-deps

  const take = () => {
    const v = video.current;
    if (!v || !v.videoWidth || !frame) return;
    const f = frameInVideo(v, frame);
    const mx = f.width * CROP_MARGIN;
    const my = f.height * CROP_MARGIN;
    const x = Math.max(0, f.x - mx);
    const y = Math.max(0, f.y - my);
    const w = Math.min(v.videoWidth - x, f.width + 2 * mx);
    const h = Math.min(v.videoHeight - y, f.height + 2 * my);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w);
    canvas.height = Math.round(h);
    canvas.getContext('2d')?.drawImage(v, x, y, w, h, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onPhoto(new File([blob], `sketch-${Date.now()}.jpg`, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.92,
    );
  };

  const ready = hint === 'ready';
  return createPortal(
    <div className="sketch-camera" role="dialog" aria-modal="true" aria-label={t('Take a photo of your sketch')}>
      <div className="sketch-camera-view" ref={view}>
        <video ref={video} playsInline muted autoPlay data-testid="sketch-camera-video" />
        {frame && (
          <svg className="sketch-camera-guide" width={size.width} height={size.height} aria-hidden="true">
            <defs>
              <mask id="sketch-frame-hole">
                <rect width="100%" height="100%" fill="#fff" />
                <rect x={frame.x} y={frame.y} width={frame.width} height={frame.height} rx="6" fill="#000" />
              </mask>
            </defs>
            <rect width="100%" height="100%" fill="rgba(0,0,0,0.45)" mask="url(#sketch-frame-hole)" />
            <rect
              x={frame.x}
              y={frame.y}
              width={frame.width}
              height={frame.height}
              rx="6"
              fill="none"
              className={ready ? 'frame ready' : 'frame'}
            />
          </svg>
        )}
        <p className="sketch-camera-hint" role="status" data-testid="sketch-camera-hint">
          {failed
            ? t('The camera could not open. Allow camera access, or choose a photo instead.')
            : hint
              ? FRAME_HINTS[hint]
              : t('Line up the page with the frame')}
        </p>
      </div>
      <div className="sketch-camera-bar">
        <button type="button" className="sketch-camera-cancel" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button
          type="button"
          className={`sketch-camera-shutter${ready ? ' ready' : ''}`}
          onClick={take}
          disabled={failed}
          aria-label={t('Take photo')}
          data-testid="sketch-camera-take"
        />
        <span className="sketch-camera-spacer" />
      </div>
    </div>,
    document.body,
  );
}
