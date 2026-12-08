import { useTr } from '../i18n/appText';
import { useEffect, useRef, useState } from 'react';
import { Group, Layer, Stage } from 'react-konva';
import type { MapDocument } from '../model/types';
import { BackgroundShape, LayerObjects } from '../render/MapObjects';
import { fitViewport, floorBounds } from '../render/viewport';
import { floorVars } from '../theme';

/**
 * Live preview of the level the manager is about to get, drawn with the same
 * renderer as the editor and the phone viewer, so it looks exactly like the
 * finished map. Levels can be flipped through with the floor buttons. A draft
 * read from a sketch photo shows the photo under it, as the editor will.
 */
export function LotPreview({ doc }: { doc: MapDocument }) {
  const t = useTr();
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [index, setIndex] = useState(0);
  const floor = doc.floors[Math.min(index, doc.floors.length - 1)];
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Fit the map, not the photo under it: a photo of a whole page would leave the draft tiny.
  const view = fitViewport(floorBounds(floor, false), size, 14);
  return (
    <div className="lot-preview">
      <div className="lot-sketch" ref={boxRef} data-testid="quick-preview">
        {size.width > 0 && (
          <Stage
            width={size.width}
            height={size.height}
            x={view.x}
            y={view.y}
            scaleX={view.scale}
            scaleY={view.scale}
            listening={false}
          >
            <Layer>
              {floor.layers.map((l) => (
                <Group key={l.id}>
                  {floor.background?.layerId === l.id && <BackgroundShape bg={floor.background} listening={false} />}
                  <LayerObjects objects={floor.objects.filter((o) => o.layerId === l.id)} curbs={floor.objects} />
                </Group>
              ))}
            </Layer>
          </Stage>
        )}
      </div>
      {doc.floors.length > 1 && (
        <div className="lot-floors" role="group" aria-label={t('Preview a floor')}>
          {doc.floors.map((f, i) => (
            <button
              key={f.id}
              type="button"
              className={f.id === floor.id ? 'active' : ''}
              aria-pressed={f.id === floor.id}
              style={floorVars(i)}
              onClick={() => setIndex(i)}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
