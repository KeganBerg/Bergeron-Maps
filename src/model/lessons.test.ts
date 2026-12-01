import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mp4Seconds } from '../../scripts/site-university.mjs';
import { courseMinutes, LESSONS, lessonFor, lessonsFor, lessonUrl } from './lessons';

describe('training lessons', () => {
  it.each(LESSONS)('$slug has its video, and its length is right', (l) => {
    const file = `site/university/videos/${l.slug}.mp4`;
    expect(existsSync(file)).toBe(true);
    // The app says "2 min" without downloading the video, so the stored length must match the file.
    expect(l.minutes).toBe(Math.max(1, Math.round(mp4Seconds(readFileSync(file)) / 60)));
  });

  it('links to the video page on the University site', () => {
    expect(lessonUrl(LESSONS[0])).toBe('/university/sign-in-and-find-your-site/');
  });

  it('has a lesson for every getting-started step and for the editor', () => {
    for (const t of ['sign-in', 'build', 'trace', 'publish', 'team'] as const) expect(lessonFor(t), t).toBeDefined();
    expect(lessonsFor('editor').map((l) => l.slug)).toEqual([
      'build-a-lot-in-four-answers',
      'trace-your-sketch-or-site-plan',
      'publish-and-preview',
      'find-any-object-with-search',
    ]);
  });

  it('adds up the course length', () => {
    expect(courseMinutes()).toBe(LESSONS.reduce((n, l) => n + l.minutes, 0));
  });
});
