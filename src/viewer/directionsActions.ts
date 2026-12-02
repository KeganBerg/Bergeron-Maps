import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { findRoute, placeLabel, type Route } from '../model/route';
import type { MapDocument, MapObject } from '../model/types';
import { interiorFloors } from '../model/interiors';
import type { MapWords } from '../model/words';
import { fitViewport, floorBounds } from '../render/viewport';
import { type Directions, type Goal, type Start, sheetRoom } from './directionsTypes';
import { boxOf, fromHint } from './viewerHelpers';

/** Where keyboard focus goes after the next render (see ViewerPage). */
export type FocusTarget = 'card' | 'sheet' | 'directions' | 'list' | 'list-button' | 'side' | 'side-button' | 'search';
type View = { x: number; y: number; scale: number };

/** Starting, running and closing walking directions in the viewer. Made fresh on every render of ViewerPage. */
export function directionsActions({
  doc,
  size,
  words,
  avoidStairs,
  dir,
  setDir,
  setFloorId,
  setFocus,
  setTapped,
  setView,
  viewRef,
  lastFit,
  moveFocus,
}: {
  doc: MapDocument;
  size: { width: number; height: number };
  words: MapWords;
  avoidStairs: boolean;
  dir: Directions | null;
  setDir: Dispatch<SetStateAction<Directions | null>>;
  setFloorId: (id: string) => void;
  setFocus: (f: { id: string; floorId: string } | null) => void;
  setTapped: (o: MapObject | null) => void;
  setView: (v: View) => void;
  viewRef: MutableRefObject<View>;
  lastFit: MutableRefObject<string>;
  moveFocus: MutableRefObject<FocusTarget | null>;
}) {
  /** Shows one floor of the route, zoomed to fit above the directions panel. */
  const showFloorOfRoute = (route: Route, floorId: string) => {
    const f = doc.floors.find((x) => x.id === floorId);
    if (!f) return;
    setFloorId(floorId);
    lastFit.current = `${floorId}:${size.width}x${size.height}`;
    const pts = route.legs.filter((l) => l.floorId === floorId).flatMap((l) => l.points);
    const box = pts.length ? boxOf(pts) : floorBounds(f);
    const room = { width: size.width, height: Math.max(160, size.height - sheetRoom(size.height)) };
    const v = fitViewport(
      box && { x: box.x - 30, y: box.y - 30, width: box.width + 60, height: box.height + 60 },
      room,
      24,
    );
    const next = { ...v, scale: Math.min(v.scale, 2.5) };
    // fitViewport centers in the room above the panel; recenter for the capped scale.
    if (box) {
      next.x = room.width / 2 - (box.x + box.width / 2) * next.scale;
      next.y = room.height / 2 - (box.y + box.height / 2) * next.scale;
    }
    viewRef.current = next;
    setView(next);
  };

  const runRoute = (goal: Goal, start: Start, avoid = avoidStairs) => {
    // The Avoid stairs box stays in place (and keeps focus) while the route is redrawn.
    if (!(document.activeElement instanceof HTMLInputElement)) moveFocus.current = 'sheet';
    setDir({ stage: 'busy', goal, start });
    setFocus({ id: goal.objectId, floorId: goal.floorId });
    // Let the "Finding the way" panel paint before the search runs.
    setTimeout(() => {
      const r = findRoute(doc, start, goal, { avoidStairs: avoid, words });
      if (moveFocus.current === null && !(document.activeElement instanceof HTMLInputElement))
        moveFocus.current = 'sheet';
      if (!r.ok) return setDir({ stage: 'none', goal, start, reason: r.reason });
      setDir({ stage: 'route', goal, start, route: r.route });
      showFloorOfRoute(r.route, r.route.legs[0]?.floorId ?? r.route.steps[0]?.floorId ?? start.floorId);
    }, 30);
  };

  const startDirections = (o: MapObject) => {
    const f = doc.floors.find((x) => x.objects.includes(o));
    if (!f) return;
    const goal: Goal = { floorId: f.id, objectId: o.id, x: o.x, y: o.y, name: placeLabel(o, words) };
    const hint = fromHint();
    const hf = hint ? doc.floors.find((x) => x.objects.some((y) => y.id === hint)) : undefined;
    const ho = hf?.objects.find((y) => y.id === hint);
    if (hf && ho && ho.id !== o.id)
      return runRoute(goal, { floorId: hf.id, objectId: ho.id, x: ho.x, y: ho.y, name: placeLabel(ho, words) });
    moveFocus.current = 'sheet';
    setDir({ stage: 'pick', goal });
  };

  const endDirections = () => {
    const goal = dir?.goal;
    moveFocus.current = 'directions';
    setDir(null);
    if (goal) {
      const f = doc.floors.find((x) => x.id === goal.floorId);
      const o = f?.objects.find((x) => x.id === goal.objectId);
      if (f && o) {
        setFloorId(f.id);
        setTapped(o);
        setFocus({ id: o.id, floorId: f.id });
      }
    }
  };

  return { showFloorOfRoute, runRoute, startDirections, endDirections };
}

/** Into a building's first inside floor, and back out to the map where it was. */
export function buildingMoves({
  doc,
  inside,
  outside,
  viewRef,
  lastFit,
  size,
  setView,
  setFloorId,
  setTapped,
  setFocus,
}: {
  doc: MapDocument;
  /** The building the floor on screen is inside, if any. */
  inside: { building: MapObject; floor: { id: string } } | null;
  /** The outside view to go back to. */
  outside: MutableRefObject<View | null>;
  viewRef: MutableRefObject<View>;
  lastFit: MutableRefObject<string>;
  size: { width: number; height: number };
  setView: (v: View) => void;
  setFloorId: (id: string) => void;
  setTapped: (o: MapObject | null) => void;
  setFocus: (f: { id: string; floorId: string } | null) => void;
}) {
  const goInside = (buildingId: string) => {
    const first = interiorFloors(doc, buildingId)[0];
    if (!first) return;
    outside.current = viewRef.current;
    setTapped(null);
    setFocus(null);
    setFloorId(first.id);
  };
  const goOutside = () => {
    if (!inside) return;
    const b = inside.building;
    setFloorId(inside.floor.id);
    setTapped(b);
    setFocus({ id: b.id, floorId: inside.floor.id });
    if (outside.current) {
      lastFit.current = `${inside.floor.id}:${size.width}x${size.height}`;
      setView(outside.current);
      outside.current = null;
    }
  };
  return { goInside, goOutside };
}
