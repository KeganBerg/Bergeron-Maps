import { expect, test, type Page } from '@playwright/test';
import { editorSelection, settle } from './pointer-helpers';

/**
 * What a click lands on, measured against the drawn stalls. Rows of every kind
 * (straight, angled both ways, steep, turned) with thick lines, in the editor and
 * the viewer, at three zooms: every probe point inside a stall must hit that stall.
 * A stall's line is centred on its edge, so the next stall's line (drawn on top)
 * used to take clicks just inside this one.
 */

const ROWS: [string, number, number, number, Record<string, unknown>][] = [
  ['A', 100, 100, 0, {}],
  ['B', 100, 300, 0, { angle: 45 }],
  ['C', 100, 500, 0, { angle: 60, lean: 'left' }],
  ['H', 100, 700, 0, { angle: 30 }],
  ['K', 100, 900, 180, {}],
  ['D', 1500, 100, 90, {}],
  ['E', 1700, 100, 30, {}],
  ['F', 1700, 700, 30, { angle: 45 }],
];

/** Saves (and publishes) a map with the rows above; returns its id. */
async function seedRows(page: Page, strokeWidth: number) {
  await page.goto('/');
  return page.evaluate(
    async ({ rows, strokeWidth }) => {
      const { createQuickLot } = await import('/src/model/quickLot.ts');
      const { buildRowSpaces, DEFAULT_ROW } = await import('/src/model/rows.ts');
      const { repository } = await import('/src/storage/indexedDbRepository.ts');
      const doc = createQuickLot('Hit Lot', { floors: 1, rows: 1, spacesPerRow: 1, accessible: 0 });
      const f = doc.floors[0];
      const layerId = f.objects[0].layerId;
      f.objects = rows.flatMap(([prefix, x, y, rotation, extra]) =>
        buildRowSpaces(
          { ...DEFAULT_ROW, id: `row${prefix}`, prefix, count: 12, ...extra },
          { x, y, rotation },
          layerId,
        ).map((s) => ({ ...s, strokeWidth })),
      );
      await repository.createMap(doc);
      await repository.publishMap(doc.id);
      return doc.id;
    },
    { rows: ROWS, strokeWidth },
  );
}

/**
 * For every stall on screen: its middle and points 80% of the way to each side's
 * middle (at least 2 screen pixels inside). Asks Konva what is under each one.
 */
function audit(page: Page) {
  return page.evaluate(() => {
    type Hit = { hasName: (n: string) => boolean; findAncestor: (s: string) => Hit | null; id: () => string };
    type Obj = {
      id: () => string;
      attrs: { x: number; y: number; rotation?: number; offsetX: number; offsetY: number };
      findOne: (s: string) => { text?: () => string; points?: () => number[] } | undefined;
    };
    const st = (
      window as unknown as {
        Konva: {
          stages: {
            find: (s: string) => Obj[];
            getIntersection: (p: { x: number; y: number }) => Hit | null;
            x: () => number;
            y: () => number;
            scaleX: () => number;
            width: () => number;
            height: () => number;
          }[];
        };
      }
    ).Konva.stages[0];
    const s = st.scaleX();
    const misses: string[] = [];
    let checked = 0;
    for (const n of st.find('.obj')) {
      const label = n.findOne('Text')?.text?.() ?? n.id();
      const w = n.attrs.offsetX * 2;
      const h = n.attrs.offsetY * 2;
      const line = n.findOne('Line')?.points?.();
      const pts = line && line.length === 8 ? line : [0, 0, w, 0, w, h, 0, h];
      const cx = (pts[0] + pts[2] + pts[4] + pts[6]) / 4;
      const cy = (pts[1] + pts[3] + pts[5] + pts[7]) / 4;
      const probes: [string, number, number][] = [['middle', cx, cy]];
      for (let i = 0; i < 4; i++) {
        const mx = (pts[i * 2] + pts[((i + 1) % 4) * 2]) / 2;
        const my = (pts[i * 2 + 1] + pts[((i + 1) % 4) * 2 + 1]) / 2;
        const d = Math.hypot(mx - cx, my - cy);
        const k = Math.min(0.8, 1 - 2 / (d * s));
        if (k > 0) probes.push([`side ${i}`, cx + (mx - cx) * k, cy + (my - cy) * k]);
      }
      const r = ((n.attrs.rotation ?? 0) * Math.PI) / 180;
      for (const [name, lx, ly] of probes) {
        const dx = lx - w / 2;
        const dy = ly - h / 2;
        const sx = st.x() + (n.attrs.x + dx * Math.cos(r) - dy * Math.sin(r)) * s;
        const sy = st.y() + (n.attrs.y + dx * Math.sin(r) + dy * Math.cos(r)) * s;
        if (sx < 2 || sy < 2 || sx > st.width() - 2 || sy > st.height() - 2) continue;
        const hit = st.getIntersection({ x: sx, y: sy });
        const g = hit && (hit.hasName('obj') ? hit : hit.findAncestor('.obj'));
        checked++;
        if (g?.id() !== n.id()) {
          const got = g
            ? st
                .find('.obj')
                .find((o) => o.id() === g.id())
                ?.findOne('Text')
                ?.text?.()
            : 'nothing';
          misses.push(`${label} ${name}: ${got}`);
        }
      }
    }
    return { checked, misses };
  });
}

