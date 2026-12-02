import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { MockSupabase, USERS } from './mock-supabase';

/**
 * "From a photo of your sketch" (docs/SKETCH_READING.md): the photo is read into a draft, every
 * count can be checked and changed, and the map is made from the app's own pieces with the photo
 * under it. The Worker that asks Claude (worker/sketch.js) is stood in for here with a made-up
 * reading, so the test costs nothing and never sends a picture anywhere.
 */

const SKETCH = readFileSync('site/favicon-32.png');
const READING = {
  floors: [
    {
      name: 'Level 1',
      page_box: [0, 0, 1, 1],
      rows: [
        {
          label: 'north wall row',
          count: 12,
          count_written: true,
          line: [0.1, 0.2, 0.9, 0.2],
          spaces_side: 'up',
          accessible: 2,
          compact: 0,
          ev: 0,
        },
        {
          label: 'south row',
          count: 8,
          count_written: false,
          line: [0.1, 0.6, 0.6, 0.6],
          spaces_side: 'down',
          accessible: 0,
          compact: 0,
          ev: 2,
        },
      ],
      lanes: [{ line: [0.05, 0.4, 0.95, 0.4] }],
      features: [{ type: 'entrance', label: 'Entrance', at: [0.05, 0.4] }],
      unsure: ['The south row count was counted from the drawing'],
    },
  ],
};

async function sketchServer(page: Page, on = true) {
  let photos = 0;
  await page.route('**/api/sketch', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { on } });
    photos++;
    const sent = route.request().postDataJSON();
    expect(sent.mediaType).toBe('image/jpeg');
    expect(route.request().headers().authorization).toMatch(/^Bearer /);
    return route.fulfill({ json: { success: true, reading: READING } });
  });
  return () => photos;
}

test('a manager turns a sketch photo into a map, checking the counts first', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  const photos = await sketchServer(page);
  await page.goto('/');
  await page.getByText('Add the first map').first().click();
  await page.getByTestId('map-name-input').fill('Deck');
  await page.getByTestId('mode-photo').click();
  await expect(page.getByTestId('mode-photo')).toContainText('From a photo of your sketch');
  await expect(page.getByTestId('create-map')).toBeDisabled();

  await page.getByTestId('sketch-file').setInputFiles({ name: 'sketch.png', mimeType: 'image/png', buffer: SKETCH });
  const check = page.getByTestId('sketch-check');
  await expect(check).toBeVisible();
  expect(photos()).toBe(1);
  await expect(check).toContainText('counted from the drawing, please check');
  await expect(check).toContainText('The south row count was counted from the drawing');
  await expect(page.getByTestId('create-map')).toHaveText('Create map with 20 spaces');

  // The south row really holds 10: the total follows the change.
  await page.getByLabel('Spaces in south row').fill('10');
  await expect(page.getByTestId('create-map')).toHaveText('Create map with 22 spaces');
  await page.getByTestId('create-map').click();
  await expect(page.getByTestId('canvas')).toBeVisible();
  await page.getByText('Layers', { exact: true }).first().click();
  await expect(page.getByText('Background image', { exact: true }).first()).toBeVisible();
});

test('without the reader set up, the photo option still lays the photo under a blank map', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  await sketchServer(page, false);
  await page.goto('/');
  await page.getByText('Add the first map').first().click();
  await page.getByTestId('mode-photo').click();
  await expect(page.getByTestId('mode-photo')).toContainText('Draw over a photo');
  await expect(page.getByTestId('photo-file')).toBeAttached();
  await expect(page.getByTestId('sketch-file')).toHaveCount(0);
});

test('a count changed while the next photo is still being read is kept', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  let photos = 0;
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/api/sketch', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { on: true } });
    if (++photos === 2) await held;
    return route.fulfill({ json: { success: true, reading: READING } });
  });
  await page.goto('/');
  await page.getByText('Add the first map').first().click();
  await page.getByTestId('mode-photo').click();
  const file = (name: string) => ({ name, mimeType: 'image/png', buffer: SKETCH });
  await page.getByTestId('sketch-file').setInputFiles([file('page1.png'), file('page2.png')]);
  await expect(page.getByTestId('create-map')).toHaveText('Create map with 20 spaces');
  await page.getByLabel('Spaces in south row').first().fill('10');
  await expect(page.getByTestId('create-map')).toHaveText('Create map with 22 spaces');
  release();
  // The second page adds its own 20, and the first page keeps the 10.
  await expect(page.getByTestId('create-map')).toHaveText('Create map with 42 spaces');
});
