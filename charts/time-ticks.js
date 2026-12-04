// Ticks for time, on the boundaries a person reading a clock or a calendar
// expects (the minute, the quarter hour, midnight, the first of the month) in a
// given time zone. The zone's rules come from Intl, so a day of 23 or 25 hours
// has its ticks where its wall clock has them.

/** @typedef {'second' | 'minute' | 'hour' | 'day' | 'month' | 'year'} TimeUnit */

/**
 * @typedef {object} TimeInterval
 * @property {TimeUnit} unit
 * @property {number} step
 */

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * The length of one of each unit in milliseconds; a month and a year by their
 * usual lengths.
 *
 * @type {Record<TimeUnit, number>}
 */
const LENGTH = {
  second: SECOND,
  minute: MINUTE,
  hour: HOUR,
  day: DAY,
  month: 30 * DAY,
  year: 365 * DAY,
};

/** @type {ReadonlyArray<TimeInterval>} */
const INTERVALS = [
  { unit: 'second', step: 1 },
  { unit: 'second', step: 5 },
  { unit: 'second', step: 15 },
  { unit: 'second', step: 30 },
  { unit: 'minute', step: 1 },
  { unit: 'minute', step: 5 },
  { unit: 'minute', step: 15 },
  { unit: 'minute', step: 30 },
  { unit: 'hour', step: 1 },
  { unit: 'hour', step: 3 },
  { unit: 'hour', step: 6 },
  { unit: 'hour', step: 12 },
  { unit: 'day', step: 1 },
  { unit: 'day', step: 2 },
  { unit: 'day', step: 7 },
  { unit: 'month', step: 1 },
  { unit: 'month', step: 3 },
  { unit: 'month', step: 6 },
  { unit: 'year', step: 1 },
];

/**
 * The shortest interval that divides `from`..`to` into at most `count` parts.
 *
 * @param {number} from
 * @param {number} to
 * @param {number} count
 * @returns {TimeInterval}
 */
export function timeInterval(from, to, count) {
  const span = Math.abs(to - from);
  const parts = Math.max(1, count);
  for (const interval of INTERVALS) {
    if (span / (LENGTH[interval.unit] * interval.step) <= parts) {
      return interval;
    }
  }
  // Longer than `count` years: a step of 1, 2 or 5 times a power of ten years.
  const raw = span / LENGTH.year / parts;
  const power = 10 ** Math.floor(Math.log10(raw));
  const error = raw / power;
  return { unit: 'year', step: (error > 5 ? 10 : error > 2 ? 5 : error > 1 ? 2 : 1) * power };
}

/** @type {Map<string, Intl.DateTimeFormat>} */
const formats = new Map();

/**
 * The zone's clock reader; an undefined zone is the browser's own.
 *
 * @param {string | undefined} timeZone
 */
function clock(timeZone) {
  const key = timeZone ?? '';
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      ...(timeZone === undefined ? {} : { timeZone }),
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formats.set(key, format);
  }
  return format;
}

/**
 * What the zone's wall clock and calendar show at `instant`, as the epoch
 * milliseconds of the same reading in UTC: arithmetic on it is arithmetic on
 * the wall clock.
 *
 * @param {number} instant
 * @param {string | undefined} timeZone
 */
export function wallTime(instant, timeZone) {
  /** @type {Partial<Record<Intl.DateTimeFormatPartTypes, number>>} */
  const fields = {};
  for (const part of clock(timeZone).formatToParts(instant)) {
    fields[part.type] = Number(part.value);
  }
  return Date.UTC(
    fields.year ?? 1970,
    (fields.month ?? 1) - 1,
    fields.day ?? 1,
    fields.hour ?? 0,
    fields.minute ?? 0,
    fields.second ?? 0,
  );
}

/**
 * The zone's offset from UTC at `instant`, in milliseconds, east positive.
 *
 * @param {number} instant
 * @param {string | undefined} timeZone
 */
function offset(instant, timeZone) {
  return wallTime(instant, timeZone) - Math.floor(instant / SECOND) * SECOND;
}

/**
 * The instant at which the zone's wall clock shows `wall`: the first, where a
 * clock set back shows it twice, and the instant the clock jumps to, where a
 * clock set forward skips it.
 *
 * @param {number} wall
 * @param {string | undefined} timeZone
 */
export function instantOf(wall, timeZone) {
  const guess = wall - offset(wall, timeZone);
  const corrected = wall - offset(guess, timeZone);
  if (corrected === guess) {
    return guess;
  }
  // The two offsets differ, so a change of the clock lies between: the earlier
  // reading that shows `wall` is the first of two, and where neither shows it
  // the clock skipped it.
  const earlier = Math.min(guess, corrected);
  const later = Math.max(guess, corrected);
  if (wallTime(earlier, timeZone) === wall) {
    return earlier;
  }
  return later;
}

