import { Fragment, memo, useMemo } from 'react';
import type Konva from 'konva';
import { Group, Image as KImage, Line, Rect, Shape, Text } from 'react-konva';
import { spaceMarks, spaceOutline, spaceSkew } from '../assets/catalog/spaces';
import { ASSET_BY_KEY, isShapeable, mergeKey, isUpsideDown, renderAssetSvg, svgDataUrl } from '../assets/library';
import { isShaped, localOutline, maxCorner, traceRings, type Ring } from '../model/shape';
import { svgDoc, withAlpha } from '../assets/style';
import type { AssetObject, BackgroundImage, MapObject, SpaceObject, SpaceVariant, TextObject } from '../model/types';
import { useImage } from './useImage';
import { fitLabel, LABEL_LINE_HEIGHT, type FittedLabel } from './fitLabel';
import { MAP_PALETTE, labelHalo, type MapPalette } from '../theme';
import { usePalette } from './palette';
import { SPACE_FILL } from '../model/rows';
import { labelSpot } from './labelSpot';
import { type MergedMode, mergePlan, mergeSourceFor } from './mergePlan';
import { MergedShape } from './MergedShape';
export { mergePlan } from './mergePlan';

export const LABEL_FONT = MAP_PALETTE.font;

interface ObjProps {
  obj: MapObject;
  duplicate?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
}

/**
 * Text that stays upright on screen whatever the object's rotation. With
 * `fitW`/`fitH` (the room the object leaves for it) it shrinks or breaks onto
 * two lines so it never spills into neighbouring objects.
 */
function UprightLabel({
  text,
  x,
  y,
  rotation,
  size,
  color,
  maxWidth,
  fitW,
  fitH,
  growDown,
  fitted: given,
  halo,
}: {
  text: string;
  x: number;
  y: number;
  rotation: number;
  size: number;
  color?: string;
  maxWidth: number;
  fitW?: number;
  fitH?: number;
  /** `y` is the middle of the first line and extra lines go below it (a name under a badge). */
  growDown?: boolean;
  /** Lines and size already worked out (the name under a badge), instead of fitting here. */
  fitted?: FittedLabel;
  /** An outline behind the letters in the colour they sit on (names of rooms and areas sit on busy drawings). */
  halo?: string;
}) {
  const P = usePalette();
  const fitted = given ?? (fitW ? fitLabel(text, size, fitW, fitH ?? size * 3) : { lines: [text], size });
  const fs = fitted.size;
  const body = fitted.lines.join('\n');
  const h = fs * LABEL_LINE_HEIGHT * fitted.lines.length;
  if (growDown) y += (h - fs * LABEL_LINE_HEIGHT) / 2;
  const w = fitW
    ? Math.max(fitW, ...fitted.lines.map((l) => fs * l.length * 0.7))
    : Math.max(maxWidth, fs * text.length * 0.7);
  return (
    <Text
      text={body}
      x={x}
      y={y}
      width={w}
      height={h}
      offsetX={w / 2}
      offsetY={h / 2}
      lineHeight={LABEL_LINE_HEIGHT}
      wrap="none"
      rotation={-rotation}
      align="center"
      verticalAlign="middle"
      fontSize={fs}
      fontStyle="bold"
      fontFamily={LABEL_FONT}
      fill={color ?? P.label}
      {...(halo
        ? { stroke: halo, strokeWidth: Math.max(2, fs * 0.3), fillAfterStrokeEnabled: true, lineJoin: 'round' as const }
        : {})}
      listening={false}
      perfectDrawEnabled={false}
    />
  );
}

/** Number size limits, as a multiple of the automatic size. */
export const LABEL_SCALE_MIN = 0.4;
export const LABEL_SCALE_MAX = 3;
export const labelScaleOf = (s: Pick<SpaceObject, 'labelScale'>) => {
  const v = s.labelScale;
  return typeof v === 'number' && Number.isFinite(v) && v > 0
    ? Math.max(LABEL_SCALE_MIN, Math.min(LABEL_SCALE_MAX, v))
    : 1;
};

