import { expect, test } from '@playwright/test';
import { camera, openCamera, shots, sketchVideo } from './sketch-camera-shared';

// The page is lined up with the frame: the guide says so and the photo is read.
test.use(camera(sketchVideo('lined-up', { x: 92, y: 126, w: 296, h: 388 })));

test('the guide says the shot is good and the photo is read', async ({ page }) => {
  const sent = await openCamera(page);
  await expect(page.getByTestId('sketch-camera-hint')).toHaveText('Looks good. Take the photo.');
  await expect(page.locator('.sketch-camera-shutter.ready')).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/camera-ready.png` });
  await page.getByTestId('sketch-camera-take').click();
  await expect(page.getByTestId('sketch-check')).toBeVisible();
  expect(sent).toHaveLength(1);
  await expect(page.locator('.sketch-camera')).toHaveCount(0);
});