/**
 * The ticks of a unit that is a fixed length of the clock: seconds, minutes
 * and hours.
 *
 * @param {number} from
 * @param {number} to
 * @param {number} length
 * @param {string | undefined} timeZone
 */
function clockTicks(from, to, length, timeZone) {
  /** @type {Array<number>} */
  const out = [];
  /** @param {number} wall */
  const aligned = (wall) => Math.ceil(wall / length) * length;
  let instant = instantOf(aligned(wallTime(from, timeZone)), timeZone);
  // A sub-second `from` reads as its whole second, so the first aligned instant may precede it.
  while (instant < from) {
    instant += length;
  }
  while (instant <= to) {
    out.push(instant);
    // Step by elapsed time, so an hour shown twice is two ticks; where the
    // clock changed by less than a step, move on to the next reading the step
    // divides.
    let next = instant + length;
    const wall = wallTime(next, timeZone);
    if (wall % length !== 0) {
      next = instantOf(aligned(wall), timeZone);
    }
    if (next <= instant) {
      break;
    }
    instant = next;
  }
  return out;
}

/**
 * The ticks of a unit of the calendar: midnights, firsts of the month, firsts
 * of the year.
 *
 * @param {number} from
 * @param {number} to
 * @param {TimeInterval} interval
 * @param {string} [timeZone]
 */
function calendarTicks(from, to, interval, timeZone) {
  /** @type {Array<number>} */
  const out = [];
  const start = new Date(wallTime(from, timeZone));
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth();
  const { unit, step } = interval;
  // The first candidate is at or before `from`; the candidates after it are a step apart.
  /** @type {(index: number) => number} */
  let wallOf;
  if (unit === 'year') {
    const first = Math.floor(year / step) * step;
    wallOf = (index) => Date.UTC(first + index * step, 0, 1);
  } else if (unit === 'month') {
    const first = Math.floor(month / step) * step;
    wallOf = (index) => Date.UTC(year, first + index * step, 1);
  } else {
    const day = Math.floor(start.getTime() / DAY);
    // Weeks start on a Monday: day 4 of the epoch, a Thursday, is the first one.
    const first = step === 7 ? day - ((((day - 4) % 7) + 7) % 7) : Math.floor(day / step) * step;
    wallOf = (index) => (first + index * step) * DAY;
  }
  for (let index = 0; ; index += 1) {
    const instant = instantOf(wallOf(index), timeZone);
    if (instant > to) {
      break;
    }
    if (instant >= from && instant !== out.at(-1)) {
      out.push(instant);
    }
  }
  return out;
}

/**
 * The instants of `interval` inside `from`..`to` in the zone, ascending.
 *
 * @param {number} from
 * @param {number} to
 * @param {TimeInterval} interval
 * @param {string} [timeZone]
 * @returns {Array<number>}
 */
export function timeTicksOf(from, to, interval, timeZone) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) {
    return [];
  }
  if (!(interval.step > 0)) {
    return [];
  }
  const { unit, step } = interval;
  if (unit === 'second' || unit === 'minute' || unit === 'hour') {
    return clockTicks(from, to, LENGTH[unit] * step, timeZone);
  }
  return calendarTicks(from, to, interval, timeZone);
}

/**
 * At most about `count` + 1 ticks inside `from`..`to`, on the zone's own
 * boundaries.
 *
 * @param {number} from
 * @param {number} to
 * @param {number} count
 * @param {string} [timeZone]
 * @returns {Array<number>}
 */
export function timeTicks(from, to, count, timeZone) {
  if (to < from) {
    return timeTicks(to, from, count, timeZone);
  }
  return timeTicksOf(from, to, timeInterval(from, to, count), timeZone);
}

/** @type {Record<TimeUnit, Intl.DateTimeFormatOptions>} */
const FIELDS = {
  second: { hour: 'numeric', minute: '2-digit', second: '2-digit' },
  minute: { hour: 'numeric', minute: '2-digit' },
  hour: { hour: 'numeric', minute: '2-digit' },
  day: { month: 'short', day: 'numeric' },
  month: { month: 'short', year: 'numeric' },
  year: { year: 'numeric' },
};

/**
 * A label for a tick of `unit` in the zone and the locale, with the fields the
 * unit distinguishes: the time of day for a tick of the clock, the date for one
 * of the calendar.
 *
 * @param {TimeUnit} unit
 * @param {string} [timeZone]
 * @param {string} [locale]
 * @returns {(instant: number) => string}
 */
export function timeTickFormat(unit, timeZone, locale) {
  const format = new Intl.DateTimeFormat(locale, {
    ...FIELDS[unit],
    ...(timeZone === undefined ? {} : { timeZone }),
  });
  return (instant) => format.format(instant);
}
