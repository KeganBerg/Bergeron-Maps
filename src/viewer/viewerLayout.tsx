import { useLayoutEffect, useRef, type RefObject, type MutableRefObject } from 'react';
import type { MapDocument, MapObject } from '../model/types';
import { navigate } from '../router';
import { useLanguageInfo, useT } from '../i18n/useLanguage';
import type { Directions } from './directionsTypes';

/** Keeping things on screen in the viewer: the place being asked about, the tapped space, the info card. */

type View = { x: number; y: number; scale: number };

/** Asking "where are you starting from?" opens a panel over the map: keep the place being asked about in view,
 * above the panel on a phone, or beside it on a wide screen. */
export function useKeepAskedPlaceInView({
  dir,
  doc,
  floorId,
  boxRef,
  viewRef,
  setView,
}: {
  dir: Directions | null;
  doc: MapDocument | null;
  floorId: string;
  boxRef: RefObject<HTMLDivElement>;
  viewRef: MutableRefObject<View>;
  setView: (v: View) => void;
}) {
  useLayoutEffect(() => {
    if (dir?.stage !== 'pick' || !doc) return;
    const box = boxRef.current;
    const sheet = box?.querySelector('.dir-sheet');
    const o = doc.floors
      .find((f) => f.id === dir.goal.floorId && f.id === floorId)
      ?.objects.find((x) => x.id === dir.goal.objectId);
    if (!box || !sheet || !o) return;
    const b = box.getBoundingClientRect();
    const sh = sheet.getBoundingClientRect();
    const v = viewRef.current;
    const r = (Math.max(o.width, o.height) / 2) * v.scale + 16;
    const sx = v.x + o.x * v.scale;
    const sy = v.y + o.y * v.scale;
    const top = sh.top - b.top;
    const left = sh.left - b.left;
    const right = sh.right - b.left;
    if (!(sx + r > left && sx - r < right && sy + r > top)) return;
    const beside = sh.width < b.width * 0.6;
    const next = beside ? { ...v, x: v.x + (right + (b.width - right) / 2 - sx) } : { ...v, y: v.y + (top / 2 - sy) };
    viewRef.current = next;
    setView(next);
  }, [dir?.stage, floorId]);
}

/**
 * Room the info card takes at the bottom of the map: a guess until the card has been shown, then its real height
 * (it varies with the buttons). Once the card is on screen, measure it: the map button sits just above it on a
 * phone, and if the space turned out to be under it, slide the map a little more (reKeep, set by the page).
 */
export function useCardRoom(boxRef: RefObject<HTMLDivElement>, tappedId: string | undefined) {
  const cardRoom = useRef(160);
  const reKeep = useRef<(id: string) => void>(() => {});
  useLayoutEffect(() => {
    const box = boxRef.current;
    const card = box?.querySelector<HTMLElement>('.info-card');
    if (!box || !card || !tappedId) return;
    const b = box.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const room = Math.round(b.bottom - c.top) + 12;
    box.style.setProperty('--sheet-room', `${room}px`);
    // A card beside the map (wide screens) doesn't cover the middle of it.
    if (c.width > b.width * 0.6 && room !== cardRoom.current) {
      cardRoom.current = room;
      reKeep.current(tappedId);
    }
  }, [tappedId]);
  return { cardRoom, reKeep };
}

/** The view slid just enough that a tapped space is on screen and not under the info card; null if it already is. */
export function keptInView(o: MapObject, v: View, size: { width: number; height: number }, cardRoom: number) {
  const sx = v.x + o.x * v.scale;
  const sy = v.y + o.y * v.scale;
  const r = (Math.max(o.width, o.height) / 2) * v.scale + 12;
  let dx = 0;
  let dy = 0;
  if (sx - r < 0) dx = r - sx;
  else if (sx + r > size.width) dx = size.width - (sx + r);
  if (sy + r > size.height - cardRoom) dy = size.height - cardRoom - (sy + r);
  else if (sy - r < 0) dy = r - sy;
  return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : null;
}

/** The whole-page message while the map loads, or when it can't be shown. */
export function ViewerMessage({ text, retry, backTo }: { text: string; retry?: () => void; backTo?: string | null }) {
  const t = useT();
  const lang = useLanguageInfo();
  return (
    <div className="page-message" lang={lang.htmlLang}>
      <p>{text}</p>
      {retry && (
        <button className="btn primary" onClick={retry}>
          {t.tryAgain}
        </button>
      )}
      {retry && backTo != null && (
        <button className="btn" onClick={() => navigate(backTo)}>
          {t.allMaps}
        </button>
      )}
    </div>
  );
}
