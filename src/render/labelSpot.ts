import { badgeLayout, insideNameSize } from '../assets/draw';
import type { Doorway } from '../assets/defs';
import type { FittedLabel } from './fitLabel';
import { symbolSupport, type AssetDef } from '../assets/library';
import { cleanLabelLayout } from '../model/labelLayout';
import type { AssetObject } from '../model/types';

/** Where an asset's name label goes, in the object's own coordinates. */
export function labelSpot(
  def: AssetDef | undefined,
  obj: AssetObject,
): { x: number; y: number; size: number; badge: boolean; moved: boolean; fitted?: FittedLabel } | null {
  const { width: w, height: h } = obj;
  let pos = def?.labelPos ?? 'below';
  // The name sits under the badge only while there is a badge.
  if (def && (pos === 'badge' || pos === 'center') && symbolSupport(def).custom) {
    const shows = !obj.symbolHidden && (!!obj.symbol || (pos === 'badge' && symbolSupport(def).builtIn));
    pos = shows ? 'badge' : 'center';
  }
  if (pos === 'inside') return null;
  if (pos === 'below')
    return { x: w / 2, y: h + 10, size: Math.max(10, Math.min(14, Math.max(w, h) * 0.22)), badge: false, moved: false };
  const lay = cleanLabelLayout(obj.labelLayout);
  const size = insideNameSize(w, h, lay?.textScale ?? 1);
  if (lay?.text) return { x: lay.text.x * w, y: lay.text.y * h, size, badge: false, moved: true };
  if (pos !== 'badge') return { x: w / 2, y: def?.labelCenterY?.(w, h) ?? h / 2, size, badge: false, moved: !!lay };
  // Same layout as the drawing's badge (assets/draw.ts), so the two stay one group.
  const text = obj.label?.trim() ?? '';
  const b = badgeLayout(w, h, { door: doorOf(def, obj), name: { text, scale: lay?.textScale ?? 1 } });
  // A room turned on its side shows its name across its height, so the name is fitted when drawn.
  const rot = (((obj.rotation ?? 0) % 180) + 180) % 180;
  const sideways = rot > 45 && rot < 135;
  return { x: w / 2, y: b.labelY, size, badge: true, moved: !!lay, fitted: sideways ? undefined : b.name };
}

/** The door gap in an object's bottom wall, if it has one, so names stay out of its swing. */
export function doorOf(def: AssetDef | undefined, obj: AssetObject): Doorway | null {
  return def?.doorway?.(obj.width, obj.height, obj.strokeWidth ?? def.strokeWidth ?? 0) ?? null;
}