/** Width of the stall itself: an angled space's box also holds its lean. */
export const stallWidth = (s: Pick<SpaceObject, 'width' | 'variant' | 'skew'>) =>
  s.variant === 'angled' ? Math.max(1, s.width - Math.abs(spaceSkew(s))) : s.width;

export function spaceFontSize(s: Pick<SpaceObject, 'width' | 'height' | 'variant' | 'skew'>) {
  return Math.max(9, Math.min(24, Math.min(stallWidth(s), s.height) * 0.34));
}

export const spaceVariant = (s: Pick<SpaceObject, 'variant' | 'accessible'>): SpaceVariant =>
  s.variant ?? (s.accessible ? 'accessible' : 'standard');

/** Space paint: the object's own settings over the theme defaults. */
export function spacePaint(obj: SpaceObject, P: MapPalette = MAP_PALETTE) {
  return {
    fill: obj.fill === SPACE_FILL || !obj.fill ? P.spaceFill : obj.fill,
    fo: obj.fillOpacity ?? 1,
    stroke: obj.stroke || P.spaceStroke,
    sw: obj.strokeWidth ?? 1.5,
  };
}

function useSvgImage(markup: string | null) {
  const src = useMemo(() => (markup ? svgDataUrl(markup) : undefined), [markup]);
  return useImage(src);
}

const SpaceShape = memo(function SpaceShape({ obj, duplicate, highlighted }: ObjProps & { obj: SpaceObject }) {
  const scale = labelScaleOf(obj);
  const size = spaceFontSize(obj) * scale;
  const variant = spaceVariant(obj);
  const P = usePalette();
  const p = spacePaint(obj, P);
  const angled = variant === 'angled';
  const skew = angled ? spaceSkew(obj) : 0;
  const marks = useMemo(() => {
    const body = spaceMarks(variant, obj.width, obj.height, obj.labelPlacement, p.stroke);
    return body ? svgDoc(obj.width, obj.height, body) : null;
  }, [variant, obj.width, obj.height, obj.labelPlacement, p.stroke]);
  const marksImg = useSvgImage(marks);
  const ly = obj.labelPlacement === 'top' ? size : obj.labelPlacement === 'bottom' ? obj.height - size : obj.height / 2;
  // Room for the number: the stall width (minus an accessible aisle) by about half its depth.
  const aisle = variant === 'accessible' && obj.width / obj.height >= 0.75 ? obj.width * 0.38 : 0;
  // A bigger number may spill past the lines; a smaller one just shrinks.
  const grow = Math.max(1, scale);
  const labelRoomW = (stallWidth(obj) - aisle) * grow;
  const labelRoomH =
    (obj.labelPlacement === 'center' && (variant === 'standard' || angled) ? obj.height : obj.height * 0.5) * grow;
  const rot = ((obj.rotation % 180) + 180) % 180;
  const sideways = rot > 45 && rot < 135;
  // An angled stall's middle shifts sideways with the height of the number.
  const lx = aisle ? (obj.width * 0.62) / 2 : obj.width / 2 + skew * (0.5 - ly / obj.height);
  const fill = highlighted ? P.highlightFill : withAlpha(p.fill, p.fo);
  const stroke = duplicate ? '#dc2626' : p.stroke;
  const sw = duplicate ? 3 : p.sw;
  const bodyProps = {
    fill,
    stroke: sw > 0 ? stroke : undefined,
    strokeWidth: sw,
    strokeEnabled: sw > 0,
    dash: duplicate ? [6, 3] : undefined,
    // Clicks go by the stall itself, not its line: the line is centred on the edge,
    // so the next space's line (drawn later, so on top) took clicks just inside this one.
    hitStrokeWidth: 0,
    perfectDrawEnabled: false,
  };
  const outline = angled ? spaceOutline(variant, obj.width, obj.height, skew) : null;
  return (
    <Group
      id={obj.id}
      name="obj"
      x={obj.x}
      y={obj.y}
      rotation={obj.rotation}
      offsetX={obj.width / 2}
      offsetY={obj.height / 2}
    >
      {outline ? (
        <>
          {/* Invisible copy keeps the whole stall clickable (even with a clear fill), and
              only the stall: angled neighbours' boxes overlap. */}
          <Line points={outline} closed fill="rgba(0,0,0,0.001)" perfectDrawEnabled={false} />
          <Line points={outline} closed {...bodyProps} listening={false} />
        </>
      ) : (obj.corner ?? 0) > 0 && obj.bevel ? (
        <>
          <Rect width={obj.width} height={obj.height} fill="rgba(0,0,0,0.001)" />
          <Line points={localOutline(obj)[0] ?? []} closed {...bodyProps} />
        </>
      ) : (
        <Rect
          width={obj.width}
          height={obj.height}
          cornerRadius={Math.min(obj.corner ?? 0, maxCorner(obj))}
          {...bodyProps}
        />
      )}
      {marksImg && (
        <KImage image={marksImg} width={obj.width} height={obj.height} listening={false} perfectDrawEnabled={false} />
      )}
      <UprightLabel
        text={obj.label}
        x={lx}
        y={ly}
        rotation={obj.rotation}
        size={size}
        maxWidth={stallWidth(obj)}
        fitW={sideways ? labelRoomH : labelRoomW}
        fitH={sideways ? labelRoomW : labelRoomH}
        color={highlighted ? P.highlightLabel : P.label}
      />
    </Group>
  );
});