async function wheelZoom(page: Page, deltaY: number, ctrl: boolean) {
  const c = (await page.locator('.konvajs-content').first().boundingBox())!;
  await page.mouse.move(c.x + c.width * 0.3, c.y + c.height * 0.3);
  if (ctrl) await page.keyboard.down('Control');
  await page.mouse.wheel(0, deltaY);
  if (ctrl) await page.keyboard.up('Control');
  // The viewer brings its hit map up to date when the map is still or pressed.
  await page.waitForTimeout(400);
}

test('viewer: every point inside a stall hits that stall, with thick lines, at three zooms', async ({ page }) => {
  const id = await seedRows(page, 8);
  await page.goto(`/#/view/${id}`);
  await expect(page.getByTestId('viewer-facility')).toHaveText('Hit Lot');
  await page.waitForTimeout(800);
  const results = [await audit(page)];
  // And with a real mouse: 3 pixels inside A4's right edge opens A4, not A5.
  const at = await page.evaluate(() => {
    type N = {
      id: () => string;
      attrs: { x: number; y: number; offsetX: number };
      findOne: (s: string) => { text: () => string } | undefined;
    };
    const st = (
      window as unknown as {
        Konva: {
          stages: {
            find: (s: string) => N[];
            container: () => HTMLElement;
            x: () => number;
            y: () => number;
            scaleX: () => number;
          }[];
        };
      }
    ).Konva.stages[0];
    const a4 = st.find('.obj').find((n) => n.findOne('Text')?.text() === 'A4')!;
    const b = st.container().getBoundingClientRect();
    return {
      x: b.left + st.x() + (a4.attrs.x + a4.attrs.offsetX) * st.scaleX() - 3,
      y: b.top + st.y() + a4.attrs.y * st.scaleX(),
    };
  });
  await page.mouse.click(at.x, at.y);
  await expect(page.getByTestId('info-card').locator('strong')).toHaveText('Space A4');
  await page.keyboard.press('Escape');

  await wheelZoom(page, -300, false);
  results.push(await audit(page));
  await wheelZoom(page, -300, false);
  results.push(await audit(page));
  const misses = results.flatMap((r) => r.misses);
  expect(results.reduce((n, r) => n + r.checked, 0)).toBeGreaterThan(600);
  expect(misses, misses.slice(0, 20).join('\n')).toEqual([]);
});

test('editor: every point inside a stall hits that stall, with thick lines, at three zooms', async ({ page }) => {
  const id = await seedRows(page, 8);
  await page.goto(`/#/edit/${id}`);
  await expect(page.getByTestId('canvas').locator('canvas').first()).toBeVisible();
  await settle(page);
  const results = [await audit(page)];
  for (const _ of [1, 2]) {
    await wheelZoom(page, -300, true);
    await settle(page);
    results.push(await audit(page));
  }
  const misses = results.flatMap((r) => r.misses);
  expect(results.reduce((n, r) => n + r.checked, 0)).toBeGreaterThan(300);
  expect(misses, misses.slice(0, 20).join('\n')).toEqual([]);
});

