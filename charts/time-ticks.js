// Ticks for time, on the boundaries a person reading a clock or a calendar
// expects (the minute, the quarter hour, midnight, the first of the month) in a
// given time zone. The zone's rules come from Temporal, so a day of 23 or 25
// hours has its ticks where its wall clock has them. Temporal is asked only for
// ticks, never as the module loads, so that a browser without it goes without
// the axes of time and not without the rest of the library.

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

/** The first day of 1970, from which days of a longer step are counted. */
const EPOCH = '1970-01-01';

/**
 * The zone's reading of `instant`, at its whole millisecond or the next; an
 * undefined zone is the browser's own.
 *
 * @param {number} instant
 * @param {string | undefined} timeZone
 */
function zoned(instant, timeZone) {
  return Temporal.Instant.fromEpochMilliseconds(Math.ceil(instant)).toZonedDateTimeISO(
    timeZone ?? Temporal.Now.timeZoneId(),
  );
}

/**
 * The ticks of a unit of the clock: seconds, minutes and hours. Each is a step
 * of elapsed time after the one before it, so an hour shown twice is two ticks;
 * where the clock changed by less than a step, it moves on to the next reading
 * the step divides.
 *
 * @param {number} from
 * @param {number} to
 * @param {'second' | 'minute' | 'hour'} unit
 * @param {number} step
 * @param {string | undefined} timeZone
 */
function clockTicks(from, to, unit, step, timeZone) {
  /** @type {Array<number>} */
  const out = [];
  /** @type {Temporal.RoundingOptions<Temporal.TimeUnit>} */
  const options = {
    smallestUnit: unit,
    roundingIncrement: step,
    roundingMode: 'ceil',
  };
  let tick = zoned(from, timeZone).round(options);
  while (tick.epochMilliseconds <= to) {
    out.push(tick.epochMilliseconds);
    const next = tick.add({ [`${unit}s`]: step }).round(options);
    if (Temporal.ZonedDateTime.compare(next, tick) <= 0) {
      break;
    }
    tick = next;
  }
  return out;
}

/**
 * The ticks of a unit of the calendar: the start of a day, of a month, of a
 * year. A day starts at midnight, or where the clock skips midnight, when the
 * clock starts it.
 *
 * @param {number} from
 * @param {number} to
 * @param {TimeInterval} interval
 * @param {string} [timeZone]
 */
function calendarTicks(from, to, interval, timeZone) {
  /** @type {Array<number>} */
  const out = [];
  const start = zoned(from, timeZone);
  const zone = start.timeZoneId;
  const date = start.toPlainDate();
  const { unit, step } = interval;
  // The first candidate is at or before `from`; the candidates after it are a step apart.
  /** @type {Temporal.PlainDate} */
  let first;
  if (unit === 'year') {
    first = date.with({ year: Math.floor(date.year / step) * step, month: 1, day: 1 });
  } else if (unit === 'month') {
    first = date.with({ month: Math.floor((date.month - 1) / step) * step + 1, day: 1 });
  } else if (step === 7) {
    // Weeks start on a Monday.
    first = date.subtract({ days: date.dayOfWeek - 1 });
  } else {
    const days = date.since(EPOCH).days;
    first = date.subtract({ days: days - Math.floor(days / step) * step });
  }
  for (let index = 0; ; index += 1) {
    const instant = first
      .add({ [`${unit}s`]: index * step })
      .toZonedDateTime(zone).epochMilliseconds;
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
    return clockTicks(from, to, unit, step, timeZone);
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
