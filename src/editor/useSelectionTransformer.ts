import { useEffect, type RefObject } from 'react';
import type Konva from 'konva';
import type { MapDocument } from '../model/types';

/** Keeps the resize/rotate handles on the selected objects (or the background picture), and cheap on big selections. */
export function useSelectionTransformer(
  trRef: RefObject<Konva.Transformer>,
  stageRef: RefObject<Konva.Stage>,
  {
    selection,
    hasDoc,
    doc,
    floorId,
    bgSelected,
  }: { selection: string[]; hasDoc: boolean; doc: MapDocument | null; floorId: string; bgSelected: boolean },
) {
  // Konva re-measures the whole selection every time any one selected object
  // changes, so moving 2,000 selected spaces did 2,000 x 2,000 measurements
  // (over a minute on a big lot). Outside a resize or rotate, gather those
  // into one re-measure after the change has been applied.
  useEffect(() => {
    const tr = trRef.current as (Konva.Transformer & { _transforming?: boolean }) | null;
    if (!tr) return;
    const update = tr.update.bind(tr);
    let queued = false;
    tr.update = () => {
      if (tr._transforming) return update();
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (!tr.getStage()) return;
        update();
        tr.getLayer()?.batchDraw();
      });
    };
    return () => {
      tr.update = update;
    };
  }, [hasDoc]);

  // Attach the transformer to the selected nodes.
  useEffect(() => {
    const stage = stageRef.current;
    const tr = trRef.current;
    if (!stage || !tr) return;
    // One pass over the drawn objects: looking each selected id up separately
    // took seconds on big lots (select all on 2,000 spaces).
    const byId = new Map<string, Konva.Node>();
    if (!bgSelected && selection.length) for (const n of stage.find('.obj')) if (!byId.has(n.id())) byId.set(n.id(), n);
    const nodes = bgSelected
      ? [stage.findOne('#__background')].filter(Boolean)
      : (selection.map((id) => byId.get(id)).filter(Boolean) as Konva.Node[]);
    tr.nodes(nodes as Konva.Node[]);
    tr.getLayer()?.batchDraw();
  }, [selection, doc, floorId, bgSelected]);
}
