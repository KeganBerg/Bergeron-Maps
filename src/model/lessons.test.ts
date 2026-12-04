import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  courseFor,
  courseLessons,
  courseMinutes,
  courseRoute,
  findLesson,
  LESSONS,
  lessonFiles,
  lessonFor,
  lessonLink,
  lessonsFor,
  transcript,
} from './lessons';

const DIR = 'public/training';

/** Seconds of video, from the mp4's movie header (mvhd box): timescale and duration. */
function mp4Seconds(buf: Buffer): number {
  const at = buf.indexOf('mvhd');
  if (at < 0) throw new Error('no mvhd box in the video');
  const v1 = buf[at + 4] === 1; // version 1 uses 64-bit times
  const scale = buf.readUInt32BE(at + (v1 ? 24 : 16));
  const dur = v1 ? Number(buf.readBigUInt64BE(at + 28)) : buf.readUInt32BE(at + 20);
  return dur / scale;
}

describe('training lessons', () => {
  it.each(LESSONS)('$slug has its video, thumbnail and captions, and its length is right', (l) => {
    const files = lessonFiles(l);
    for (const f of Object.values(files)) expect(existsSync(`public/${f}`), f).toBe(true);
    // The app says "2 min" without downloading the video, so the stored length must match the file.
    expect(l.minutes).toBe(Math.max(1, Math.round(mp4Seconds(readFileSync(`public/${files.video}`)) / 60)));
  });

  it.each(LESSONS)('$slug has a quick check with three answers per question and a right one', (l) => {
    expect(l.check.length).toBeGreaterThanOrEqual(2);
    for (const q of l.check) {
      expect(q.options).toHaveLength(3);
      expect(q.options[q.answer]).toBeTruthy();
      expect(q.why.length).toBeGreaterThan(10);
    }
    // The right answer is not always in the same place, so guessing the first one doesn't pass.
    expect(new Set(l.check.map((q) => q.answer)).size).toBeGreaterThan(1);
  });

  it('has no video files without a lesson', () => {
    const slugs = new Set(readdirSync(DIR).map((f) => f.replace(/(-thumb\.jpg|\.(mp4|vtt|png))$/, '')));
    expect([...slugs].sort()).toEqual(LESSONS.map((l) => l.slug).sort());
  });

  it('links to the lesson on the Training page in the app', () => {
    expect(lessonLink(LESSONS[0])).toBe('#/training/sign-in-and-find-your-site');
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

  it('adds up each course length', () => {
    for (const c of ['managers', 'employees'] as const)
      expect(courseMinutes(c)).toBe(courseLessons(c).reduce((n, l) => n + l.minutes, 0));
    expect(courseMinutes()).toBe(courseMinutes('managers'));
  });

  it('splits the lessons into a managers course and an employees course', () => {
    expect(courseLessons('managers').map((l) => l.slug)).toEqual([
      'sign-in-and-find-your-site',
      'build-a-lot-in-four-answers',
      'trace-your-sketch-or-site-plan',
      'publish-and-preview',
      'get-your-team-on-the-map',
      'find-any-object-with-search',
      'choose-who-can-see-your-map',
    ]);
    expect(courseLessons('employees').map((l) => l.slug)).toEqual([
      'join-your-site',
      'find-a-space',
      'get-directions',
      'your-sites-and-your-language',
    ]);
    expect(courseLessons('managers').length + courseLessons('employees').length).toBe(LESSONS.length);
  });

  it('gives people who can change a map the managers course, and everyone else the employees one', () => {
    expect(courseFor(true)).toBe('managers');
    expect(courseFor(false)).toBe('employees');
    expect(courseRoute('managers')).toBe('/training');
    expect(courseRoute('employees')).toBe('/training/employees');
    // The employees' course page shares the lesson route; no lesson may take its name.
    expect(findLesson('employees')).toBeUndefined();
    expect(findLesson('questions')).toBeUndefined();
  });

  it('never teaches employees a manager’s task', () => {
    // Employees can only view: no building, publishing, team or editor lessons in their course.
    for (const l of courseLessons('employees'))
      for (const t of l.topics) expect(['join', 'view', 'directions'], l.slug).toContain(t);
  });
});

describe('transcript', () => {
  it('keeps web addresses whole and keeps the last words', () => {
    const vtt =
      'WEBVTT\n\n1\n00:00.000 --> 00:02.000\nGo to bergeronmaps.com and choose Sign in.\n\n2\n00:02.000 --> 00:03.000\nThat is all';
    expect(transcript(vtt)).toEqual(['Go to bergeronmaps.com and choose Sign in. That is all']);
  });

  it('makes paragraphs of three sentences', () => {
    const vtt = 'WEBVTT\n\n00:00.000 --> 00:02.000\nOne. Two. Three. Four.';
    expect(transcript(vtt)).toEqual(['One. Two. Three.', 'Four.']);
  });

  it('reads every real caption file', () => {
    for (const l of LESSONS) {
      const words = transcript(readFileSync(`public/${lessonFiles(l).captions}`, 'utf8'));
      expect(words.length, l.slug).toBeGreaterThan(1);
      for (const p of words) expect(p, l.slug).not.toMatch(/^[a-z]|\s{2}/);
    }
  });
});
