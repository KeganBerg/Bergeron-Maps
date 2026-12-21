// Sharp still of each sample map, drawn by the real viewer, for the hero picker on the home page
// (site/try.js). The garage in the hero is a live drawing of just the map; these match it: the map
// alone (no app bars), the same shape (about 1.42 wide to 1 high), rendered at twice the size it
// is shown so text stays crisp.
// Run: npx vite --port 5190 & node scripts/industry-shots/hero.mjs [scene ...]
// Output: site/img/industries/<scene>-map.webp
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:5190';
const OUT = process.env.OUT || 'site/img/industries';
const only = process.argv.slice(2);
const names = only.length ? only : ['school', 'dealership', 'warehouse', 'office'];

const W = 1000;
const MAP_H = Math.round(W / 1.42);
const browser = await chromium.launch();
for (const name of names) {
  const ctx = await browser.newContext({ viewport: { width: W, height: 800 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(BASE + '/');
  const id = await page.evaluate(async (n) => {
    const { SCENES } = await import('/scripts/industry-shots/scenes.ts');
    const { repository } = await import('/src/storage/indexedDbRepository.ts');
    const doc = SCENES[n]();
    await repository.createMap(doc);
    await repository.publishMap(doc.id);
    return doc.id;
  }, name);
  await page.goto(`${BASE}/#/view/${id}`);
  const search = page.getByTestId('viewer-search');
  await search.waitFor();
  // The map starts below the search bar; size the window so the map area has the hero's shape.
  const top = Math.ceil((await search.boundingBox()).y + (await search.boundingBox()).height + 8);
  await page.setViewportSize({ width: W, height: top + MAP_H });
  await page.addStyleTag({ content: '[data-testid="reset-view"],[data-testid="notes-button"]{visibility:hidden}' });
  await page.waitForTimeout(1500);
  const png = `${OUT}/${name}-map.png`;
  await page.screenshot({ path: png, clip: { x: 0, y: top, width: W, height: MAP_H } });
  execFileSync('python3', [
    '-c',
    `from PIL import Image; Image.open(${JSON.stringify(png)}).convert('RGB').save(${JSON.stringify(png.replace(/\.png$/, '.webp'))}, quality=86, method=6)`,
  ]);
  rmSync(png);
  await ctx.close();
  console.log('hero map', name);
}
await browser.close();
