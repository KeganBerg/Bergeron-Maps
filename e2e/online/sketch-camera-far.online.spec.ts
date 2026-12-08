import { expect, test } from '@playwright/test';
import { camera, openCamera, shots, sketchVideo } from './sketch-camera-shared';

// The page is small and far away in the picture: the guide asks to move closer.
test.use(camera(sketchVideo('far', { x: 180, y: 250, w: 120, h: 150 })));

test('the guide asks to move closer', async ({ page }) => {
  await openCamera(page);
  await expect(page.getByTestId('sketch-camera-hint')).toHaveText('Move closer so the page fills the frame');
  await expect(page.locator('.sketch-camera-shutter.ready')).toHaveCount(0);
  if (shots) await page.screenshot({ path: `${shots}/camera-move-closer.png` });
  await page.locator('.sketch-camera-cancel').click();
  await expect(page.locator('.sketch-camera')).toHaveCount(0);
});
