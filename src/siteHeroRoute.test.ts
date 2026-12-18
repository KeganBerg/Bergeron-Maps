import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSET_BY_KEY } from './assets/library';

/**
 * The landing page's hero draws a walking line from the entrance to whatever the visitor finds.
 * scripts/site-demo.ts bakes the app's own route into each find (data-route), so the site shows
 * what the viewer's directions really do: into a room through its door, never through a wall.
 */
const html = readFileSync('site/index.html', 'utf8');
const world = html.slice(html.indexOf('id="hr-world"'), html.indexOf('id="hr-route"'));
const finds = [...world.matchAll(/<g [^>]*data-find="([^"]+)"[^>]*>/g)].map((m) => {
  const attr = (k: string) => m[0].match(new RegExp(` ${k}="([^"]*)"`))?.[1];
  return {
    name: m[1],
    key: attr('class')?.match(/as-([\w-]+)/)?.[1],
    x: Number(attr('data-x')),
    y: Number(attr('data-y')),
    w: Number(attr('data-w')),
    h: Number(attr('data-h')),
    route: attr('data-route'),
  };
});

/** Where a relative path (M x y l dx dy ...) ends. */
function end(d: string): [number, number] {
  const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  let x = n[0],
    y = n[1];
  for (let i = 2; i < n.length; i += 2) {
    x += n[i];
    y += n[i + 1];
  }
  return [x, y];
}

describe('site hero route', () => {
  it('has a line to everything that can be found, except the entrance it starts from', () => {
    expect(finds.length).toBeGreaterThan(60);
    const missing = finds.filter((f) => !f.route && f.key !== 'entrance').map((f) => f.name);
    expect(missing).toEqual([]);
  });

  it('goes into rooms through their door', () => {
    const rooms = finds.filter((f) => f.key && ASSET_BY_KEY[f.key]?.doorway);
    expect(rooms.map((r) => r.name)).toEqual(expect.arrayContaining(['Parking office', 'Restrooms']));
    for (const r of rooms) {
      const def = ASSET_BY_KEY[r.key!];
      const gap = def.doorway!(r.w, r.h, def.strokeWidth ?? 2)!;
      const [x, y] = end(r.route!);
      const left = r.x - r.w / 2;
      // The line ends in the gap of the bottom wall (rooms in the hero are not turned).
      expect(x, r.name).toBeGreaterThanOrEqual(left + gap.x);
      expect(x, r.name).toBeLessThanOrEqual(left + gap.x + gap.width);
      expect(Math.abs(y - (r.y + r.h / 2)), r.name).toBeLessThanOrEqual(6);
    }
  });
});
