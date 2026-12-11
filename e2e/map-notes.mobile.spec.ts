import { expect, test } from '@playwright/test';
import { findSpace, seedGarage } from './directions-shared';

const SHOTS = process.env.NOTES_SHOTS;

// Runs on a phone (the mobile project), where workers use it.
test('notes are kept on the device for the map, capped at 150 characters, and erased only after a yes', async ({
  page,
}) => {
  const { id } = await seedGarage(page);
  await page.goto(`/#/view/${id}`);
  const button = page.getByTestId('notes-button');
  await button.click();
  const box = page.getByTestId('notes-box');
  const text = box.getByRole('textbox');
  await expect(text).toBeFocused();
  await expect(box).toContainText('Saved on this device only.');
  await expect(box.getByTestId('notes-erase')).toBeDisabled();

  await text.fill('Blue Civic VIN 1HGCM82633A004352, keys in box 4');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/notes-open.png` });

  // Typing on the note doesn't move the map; a tap on the map closes the box.
  await page.mouse.click(60, 300);
  await expect(box).toBeHidden();

  // Still there after the page is opened again.
  await page.reload();
  await button.click();
  await expect(text).toHaveValue('Blue Civic VIN 1HGCM82633A004352, keys in box 4');

  // No more than 150 characters, with a quiet line saying so.
  await text.fill('x'.repeat(200));
  await expect(text).toHaveValue('x'.repeat(150));
  await expect(box).toContainText('Notes can be up to 150 characters.');

  // Erase asks first. No keeps the note.
  await box.getByTestId('notes-erase').click();
  await expect(box).toContainText('Are you sure you’d like to erase your notes?');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/notes-erase.png` });
  await box.getByRole('button', { name: 'No' }).click();
  await expect(text).toHaveValue('x'.repeat(150));
  await box.getByTestId('notes-erase').click();
  await box.getByTestId('notes-erase-yes').click();
  await expect(text).toHaveValue('');
  await expect(text).toBeFocused();

  // Escape closes it and puts focus back on the button.
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(button).toBeFocused();
});

test('the notes button rides above the place card with the whole-floor button', async ({ page }) => {
  const { id } = await seedGarage(page);
  await page.goto(`/#/view/${id}`);
  await findSpace(page, '3C9');
  // Both slide up together as the card opens, then sit just above it.
  await expect
    .poll(async () => {
      const [n, c] = await Promise.all([
        page.getByTestId('notes-button').boundingBox(),
        page.locator('.info-card').boundingBox(),
      ]);
      return !!n && !!c && n.y + n.height <= c.y;
    })
    .toBe(true);
  await expect
    .poll(async () => {
      const [a, b] = await Promise.all([
        page.getByTestId('reset-view').boundingBox(),
        page.getByTestId('notes-button').boundingBox(),
      ]);
      return a && b ? Math.round(a.y - b.y) : null;
    })
    .toBe(0);
  const fit = await page.getByTestId('reset-view').boundingBox();
  const notes = await page.getByTestId('notes-button').boundingBox();
  const card = await page.locator('.info-card').boundingBox();
  expect(fit && notes && card).toBeTruthy();
  if (!fit || !notes || !card) return;
  expect(notes.x + notes.width).toBeLessThan(fit.x);
  expect(notes.y + notes.height).toBeLessThanOrEqual(card.y);
  await page.getByTestId('notes-button').click();
  const pop = await page.getByTestId('notes-box').boundingBox();
  expect(pop && pop.y + pop.height <= card.y).toBeTruthy();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/notes-with-card.png` });
});
