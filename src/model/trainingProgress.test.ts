import { describe, expect, it } from 'vitest';
import { courseLessons } from './lessons';
import {
  doneCount,
  emptyProgress,
  finishedOn,
  lessonsLeft,
  longDay,
  markDone,
  nextLesson,
  readProgress,
  recordCheck,
  scoreCheck,
  today,
} from './trainingProgress';

const LESSONS = courseLessons('managers');

describe('training progress', () => {
  it('reads saved progress and drops anything malformed', () => {
    expect(readProgress(null)).toEqual(emptyProgress());
    expect(readProgress('nope')).toEqual(emptyProgress());
    expect(
      readProgress({
        done: { a: '2026-12-02', b: 'yesterday', c: 5 },
        checks: { a: 3, b: -1, c: 1.5, d: '2' },
        name: '  Jordan Rivera  ',
      }),
    ).toEqual({ done: { a: '2026-12-02' }, checks: { a: 3 }, name: 'Jordan Rivera' });
    expect(readProgress({ name: 'x'.repeat(200) }).name).toHaveLength(80);
  });

  it('keeps the first day a video was finished', () => {
    const p = markDone(emptyProgress(), 'a', '2026-12-01');
    expect(markDone(p, 'a', '2026-12-05').done.a).toBe('2026-12-01');
  });

  it('a finished quick check also counts the video as watched, and the last try is kept', () => {
    let p = recordCheck(emptyProgress(), 'a', 1, '2026-12-02');
    expect(p).toEqual({ done: { a: '2026-12-02' }, checks: { a: 1 } });
    p = recordCheck(p, 'a', 3, '2026-12-03');
    expect(p).toEqual({ done: { a: '2026-12-02' }, checks: { a: 3 } });
  });

  it('picks the first video not yet watched, counts the done ones, and knows the day the course was finished', () => {
    let p = emptyProgress();
    expect(nextLesson(p, LESSONS)).toBe(LESSONS[0]);
    p = markDone(markDone(p, LESSONS[0].slug, '2026-12-01'), LESSONS[2].slug, '2026-12-01');
    expect(nextLesson(p, LESSONS)).toBe(LESSONS[1]);
    expect(doneCount(p, LESSONS)).toBe(2);
    expect(lessonsLeft(p, LESSONS)).toBe(LESSONS.length - 2);
    expect(finishedOn(p, LESSONS)).toBeNull();
    LESSONS.forEach((l, i) => (p = markDone(p, l.slug, `2026-12-0${i + 1}`)));
    expect(nextLesson(p, LESSONS)).toBeUndefined();
    expect(lessonsLeft(p, LESSONS)).toBe(0);
    expect(finishedOn(p, LESSONS)).toBe(`2026-12-0${LESSONS.length}`);
  });

  it('scores a quick check, with skipped questions counted wrong', () => {
    const q = LESSONS[0].check;
    expect(
      scoreCheck(
        q,
        q.map((x) => x.answer),
      ),
    ).toBe(q.length);
    expect(scoreCheck(q, [q[0].answer, null, (q[2].answer + 1) % 3])).toBe(1);
  });

  it('writes days the way they are saved and the way the certificate says them', () => {
    expect(today(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(longDay('2026-12-02')).toBe('December 2, 2026');
  });
});
