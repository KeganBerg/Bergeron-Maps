// Records each video's screen (out/<id>/screen.mp4), timed to its narration if the voice exists.
//   npx playwright test -c scripts/tutorials [video id]
import { test } from '@playwright/test';
import { ORIGIN, USERS, openStudio, shoot } from './studio';
import { VIDEOS } from './videos';

for (const video of VIDEOS) {
  test(video.id, async ({ browser }) => {
    const as = video.signedOut ? undefined : (video.as ?? USERS.owner);
    const { page, studio, ctx, server } = await openStudio(browser, { as, phone: video.phone });
    video.setup?.(server);
    await page.goto(ORIGIN + (video.start ?? '/app/'));
    if (video.signedOut || video.as) await page.waitForLoadState('networkidle');
    else await page.getByText('Company sites').waitFor();
    await shoot(video, studio);
    await ctx.close();
  });
}
