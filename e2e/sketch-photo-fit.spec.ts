import { expect, test, type Page } from '@playwright/test';
import { drawRow } from './helpers';

/**
 * Draw over a photo of a sketch: sketches aren't to scale, so the first row drawn along the photo with its
 * real count resizes the photo to fit, and the next row drawn on it guesses its count right.
 */

/** A stand-in pencil sketch: one row of 23 stalls drawn far too short, with "23" written beside it. */
async function sketchPng(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 800;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f7f5ef';
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#555';
    g.lineWidth = 3;
    g.font = '40px sans-serif';
    g.fillStyle = '#444';
    for (const top of [200, 480]) {
      g.strokeRect(200, top, 460, 90);
      for (let i = 1; i < 23; i++) {
        g.beginPath();
        g.moveTo(200 + (i * 460) / 23, top);
        g.lineTo(200 + (i * 460) / 23, top + 90);
        g.stroke();
      }
      g.fillText('23', 690, top + 60);
    }
    return c.toDataURL('image/png');
  });
  return Buffer.from(url.split(',')[1], 'base64');
}

/**
 * Where the photo is on screen, from the canvas pixels: the bounding box of the sketch paper colour,
 * which nothing else on the map uses. In CSS pixels relative to the canvas.
 */
async function photoOnScreen(page: Page) {
  return page.evaluate(() => {
    let best = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 };
    const host = document.querySelector('[data-testid="canvas"]')!;
    const hostBox = host.getBoundingClientRect();
    for (const c of Array.from(host.querySelectorAll('canvas'))) {
      const g = c.getContext('2d');
      if (!g || !c.width) continue;
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const r = c.getBoundingClientRect();
      const k = c.width / r.width;
      for (let y = 0; y < c.height; y += 2)
        for (let x = 0; x < c.width; x += 2) {
          const i = (y * c.width + x) * 4;
          if (d[i + 3] > 60 && d[i + 3] < 200) {
            best = {
              x0: Math.min(best.x0, x / k + r.left - hostBox.left),
              y0: Math.min(best.y0, y / k + r.top - hostBox.top),
              x1: Math.max(best.x1, x / k + r.left - hostBox.left),
              y1: Math.max(best.y1, y / k + r.top - hostBox.top),
            };
          }
        }
    }
    return { x: best.x0, y: best.y0, width: best.x1 - best.x0, height: best.y1 - best.y0 };
  });
}

test('a row drawn along a sketch photo resizes the photo to its real count', async ({ page }) => {
  const shots = process.env.SHOTS;
  await page.goto('/');
  await page.getByTestId('new-map').click();
  await page.getByTestId('map-name-input').fill('Sketch');
  await page.getByTestId('mode-photo').click();
  await page
    .getByTestId('photo-file')
    .setInputFiles({ name: 'sketch.png', mimeType: 'image/png', buffer: await sketchPng(page) });
  if (shots) await page.screenshot({ path: `${shots}/0-new-map.png` });
  await page.getByTestId('create-map').click();
  await expect(page.getByText('Draw one row along your sketch')).toBeVisible();
  await page.waitForTimeout(500);
  if (shots) await page.screenshot({ path: `${shots}/1-photo-under-map.png` });

  // Drag along the top sketched row (paper x 200 to 660, y 200 to 290 of 1200 x 800).
  const p = await photoOnScreen(page);
  const at = (px: number, py: number): [number, number] => [p.x + (px / 1200) * p.width, p.y + (py / 800) * p.height];
  await drawRow(page, at(200, 200), at(660, 200));
  const count = page.getByTestId('row-count');
  const guess = Number(await count.inputValue());
  expect(guess).toBeLessThan(23);
  await expect(page.getByTestId('row-fit-photo')).toHaveCount(0);
  await count.fill('23');
  await expect(page.getByTestId('row-fit-photo')).toBeChecked();
  if (shots) await page.screenshot({ path: `${shots}/2-type-real-count.png` });
  await page.getByTestId('create-row').click();
  await page.waitForTimeout(400);

  // The photo grew to fit, so the second sketched row now guesses 23 on its own.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+1');
  await page.waitForTimeout(400);
  if (shots) await page.screenshot({ path: `${shots}/3-photo-fits-row.png` });
  const r = await photoOnScreen(page);
  const at3 = (px: number, py: number): [number, number] => [r.x + (px / 1200) * r.width, r.y + (py / 800) * r.height];
  await drawRow(page, at3(200, 480), at3(660, 480));
  expect(Math.abs(Number(await count.inputValue()) - 23)).toBeLessThanOrEqual(1);
  await expect(page.getByTestId('row-fit-photo')).toHaveCount(0);
  await page.getByTestId('create-row').click();
  await page.waitForTimeout(300);
  if (shots) await page.screenshot({ path: `${shots}/4-second-row.png` });
});