test('editor: with B5 picked in an angled row, a press on B4 that moves a little picks B4 instead of dragging B5', async ({
  page,
}) => {
  const id = await seedRows(page, 1.5);
  await page.goto(`/#/edit/${id}`);
  await expect(page.getByTestId('canvas').locator('canvas').first()).toBeVisible();
  await settle(page);
  const where = await page.evaluate(async () => {
    const { useEditor, currentFloor } = await import('/src/editor/store.ts');
    const s = useEditor.getState();
    const f = currentFloor(s)!;
    const get = (l: string) => f.objects.find((o) => o.kind === 'space' && o.label === l)!;
    const b4 = get('B4');
    useEditor.setState({ enteredRowId: 'rowB' });
    s.select([get('B5').id]);
    // Near the top of B4, toward its lean: on B4's stall, but inside B5's (much wider) box.
    const w = { x: b4.x + 40, y: b4.y - b4.height / 2 + 15 };
    const c = document.querySelector('[data-testid=canvas]')!.getBoundingClientRect();
    const v = useEditor.getState().viewport;
    return {
      x: c.left + v.x + w.x * v.scale,
      y: c.top + v.y + w.y * v.scale,
      before: f.objects.map((o) => `${o.x},${o.y}`).join(' '),
    };
  });
  await expect.poll(() => editorSelection(page)).toEqual(['B5']);
  await page.mouse.move(where.x, where.y);
  await page.mouse.down();
  await page.mouse.move(where.x + 3, where.y + 2, { steps: 2 });
  await page.mouse.up();
  await expect.poll(() => editorSelection(page)).toEqual(['B4']);
  const b5Moved = await page.evaluate(async (before) => {
    const { useEditor, currentFloor } = await import('/src/editor/store.ts');
    const f = currentFloor(useEditor.getState())!;
    const b5 = f.objects.findIndex((o) => o.kind === 'space' && o.label === 'B5');
    return before.split(' ')[b5] !== `${f.objects[b5].x},${f.objects[b5].y}`;
  }, where.before);
  expect(b5Moved).toBe(false);
});

test('a drive lane whose box lies over a row: clicking the space picks the space, in the editor and the viewer', async ({
  page,
}) => {
  await page.goto('/');
  // A quick lot whose first drive lane sits on the spaces layer, above the rows, and reaches 40 px into them.
  const id = await page.evaluate(async () => {
    const { createQuickLot } = await import('/src/model/quickLot.ts');
    const { repository } = await import('/src/storage/indexedDbRepository.ts');
    const doc = createQuickLot('Lane Lot', { floors: 1, rows: 2, spacesPerRow: 12, accessible: 0 });
    const f = doc.floors[0];
    const lane = f.objects.find((o) => o.kind === 'asset' && o.name === 'Drive lane 1')!;
    const spaces = f.objects.find((o) => o.kind === 'space')!.layerId;
    f.objects = [...f.objects.filter((o) => o !== lane), { ...lane, layerId: spaces, height: lane.height + 80 }];
    await repository.createMap(doc);
    await repository.publishMap(doc.id);
    return doc.id;
  });
  /** A point 20 px (map) above the bottom of space A5, where the lane covers it. */
  const a5 = () =>
    page.evaluate(() => {
      type N = {
        attrs: { x: number; y: number; offsetY: number };
        findOne: (s: string) => { text: () => string } | undefined;
      };
      const st = (
        window as unknown as {
          Konva: {
            stages: {
              find: (s: string) => N[];
              container: () => HTMLElement;
              x: () => number;
              y: () => number;
              scaleX: () => number;
            }[];
          };
        }
      ).Konva.stages[0];
      const n = st.find('.obj').find((o) => o.findOne('Text')?.text() === 'A5')!;
      const b = st.container().getBoundingClientRect();
      return {
        x: b.left + st.x() + n.attrs.x * st.scaleX(),
        y: b.top + st.y() + (n.attrs.y + n.attrs.offsetY - 20) * st.scaleX(),
      };
    });

  await page.goto(`/#/edit/${id}`);
  await expect(page.getByTestId('canvas').locator('canvas').first()).toBeVisible();
  await settle(page);
  const p = await a5();
  await page.mouse.click(p.x, p.y);
  // The first click on a row picks the whole row (A1 to A12), not the lane.
  await expect.poll(() => editorSelection(page)).toContain('A5');
  await page.waitForTimeout(450);
  await page.mouse.dblclick(p.x, p.y);
  await expect.poll(() => editorSelection(page)).toEqual(['A5']);

  await page.goto(`/#/view/${id}`);
  await expect(page.getByTestId('viewer-facility')).toHaveText('Lane Lot');
  await page.waitForTimeout(800);
  const q = await a5();
  await page.mouse.click(q.x, q.y);
  await expect(page.getByTestId('info-card').locator('strong')).toHaveText('Space A5');
});
