/**
 * Scheduled maintenance, as the Service Level Agreement (section 4) describes it: routine work on
 * Sundays from 1:00 to 4:00 AM Eastern Time, announced at least 48 hours ahead. Admins schedule a
 * window in All accounts (src/cloud/MaintenancePanel.tsx); everyone signed in sees a notice before
 * and during it (src/cloud/MaintenanceNotice.tsx), and account leads and managers get an email
 * (worker/maintenance.js).
 */

/** Florida's time, which the SLA calls Eastern Time (EST or EDT). */
export const MAINTENANCE_ZONE = 'America/New_York';
/** The notice the SLA promises before scheduled maintenance. */
export const NOTICE_HOURS = 48;
/** The routine window: Sunday, 1:00 to 4:00 AM Eastern Time. */
export const ROUTINE = { weekday: 0, from: '01:00', to: '04:00' } as const;
/** The notice shows from this many days before a window. */
export const SHOW_DAYS_BEFORE = 7;
const HOUR = 3600_000;

export interface MaintenanceWindow {
  id: string;
  starts_at: string;
  ends_at: string;
}

/** A wall-clock date and time in Eastern Time, as the date and time boxes hold them. */
export interface EasternTime {
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, 24-hour */
  time: string;
}

/** The Eastern Time date and time of an instant. */
export function toEastern(at: Date): EasternTime & { weekday: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: MAINTENANCE_ZONE,
    hourCycle: 'h23',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}`, weekday };
}

/** How far Eastern Time is from UTC at an instant, in minutes (-300 in winter, -240 in summer). */
function easternOffset(at: number): number {
  const e = toEastern(new Date(at));
  const [y, m, d] = e.date.split('-').map(Number);
  const [h, min] = e.time.split(':').map(Number);
  return Math.round((Date.UTC(y, m - 1, d, h, min) - Math.floor(at / 60000) * 60000) / 60000);
}

/** The instant an Eastern Time date and time names, or null when the boxes don't hold one. */
export function fromEastern({ date, time }: EasternTime): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const wall = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  // Twice, because the offset can differ on either side of the clocks changing.
  let at = wall - easternOffset(wall) * 60000;
  at = wall - easternOffset(at) * 60000;
  return Number.isNaN(at) ? null : new Date(at);
}

/** Adds days to a YYYY-MM-DD date. */
const addDays = (date: string, days: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/** The first routine window (Sunday 1:00 to 4:00 AM Eastern) that still gives 48 hours' notice. */
export function nextRoutineWindow(now: Date): { starts: EasternTime; ends: EasternTime } {
  const today = toEastern(now);
  let date = addDays(today.date, (7 + ROUTINE.weekday - today.weekday) % 7);
  for (;;) {
    const starts = fromEastern({ date, time: ROUTINE.from })!;
    if (starts.getTime() - now.getTime() >= NOTICE_HOURS * HOUR)
      return { starts: { date, time: ROUTINE.from }, ends: { date, time: ROUTINE.to } };
    date = addDays(date, 7);
  }
}

/** Why a window can't be scheduled, or what the admin should know before scheduling it. */
export type WindowCheck =
  | { ok: false; problem: 'incomplete' | 'past' | 'endsFirst' | 'tooLong' }
  | { ok: true; shortNotice: boolean; outsideRoutine: boolean; starts: Date; ends: Date };

/**
 * Checks a window typed in Eastern Time. The end time is on the start's day, or the next day when it
 * is earlier (11 PM to 2 AM). Short notice and times outside the routine window are allowed, as the
 * SLA allows them when needed, but the admin is told.
 */
export function checkWindow(start: EasternTime, endTime: string, now: Date): WindowCheck {
  const starts = fromEastern(start);
  let ends = fromEastern({ date: start.date, time: endTime });
  if (!starts || !ends) return { ok: false, problem: 'incomplete' };
  if (ends.getTime() === starts.getTime()) return { ok: false, problem: 'endsFirst' };
  if (ends < starts) ends = fromEastern({ date: addDays(start.date, 1), time: endTime })!;
  if (starts <= now) return { ok: false, problem: 'past' };
  if (ends.getTime() - starts.getTime() > 24 * HOUR) return { ok: false, problem: 'tooLong' };
  const e = toEastern(starts);
  const outsideRoutine =
    e.weekday !== ROUTINE.weekday ||
    start.time < ROUTINE.from ||
    toEastern(ends).date !== start.date ||
    endTime > ROUTINE.to;
  return {
    ok: true,
    shortNotice: starts.getTime() - now.getTime() < NOTICE_HOURS * HOUR,
    outsideRoutine,
    starts,
    ends,
  };
}

/** The window the notice is about: under way now, or the next one within the week. */
export function noticeFor(
  windows: readonly MaintenanceWindow[],
  now: Date,
): { window: MaintenanceWindow; now: boolean } | null {
  const t = now.getTime();
  const next = [...windows]
    .filter((w) => Date.parse(w.ends_at) > t && Date.parse(w.starts_at) - t <= SHOW_DAYS_BEFORE * 24 * HOUR)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
  return next ? { window: next, now: Date.parse(next.starts_at) <= t } : null;
}

/** What dates need from a language (src/i18n/languages.ts): its locale, and names browsers lack. */
export interface DateWords {
  locale: string;
  months?: readonly string[];
  weekdays?: readonly string[];
}

/**
 * A window's day and times in a language, in Eastern Time, for the notice and the email: "Sunday,
 * December 13", "1:00 AM" and "4:00 AM Eastern Time". `zone` is the language's own words for
 * Eastern Time (the SLA's name for it), not the browser's, which has none for Haitian Creole.
 */
export function describeWindow(w: Pick<MaintenanceWindow, 'starts_at' | 'ends_at'>, lang: DateWords, zone: string) {
  const timeZone = MAINTENANCE_ZONE;
  const starts = new Date(w.starts_at);
  const ends = new Date(w.ends_at);
  const dayOf = (at: Date) => {
    const e = toEastern(at);
    const month = Number(e.date.slice(5, 7)) - 1;
    return new Intl.DateTimeFormat(lang.locale, { timeZone, weekday: 'long', month: 'long', day: 'numeric' })
      .formatToParts(at)
      .map((p) =>
        p.type === 'month' && lang.months
          ? lang.months[month]
          : p.type === 'weekday' && lang.weekdays
            ? lang.weekdays[e.weekday]
            : p.value,
      )
      .join('');
  };
  const time = new Intl.DateTimeFormat(lang.locale, { timeZone, hour: 'numeric', minute: '2-digit' });
  const sameDay = toEastern(starts).date === toEastern(ends).date;
  const to = `${time.format(ends)} ${zone}`;
  return { day: dayOf(starts), from: time.format(starts), to: sameDay ? to : `${dayOf(ends)}, ${to}` };
}
