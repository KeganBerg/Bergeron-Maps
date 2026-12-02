import { expect, test, type Page } from '@playwright/test';
import { newMap } from './helpers';

/** Places a road turned 5 degrees and a grass divider a few pixels below it, turned 3 degrees. */
async function layOut(page: Page) {
  const box = (await page.getByTestId('canvas').boundingBox())!;
  return page.evaluate(
    async ([w, h]) => {
      const { useEditor, currentFloor } = await import('/src/editor/store.ts');
      const s = () => useEditor.getState();
      const v0 = s().viewport;
      const c = { x: (w / 2 - v0.x) / v0.scale, y: (h / 2 - v0.y) / v0.scale };
      s().addAsset('straight-road', c);
      const road = s().selection[0];
      s().updateObjects([road], { width: 600, height: 120, rotation: 5 });
      const a = (5 * Math.PI) / 180;
      // 60 (half the road) + 15 (half the divider) + 8 px gap, below the road's lower edge.
      s().addAsset('grass-divider', { x: c.x - Math.sin(a) * 83, y: c.y + Math.cos(a) * 83 });
      const median = s().selection[0];
      s().updateObjects([median], { width: 300, height: 30, rotation: 3 });
      const o = currentFloor(s())!.objects.find((x) => x.id === median)!;
      const v = s().viewport;
      return { road, median, screen: { x: o.x * v.scale + v.x, y: o.y * v.scale + v.y }, scale: v.scale };
    },
    [box.width, box.height],
  );
}

/** The divider's rotation and how far its top edge's middle sits below the road's lower edge. */
function gapBelowRoad(page: Page, road: string, median: string) {
  return page.evaluate(
    async ([roadId, medianId]) => {
      const { useEditor, currentFloor } = await import('/src/editor/store.ts');
      const objs = currentFloor(useEditor.getState())!.objects;
      const r = objs.find((x) => x.id === roadId)!;
      const m = objs.find((x) => x.id === medianId)!;
      const a = (r.rotation * Math.PI) / 180;
      const n = [-Math.sin(a), Math.cos(a)];
      const b = (m.rotation * Math.PI) / 180;
      const top = [m.x + Math.sin(b) * (m.height / 2), m.y - Math.cos(b) * (m.height / 2)];
      return { rotation: m.rotation, gap: (top[0] - r.x) * n[0] + (top[1] - r.y) * n[1] - r.height / 2 };
    },
    [road, median],
  );
}

test('a dragged median turns and snaps flush against a slanted road', async ({ page }) => {
  await newMap(page, 'Edge Snap Test');
  await page.getByTestId('snap-mode').selectOption('smart');
  const { road, median, screen } = await layOut(page);
  const c = (await page.getByTestId('canvas').boundingBox())!;
  // Drag the divider a little up toward the road, ending still a couple of pixels off.
  await page.mouse.move(c.x + screen.x, c.y + screen.y);
  await page.mouse.down();
  await page.mouse.move(c.x + screen.x + 10, c.y + screen.y - 2, { steps: 5 });
  await page.mouse.move(c.x + screen.x + 20, c.y + screen.y - 4, { steps: 5 });
  await page.mouse.up();
  const after = await gapBelowRoad(page, road, median);
  expect(after.rotation).toBeCloseTo(5, 3);
  expect(Math.abs(after.gap)).toBeLessThan(0.01);

  // One undo step puts it back where and how it was.
  await page.keyboard.press('Control+z');
  expect((await gapBelowRoad(page, road, median)).rotation).toBeCloseTo(3, 3);
});

test('free snapping leaves a dragged median exactly where it is dropped', async ({ page }) => {
  await newMap(page, 'Edge Snap Free Test');
  await page.getByTestId('snap-mode').selectOption('free');
  const { road, median, screen } = await layOut(page);
  const c = (await page.getByTestId('canvas').boundingBox())!;
  await page.mouse.move(c.x + screen.x, c.y + screen.y);
  await page.mouse.down();
  await page.mouse.move(c.x + screen.x + 20, c.y + screen.y - 4, { steps: 8 });
  await page.mouse.up();
  expect((await gapBelowRoad(page, road, median)).rotation).toBeCloseTo(3, 3);
});
