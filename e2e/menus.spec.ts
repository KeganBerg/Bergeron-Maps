import { expect, test } from '@playwright/test';
import { newMap, setSnap } from './helpers';

/** Menus open neatly next to their button, and close on a press anywhere else or on Escape. */

test('the Snap list opens below its box, not on top of it, and closes on a press elsewhere', async ({ page }) => {
  await newMap(page, 'Menu Lot');
  const box = (await page.getByTestId('snap-mode').boundingBox())!;
  await page.getByTestId('snap-mode').click();
  const list = page.getByRole('listbox', { name: 'Snap' });
  const at = (await list.boundingBox())!;
  expect(at.y).toBeGreaterThanOrEqual(box.y + box.height);
  expect(Math.abs(at.x - box.x)).toBeLessThan(1);
  await page.getByTestId('canvas').click({ position: { x: 300, y: 300 } });
  await expect(list).toHaveCount(0);

  await setSnap(page, 'grid');
  await expect(page.getByLabel('Grid size')).toBeVisible();
  await page.getByTestId('snap-mode').click();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(page.getByTestId('snap-mode')).toBeFocused();
});

test('the Download menu lines up with an edge of its button and closes on a press elsewhere or Escape', async ({
  page,
}) => {
  await newMap(page, 'Menu Lot');
  const button = page.getByTestId('download-map');
  await button.click();
  const menu = page.getByRole('menu');
  const b = (await button.boundingBox())!;
  const m = (await menu.boundingBox())!;
  expect(m.y).toBeGreaterThanOrEqual(b.y + b.height);
  const leftEdge = Math.abs(m.x - b.x) < 1;
  const rightEdge = Math.abs(m.x + m.width - (b.x + b.width)) < 1;
  expect(leftEdge || rightEdge).toBe(true);
  await page.getByTestId('canvas').click({ position: { x: 300, y: 300 } });
  await expect(menu).toHaveCount(0);

  await button.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  // The button still closes it too.
  await button.click();
  await button.click();
  await expect(menu).toHaveCount(0);
});