/** The room an inside label has, as seen upright on screen (a turned room swaps width and height). */
function insideRoom(
  obj: AssetObject,
  y: number,
  underBadge: boolean,
): { fitW: number; fitH: number; growDown: boolean } {
  const rot = ((obj.rotation % 180) + 180) % 180;
  const sideways = rot > 45 && rot < 135;
  const across = (sideways ? obj.height : obj.width) * 0.92;
  // Under a badge the name may only grow downwards, toward the bottom wall.
  const tall = underBadge ? 1.6 * (obj.height - y) : 2 * Math.min(y, obj.height - y);
  return { fitW: across, fitH: Math.max(tall, 8), growDown: underBadge };
}

/** Room for a name the user moved or resized: anywhere inside the object, as seen upright. */
function movedRoom(obj: AssetObject): { fitW: number; fitH: number } {
  const rot = ((obj.rotation % 180) + 180) % 180;
  const sideways = rot > 45 && rot < 135;
  return { fitW: (sideways ? obj.height : obj.width) * 0.95, fitH: (sideways ? obj.width : obj.height) * 0.95 };
}

/**
 * How a piece inside a merged shape draws itself: 'ghost' = nothing (the merged
 * shape paints it), 'fill' = its own drawing without a border, clipped to its
 * outline (the merged shape paints the one outline), 'marks' = only its
 * paint marks, clipped to `markClip` (merged roads: the shared surface and
 * edge lines are painted once by the merged shape). A 'fill' piece trimmed
 * back to a road's edge is clipped to `markClip` too.
 */
