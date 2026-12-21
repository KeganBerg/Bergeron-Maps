import { expect, test, type Page } from '@playwright/test';
import { seedGarage } from './directions-shared';

/**
 * Printing: the language picked for a QR sign, and every printed floor on a white page in
 * light colours, whatever the screen's theme.
 */

/** The colour of a picture's top-left corner (the ground) and how much of it differs from that. */
async function paperOf(page: Page, selector: string) {
  return page.locator(selector).evaluate(async (el: HTMLImageElement | HTMLCanvasElement) => {
    let cv = el as HTMLCanvasElement;
    if (el instanceof HTMLImageElement) {
      await el.decode();
      cv = document.createElement('canvas');
      cv.width = el.naturalWidth;
      cv.height = el.naturalHeight;
      cv.getContext('2d')!.drawImage(el, 0, 0);
    }
    const d = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 4 * 97) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) > 60) ink++;
    return { ground: [d[0], d[1], d[2]], ink };
  });
}

test('QR signs print in the language picked for them', async ({ page }) => {
  await seedGarage(page, 'Language Garage');
  await page.goto('/');
  await page.getByTestId('signs-Language Garage').click();
  // The reader's own language unless someone picks another.
  await expect(page.getByTestId('sign-language')).toContainText('English');
  await page.getByTestId('sign-language').click();
  await page.getByRole('option', { name: /Español/ }).click();
  const [signs] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('floor-signs-print').click()]);
  await signs.evaluate(() => (window.print = () => undefined));
  await expect(signs.getByTestId('sign').first()).toContainText('Escanee para obtener indicaciones');
  expect(await signs.evaluate(() => document.documentElement.lang)).toBe('es');
  // The app around it stays in English.
  await expect(page.getByTestId('floor-signs-print')).toHaveText('Print 3 signs');
  // Still one sign to a page with nothing cut off, in the longer Spanish words.
  for (const s of await signs.getByTestId('sign').all())
    expect(await s.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
});

for (const theme of ['night', 'signage'] as const)
  test(`a floor always prints light on a white page (${theme} theme)`, async ({ page }) => {
    const { id } = await seedGarage(page, 'Paper Garage');
    await page.context().addInitScript(() => (window.print = () => undefined));
    await page.goto(`/?theme=${theme}#/edit/${id}`);
    await expect(page.getByTestId('canvas')).toBeVisible();
    await page.getByTestId('download-map').click();
    const [w] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('download-print').click()]);
    await expect(w.getByTestId('print-image')).toBeVisible({ timeout: 10_000 });
    const paper = await paperOf(w, '[data-testid="print-image"]');
    expect(paper.ground).toEqual([255, 255, 255]);
    expect(paper.ink, 'the spaces and their numbers are on it').toBeGreaterThan(200);
  });

test('the viewer’s own Print puts the floor on a white page', async ({ page }) => {
  const { id } = await seedGarage(page, 'White Garage');
  await page.goto(`/#/view/${id}`);
  await expect(page.getByTestId('viewer-facility')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  const paper = await paperOf(page, '[data-testid="print-map"]');
  expect(paper.ground).toEqual([255, 255, 255]);
});
