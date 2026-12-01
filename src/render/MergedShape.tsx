import { Shape } from 'react-konva';
import { hedgeClumps, hedgeDetail, type Clump } from '../assets/catalog/outdoor-signs';
import { ASSET_BY_KEY } from '../assets/library';
import { traceRings } from '../model/shape';
import { STOP_LINE } from '../model/roads';
import { P, withAlpha } from '../assets/style';
import type { AssetObject } from '../model/types';
import { MERGE_DECOR, TILE_K, textureTile } from './mergeTextures';
import { type MergeCluster, ROAD_EDGE } from './mergePlan';

export const MergedShape = function MergedShape({ cluster }: { cluster: MergeCluster }) {
  const { key, rings } = cluster;
  const lead = cluster.members[0];
  const def = ASSET_BY_KEY[lead.assetKey];
  const fill = withAlpha(lead.fill ?? def?.fill ?? P.grass, lead.fillOpacity ?? def?.fillOpacity ?? 1);
  const edge = lead.strokeWidth ?? def?.strokeWidth ?? 0;
  const edgeColor = lead.stroke ?? def?.stroke ?? P.concreteEdge;
  return (
    <Shape
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(kctx) => {
        const ctx = kctx._context;
        traceRings(ctx, rings);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (cluster.lines) {
          // A road: one surface, then one pair of edge lines that turn every corner.
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.beginPath();
          for (const l of cluster.lines) {
            ctx.moveTo(l[0], l[1]);
            for (let i = 2; i < l.length; i += 2) ctx.lineTo(l[i], l[i + 1]);
          }
          ctx.lineCap = 'butt';
          ctx.lineJoin = 'round';
          ctx.lineWidth = ROAD_EDGE.width;
          ctx.strokeStyle = P.paint;
          ctx.stroke();
          if (cluster.stops?.length) {
            ctx.beginPath();
            for (const l of cluster.stops) {
              ctx.moveTo(l[0], l[1]);
              ctx.lineTo(l[2], l[3]);
            }
            ctx.lineWidth = STOP_LINE.width;
            ctx.stroke();
          }
          if (cluster.centers?.length) {
            ctx.beginPath();
            for (const l of cluster.centers) {
              ctx.moveTo(l[0], l[1]);
              for (let i = 2; i < l.length; i += 2) ctx.lineTo(l[i], l[i + 1]);
            }
            ctx.lineWidth = 1.6;
            ctx.lineJoin = 'round';
            ctx.strokeStyle = P.paintYellow;
            ctx.stroke();
          }
          return;
        }
        if (key === 'hedge') {
          // The same shrub clumps as a single hedge, for every piece: shadows, then
          // one outline around all of them (stroked at double width, its inner half
          // covered by the fill), then the leaf shading, so a merged hedge still reads
          // as a row of bushes instead of a flat strip.
          const each = (paint: (m: AssetObject, k: Clump) => void) => {
            for (const m of cluster.members) {
              ctx.save();
              ctx.translate(m.x, m.y);
              ctx.rotate((m.rotation * Math.PI) / 180);
              ctx.translate(-m.width / 2, -m.height / 2);
              for (const k of hedgeClumps(m.width, m.height)) paint(m, k);
              ctx.restore();
            }
          };
          const blob = (dx: number, dy: number) => (_: AssetObject, k: Clump) =>
            ctx.ellipse(k.cx + dx, k.cy + dy, k.rx, k.ry, 0, 0, Math.PI * 2);
          const pass = (dx: number, dy: number) => {
            ctx.beginPath();
            each((m, k) => {
              ctx.moveTo(k.cx + dx + k.rx, k.cy + dy);
              blob(dx, dy)(m, k);
            });
          };
          ctx.setLineDash([]);
          pass(1.5, 2);
          ctx.fillStyle = P.shadow;
          ctx.fill();
          pass(0, 0);
          if (edge > 0) {
            ctx.lineWidth = edge * 2;
            ctx.strokeStyle = edgeColor;
            ctx.stroke();
          }
          ctx.fillStyle = fill;
          ctx.fill();
          each((_, k) => {
            for (const e of hedgeDetail(k)) {
              ctx.beginPath();
              ctx.ellipse(e.cx, e.cy, e.rx, e.ry, 0, 0, Math.PI * 2);
              ctx.globalAlpha = e.alpha;
              ctx.fillStyle = e.color;
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          });
          return;
        }
        // The border is stroked first at double width and the fill then covers its
        // inner half, so the one border runs only around the outside of the merged shape.
        if (edge > 0) {
          ctx.lineWidth = edge * 2;
          ctx.strokeStyle = edgeColor;
          if (def?.dashed) ctx.setLineDash([edge * 4, edge * 2.5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = fill;
        ctx.fill();
        const tile = textureTile(key);
        const pattern = tile && ctx.createPattern(tile, 'repeat');
        if (pattern) {
          pattern.setTransform?.(new DOMMatrix().scale(1 / TILE_K));
          ctx.fillStyle = pattern;
          ctx.fill();
        }
        const decor = MERGE_DECOR[key];
        if (decor) {
          ctx.save();
          ctx.clip();
          for (const m of cluster.members) {
            ctx.save();
            ctx.translate(m.x, m.y);
            ctx.rotate((m.rotation * Math.PI) / 180);
            ctx.translate(-m.width / 2, -m.height / 2);
            decor(ctx, m.width, m.height);
            ctx.restore();
          }
          ctx.restore();
        }
      }}
    />
  );
};