export const AssetShape = memo(function AssetShape({
  obj,
  merged: mode,
  markClip,
  markShift,
  highlighted,
}: ObjProps & { obj: AssetObject; merged?: MergedMode; markClip?: Ring[]; markShift?: number }) {
  const P = usePalette();
  const def = ASSET_BY_KEY[obj.assetKey];
  const src = mergeSourceFor(def, obj);
  const merged = mode === 'ghost';
  const shaped = (!obj.imageSrc && !!def && isShapeable(def) && isShaped(src)) || mode === 'fill';
  const rings = useMemo(
    () => (shaped || merged ? localOutline(src) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shaped, merged, obj.width, obj.height, src.outline, obj.corner, obj.bevel, src.band, obj.cuts, obj.curve],
  );
  const upsideDown = isUpsideDown(obj.rotation);
  const markup = useMemo(
    // Shaped pieces draw their own border along the outline, so the box border is left off.
    () =>
      def && !obj.imageSrc && !merged
        ? renderAssetSvg(def, shaped || mode ? { ...obj, strokeWidth: 0, marksOnly: mode === 'marks' } : obj)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      def,
      merged,
      shaped,
      mode,
      obj.band,
      obj.curve,
      obj.imageSrc,
      obj.width,
      obj.height,
      obj.fill,
      obj.fillOpacity,
      obj.stroke,
      obj.strokeWidth,
      obj.label,
      obj.symbol,
      obj.symbolHidden,
      obj.labelHidden,
      obj.labelLayout,
      obj.label,
      upsideDown,
    ],
  );
  const drawn = useSvgImage(markup);
  const photo = useImage(obj.imageSrc);
  const label = obj.labelHidden ? undefined : obj.label?.trim();
  const spot = label ? labelSpot(def, obj) : null;
  const clipRings = (mode === 'marks' || mode === 'fill') && markClip ? markClip : rings;
  const clip = clipRings ? (ctx: Konva.Context) => traceRings(ctx, clipRings) : undefined;
  const sw = obj.strokeWidth ?? def?.strokeWidth ?? 0;
  return (
    <Group
      id={obj.id}
      name="obj"
      x={obj.x}
      y={obj.y}
      rotation={obj.rotation}
      offsetX={obj.width / 2}
      offsetY={obj.height / 2}
    >
      <Group clipFunc={clip}>
        <Rect width={obj.width} height={obj.height} fill="rgba(0,0,0,0.001)" />
        {merged ? null : obj.imageSrc ? (
          <>
            {photo && (
              <KImage
                image={photo}
                width={obj.width}
                height={obj.height}
                opacity={obj.fillOpacity ?? 1}
                perfectDrawEnabled={false}
              />
            )}
            {(obj.strokeWidth ?? 0) > 0 && (
              <Rect
                width={obj.width}
                height={obj.height}
                stroke={obj.stroke ?? '#27313d'}
                strokeWidth={obj.strokeWidth}
                listening={false}
              />
            )}
          </>
        ) : drawn ? (
          <KImage
            image={drawn}
            y={mode === 'marks' ? (markShift ?? 0) : 0}
            width={obj.width}
            height={obj.height}
            perfectDrawEnabled={false}
          />
        ) : !def ? (
          <Rect width={obj.width} height={obj.height} fill="#f3f4f6" stroke="#9ca3af" dash={[4, 3]} />
        ) : null}
      </Group>
      {rings && shaped && !mode && sw > 0 && (
        <Shape
          sceneFunc={(ctx, shape) => {
            traceRings(ctx, rings);
            ctx.strokeShape(shape);
          }}
          stroke={obj.stroke ?? def?.stroke ?? '#27313d'}
          strokeWidth={sw}
          lineJoin="round"
          dash={def?.dashed ? [sw * 4, sw * 2.5] : undefined}
          listening={false}
          perfectDrawEnabled={false}
        />
      )}
      {rings && highlighted && (
        <Shape
          sceneFunc={(ctx, shape) => {
            traceRings(ctx, rings);
            ctx.strokeShape(shape);
          }}
          stroke={P.ring}
          strokeWidth={4}
          listening={false}
        />
      )}
      {label && spot && (
        <UprightLabel
          text={label}
          x={spot.x}
          y={spot.y}
          rotation={obj.rotation}
          size={spot.size}
          maxWidth={obj.width}
          // A name drawn inside the object shrinks or wraps to stay inside it
          // ("Customer waiting room" used to spill past the walls of its room).
          {...(spot.moved ? movedRoom(obj) : spot.y < obj.height ? insideRoom(obj, spot.y, spot.badge) : {})}
          fitted={spot.fitted}
          color={spot.y < obj.height && def?.labelColor ? def.labelColor : P.label}
          halo={
            spot.y < obj.height
              ? labelHalo(obj.fill ?? def?.fill, obj.fillOpacity ?? def?.fillOpacity ?? 1, P.ground)
              : undefined
          }
        />
      )}
    </Group>
  );
});

/**
 * Everything on one layer, in drawing order. Pieces that merge are drawn as
 * one shape where their bottom-most piece sits; each piece still gets its own
 * invisible outline for clicking, selecting and labels.
 */
