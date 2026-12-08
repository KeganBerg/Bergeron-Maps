import { describe, expect, it } from 'vitest';
import { checkWindow, describeWindow, fromEastern, nextRoutineWindow, noticeFor, toEastern } from './maintenance';
import { needsToAgree, EULA_VERSION } from './eula';
import { languageOf } from '../i18n/languages';

describe('Eastern Time', () => {
  it('reads and writes wall-clock times in winter and summer', () => {
    expect(fromEastern({ date: '2026-12-13', time: '01:00' })?.toISOString()).toBe('2026-12-13T06:00:00.000Z');
    expect(fromEastern({ date: '2027-07-04', time: '01:00' })?.toISOString()).toBe('2027-07-04T05:00:00.000Z');
    expect(toEastern(new Date('2026-12-13T06:00:00Z'))).toEqual({ date: '2026-12-13', time: '01:00', weekday: 0 });
    expect(fromEastern({ date: '2026-12-13', time: '' })).toBeNull();
  });
});

describe('the next routine window', () => {
  it('is the next Sunday, 1 to 4 AM Eastern, at least 48 hours away', () => {
    // Tuesday 2026-12-08: the coming Sunday is plenty of notice.
    expect(nextRoutineWindow(new Date('2026-12-08T12:00:00Z'))).toEqual({
      starts: { date: '2026-12-13', time: '01:00' },
      ends: { date: '2026-12-13', time: '04:00' },
    });
    // Friday noon Eastern: under 48 hours to Sunday 1 AM, so the Sunday after.
    expect(nextRoutineWindow(new Date('2026-12-11T17:00:00Z')).starts.date).toBe('2026-12-20');
    // Sunday 3 AM, during a window: next week's.
    expect(nextRoutineWindow(new Date('2026-12-13T08:00:00Z')).starts.date).toBe('2026-12-20');
  });
});

describe('checking a window', () => {
  const now = new Date('2026-12-08T12:00:00Z');
  it('accepts the routine window with no warnings', () => {
    const c = checkWindow({ date: '2026-12-13', time: '01:00' }, '04:00', now);
    expect(c).toMatchObject({ ok: true, shortNotice: false, outsideRoutine: false });
  });
  it('warns about short notice and times outside the routine window, but allows them', () => {
    expect(checkWindow({ date: '2026-12-09', time: '01:00' }, '02:00', now)).toMatchObject({
      ok: true,
      shortNotice: true,
      outsideRoutine: true,
    });
    expect(checkWindow({ date: '2026-12-13', time: '00:30' }, '04:00', now)).toMatchObject({ outsideRoutine: true });
    expect(checkWindow({ date: '2026-12-13', time: '01:00' }, '05:00', now)).toMatchObject({ outsideRoutine: true });
  });
  it('an end earlier than the start is the next morning', () => {
    const c = checkWindow({ date: '2026-12-12', time: '23:00' }, '02:00', now);
    expect(c.ok && c.ends.toISOString()).toBe('2026-12-13T07:00:00.000Z');
    expect(c).toMatchObject({ outsideRoutine: true });
  });
  it('refuses a window in the past, one with no length, or a missing time', () => {
    expect(checkWindow({ date: '2026-12-01', time: '01:00' }, '04:00', now)).toEqual({ ok: false, problem: 'past' });
    expect(checkWindow({ date: '2026-12-13', time: '01:00' }, '01:00', now)).toEqual({
      ok: false,
      problem: 'endsFirst',
    });
    expect(checkWindow({ date: '', time: '01:00' }, '04:00', now)).toEqual({ ok: false, problem: 'incomplete' });
  });
});

describe('the notice', () => {
  const w = (id: string, starts: string, ends: string) => ({ id, starts_at: starts, ends_at: ends });
  const list = [
    w('later', '2026-12-20T06:00:00Z', '2026-12-20T09:00:00Z'),
    w('soon', '2026-12-13T06:00:00Z', '2026-12-13T09:00:00Z'),
  ];
  it('shows the next window in the coming week, and during it', () => {
    expect(noticeFor(list, new Date('2026-12-08T12:00:00Z'))).toMatchObject({ window: { id: 'soon' }, now: false });
    expect(noticeFor(list, new Date('2026-12-13T07:00:00Z'))).toMatchObject({ window: { id: 'soon' }, now: true });
    expect(noticeFor(list, new Date('2026-12-13T10:00:00Z'))).toMatchObject({ window: { id: 'later' } });
  });
  it('shows nothing more than a week ahead or once it ends', () => {
    expect(noticeFor(list, new Date('2026-12-01T12:00:00Z'))).toBeNull();
    expect(noticeFor(list, new Date('2026-12-21T00:00:00Z'))).toBeNull();
  });
  it('says the day and times in Eastern Time in the reader’s language', () => {
    const space = (s: string) => s.replace(/\s/g, ' ');
    const en = describeWindow(list[1], languageOf('en'), 'Eastern Time');
    expect([en.day, space(en.from), space(en.to)]).toEqual(['Sunday, December 13', '1:00 AM', '4:00 AM Eastern Time']);
    expect(describeWindow(list[1], languageOf('es'), 'hora del Este').day).toBe('domingo, 13 de diciembre');
    expect(describeWindow(list[1], languageOf('ht'), 'lè Lès').day).toBe('dimanch 13 desanm');
    const overnight = describeWindow(
      { starts_at: '2026-12-13T04:00:00Z', ends_at: '2026-12-13T07:00:00Z' },
      languageOf('en'),
      'Eastern Time',
    );
    expect(space(overnight.to)).toBe('Sunday, December 13, 2:00 AM Eastern Time');
  });
});

describe('the EULA', () => {
  it('asks again only when the current version has no record', () => {
    expect(needsToAgree([])).toBe(true);
    expect(needsToAgree(['2026-01-01'])).toBe(true);
    expect(needsToAgree([EULA_VERSION])).toBe(false);
  });
});
