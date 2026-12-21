import type Konva from 'konva';
import { createRoot } from 'react-dom/client';
import { Layer, Stage } from 'react-konva';
import type { Floor } from '../model/types';
import type { MapPalette } from '../theme';
import { BackgroundShape, LayerObjects } from './MapObjects';
import { PaletteContext } from './palette';
import { imagesLoading } from './useImage';

type Box = { x: number; y: number; width: number; height: number };

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/**
 * Draws a floor in other colours than the screen's (a light page from the night theme, or a
 * dark one from a light theme) as a canvas: `box` in map units, `ratio` pixels per map unit.
 * The screen's map can't be copied for that, as its colours are set as it draws, so this
 * draws a hidden copy of the floor in `palette`, waits for its pictures and copies that.
 */
export async function floorInColors(floor: Floor, palette: MapPalette, box: Box, ratio: number) {
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-10px;top:-10px;width:1px;height:1px;overflow:hidden;';
  document.body.appendChild(holder);
  const root = createRoot(holder);
  let layer: Konva.Layer | null = null;
  try {
    root.render(
      <Stage width={1} height={1} listening={false}>
        <Layer ref={(l) => (layer = l)} listening={false}>
          <PaletteContext.Provider value={palette}>
            {floor.layers
              .filter((l) => l.visible)
              .map((l) => (
                <LayerGroup key={l.id} floor={floor} layerId={l.id} />
              ))}
          </PaletteContext.Provider>
        </Layer>
      </Stage>,
    );
    // Stall markings and pictures load as images; wait (a few seconds at most) until they are in.
    for (let i = 0; i < 180 && (i < 3 || !layer || imagesLoading()); i++) await frame();
    await frame();
    await frame();
    const drawn = (layer as Konva.Layer | null)?.toCanvas({ ...box, pixelRatio: ratio });
    if (!drawn) return null;
    return drawn;
  } finally {
    root.unmount();
    holder.remove();
  }
}

function LayerGroup({ floor, layerId }: { floor: Floor; layerId: string }) {
  return (
    <>
      {floor.background?.layerId === layerId && <BackgroundShape bg={floor.background} listening={false} />}
      <LayerObjects objects={floor.objects.filter((o) => o.layerId === layerId)} curbs={floor.objects} />
    </>
  );
}