export function LayerObjects({
  objects: all,
  curbs,
  objProps,
  honorLocks,
}: {
  objects: MapObject[];
  /** The floor's parking spaces (on any layer): road paint gives way to rows beside it. */
  curbs?: MapObject[];
  objProps?: (o: MapObject) => Omit<ObjProps, 'obj'>;
  /** Editor: locked objects ignore the pointer, so clicks and drags pass through them. */
  honorLocks?: boolean;
}) {
  // Objects hidden from the Layers panel aren't drawn anywhere.
  const objects = useMemo(() => (all.some((o) => o.hidden) ? all.filter((o) => !o.hidden) : all), [all]);
  // Re-merge only when a mergeable piece changes, not on every pan, zoom or unrelated edit.
  const signature = JSON.stringify(
    objects.map((o) =>
      o.kind === 'asset' && ASSET_BY_KEY[o.assetKey] && mergeKey(ASSET_BY_KEY[o.assetKey]!)
        ? [
            o.id,
            o.x,
            o.y,
            o.width,
            o.height,
            o.rotation,
            o.corner,
            o.bevel,
            o.band,
            o.cuts,
            o.blend,
            o.merge,
            o.fill,
            o.fillOpacity,
            o.stroke,
            o.strokeWidth,
          ]
        : 0,
    ),
  );
  const merging = signature.includes('"');
  const curbSig =
    merging && curbs
      ? JSON.stringify(curbs.map((o) => (o.kind === 'space' ? [o.x, o.y, o.width, o.height, o.rotation] : 0)))
      : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { leads, modes, clips, shifts } = useMemo(() => mergePlan(objects, curbs), [signature, curbSig]);
  return (
    <>
      {objects.map((o) => {
        const lead = leads.get(o.id);
        const props = objProps?.(o) ?? {};
        const shape =
          o.kind === 'asset' ? (
            <AssetShape
              obj={o}
              {...props}
              merged={modes.get(o.id)}
              markClip={clips.get(o.id)}
              markShift={shifts.get(o.id)}
            />
          ) : (
            <MapObjectShape obj={o} {...props} />
          );
        return (
          <Fragment key={o.id}>
            {lead && <MergedShape cluster={lead} />}
            {honorLocks && o.locked ? <Group listening={false}>{shape}</Group> : shape}
          </Fragment>
        );
      })}
    </>
  );
}

const TextShape = memo(function TextShape({ obj }: ObjProps & { obj: TextObject }) {
  const P = usePalette();
  const sw = obj.strokeWidth ?? 0;
  const hasBox = !!obj.fill || sw > 0;
  return (
    <Group
      id={obj.id}
      name="obj"
      x={obj.x}
      y={obj.y}
      rotation={obj.rotation}
      offsetX={obj.width / 2}
      offsetY={obj.height / 2}
    >
      <Rect
        width={obj.width}
        height={obj.height}
        cornerRadius={hasBox ? 3 : 0}
        fill={obj.fill ? withAlpha(obj.fill, obj.fillOpacity ?? 1) : 'rgba(0,0,0,0.001)'}
        stroke={sw > 0 ? (obj.stroke ?? '#27313d') : undefined}
        strokeWidth={sw}
        strokeEnabled={sw > 0}
      />
      <Text
        text={obj.text}
        x={hasBox ? 4 : 0}
        width={obj.width - (hasBox ? 8 : 0)}
        height={obj.height}
        align="center"
        verticalAlign="middle"
        fontSize={obj.fontSize}
        fontStyle="bold"
        fontFamily={LABEL_FONT}
        lineHeight={1.15}
        fill={obj.color === '#111827' ? P.label : obj.color}
        listening={false}
      />
    </Group>
  );
});

export function MapObjectShape(props: ObjProps) {
  const { obj } = props;
  if (obj.kind === 'space') return <SpaceShape {...props} obj={obj} />;
  if (obj.kind === 'asset') return <AssetShape {...props} obj={obj} />;
  return <TextShape {...props} obj={obj} />;
}

export function BackgroundShape({
  bg,
  listening,
  draggable,
  onMoved,
}: {
  bg: BackgroundImage;
  listening: boolean;
  draggable?: boolean;
  onMoved?: (x: number, y: number) => void;
}) {
  const img = useImage(bg.src);
  if (!img) return null;
  return (
    <KImage
      id="__background"
      name="background"
      image={img}
      x={bg.x}
      y={bg.y}
      width={bg.width}
      height={bg.height}
      opacity={bg.opacity}
      listening={listening}
      draggable={draggable}
      onDragEnd={(e) => onMoved?.(e.target.x(), e.target.y())}
    />
  );
}
