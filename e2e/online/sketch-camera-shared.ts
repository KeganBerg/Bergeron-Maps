import { devices, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MockSupabase, USERS } from './mock-supabase';

/**
 * The sketch camera (home/SketchCamera.tsx) on a phone: a page-shaped frame, one plain hint at a
 * time, green when the shot is good, and the photo goes to the reader cropped to the frame. Chrome's
 * stand-in camera plays a made-up video of a pencil sketch on a table, written below, so the test
 * needs no real camera and no picture leaves the machine (the reader is stood in for too).
 */

const W = 480;
const H = 640;

/** One still frame as a raw video file (Y4M): a pencil sketch on paper, on a darker table. */
export function sketchVideo(name: string, paper: { x: number; y: number; w: number; h: number }): string {
  const y = Buffer.alloc(W * H, 70);
  for (let r = paper.y; r < paper.y + paper.h; r++) y.fill(225, r * W + paper.x, r * W + paper.x + paper.w);
  // Two rows of stalls in pencil across the page.
  const pencil = (x0: number, y0: number, x1: number, y1: number) => {
    for (let r = y0; r < y1; r++) y.fill(110, r * W + x0, r * W + x1);
  };
  for (const top of [0.3, 0.62]) {
    const t = Math.round(paper.y + paper.h * top);
    const left = Math.round(paper.x + paper.w * 0.12);
    const right = Math.round(paper.x + paper.w * 0.88);
    const depth = Math.round(paper.h * 0.1);
    pencil(left, t, right, t + 2);
    pencil(left, t + depth, right, t + depth + 2);
    for (let i = 0; i <= 12; i++) {
      const x = Math.round(left + ((right - left) * i) / 12);
      pencil(x, t, x + 2, t + depth);
    }
  }
  const chroma = Buffer.alloc((W / 2) * (H / 2) * 2, 128);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), y, chroma]);
  const header = Buffer.from(`YUV4MPEG2 W${W} H${H} F30:1 Ip A1:1 C420jpeg\n`);
  const dir = join(tmpdir(), 'bm-sketch-camera');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${name}.y4m`);
  writeFileSync(file, Buffer.concat([header, frame, frame]));
  return file;
}

export const camera = (file: string) => ({
  ...devices['Pixel 7'],
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${file}`,
    ],
  },
});

const READING = {
  floors: [
    {
      name: 'Level 1',
      page_box: [0, 0, 1, 1],
      rows: [
        {
          label: 'top row',
          count: 12,
          count_written: true,
          line: [0.12, 0.3, 0.88, 0.3],
          spaces_side: 'down',
          accessible: 0,
          compact: 0,
          ev: 0,
        },
      ],
      lanes: [],
      features: [],
      unsure: [],
    },
  ],
};

export async function openCamera(page: Page) {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  const sent: { w: number; h: number }[] = [];
  await page.route('**/api/sketch', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { on: true } });
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { success: true, reading: READING } });
  });
  await page.goto('/');
  await page.getByText('Add the first map').first().click();
  await page.getByTestId('mode-photo').click();
  await page.getByTestId('sketch-camera-open').click();
  await expect(page.getByTestId('sketch-camera-video')).toBeVisible();
  return sent;
}

export const shots = process.env.SHOTS;
