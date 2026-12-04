import { expect, test } from 'vite-plus/test';
import {
  instantOf,
  timeInterval,
  timeTickFormat,
  timeTicks,
  timeTicksOf,
  wallTime,
} from '../../charts/time-ticks.js';

const at = (/** @type {string} */ iso) => Date.parse(iso);
const iso = (/** @type {ReadonlyArray<number>} */ instants) =>
  instants.map((instant) => new Date(instant).toISOString());
const NEW_YORK = 'America/New_York';

test('the interval is the shortest that makes no more parts than asked', () => {
  // Five minutes in 5 parts: one minute each.
  expect(timeInterval(0, 300_000, 5)).toEqual({ unit: 'minute', step: 1 });
  // Five minutes in 4 parts: one minute would make 5, so five minutes.
  expect(timeInterval(0, 300_000, 4)).toEqual({ unit: 'minute', step: 5 });
  // Fifteen minutes in 6 parts: 15 / 5 = 3.
  expect(timeInterval(0, 900_000, 6)).toEqual({ unit: 'minute', step: 5 });
  // Ninety seconds in 6 parts: 90 / 15 = 6.
  expect(timeInterval(0, 90_000, 6)).toEqual({ unit: 'second', step: 15 });
  // Two days in 6 parts: 48 h / 12 h = 4, and 48 / 6 = 8 is too many.
  expect(timeInterval(0, 2 * 86_400_000, 6)).toEqual({ unit: 'hour', step: 12 });
  // Thirty days in 5 parts: 30 / 7 = 4.3.
  expect(timeInterval(0, 30 * 86_400_000, 5)).toEqual({ unit: 'day', step: 7 });
  // A hundred years in 5 parts: 20 a part, a step of 2 × 10.
  expect(timeInterval(0, 100 * 365 * 86_400_000, 5)).toEqual({ unit: 'year', step: 20 });
});

test('the wall clock of a zone, and the instant it shows a reading at', () => {
  // New York is five hours behind UTC in January and four in July.
  expect(wallTime(at('2026-01-15T12:00:00Z'), NEW_YORK)).toBe(at('2026-01-15T07:00:00Z'));
  expect(wallTime(at('2026-07-15T12:00:00Z'), NEW_YORK)).toBe(at('2026-07-15T08:00:00Z'));
  expect(instantOf(at('2026-01-15T07:00:00Z'), NEW_YORK)).toBe(at('2026-01-15T12:00:00Z'));
  expect(instantOf(at('2026-07-15T08:00:00Z'), NEW_YORK)).toBe(at('2026-07-15T12:00:00Z'));
  // 2026-11-01 01:30 is shown twice, at 05:30Z (daylight time) and 06:30Z: the first.
  expect(instantOf(at('2026-11-01T01:30:00Z'), NEW_YORK)).toBe(at('2026-11-01T05:30:00Z'));
  // 05:00 on the day the clock went forward, after the change: four hours behind.
  expect(instantOf(at('2026-03-08T05:00:00Z'), NEW_YORK)).toBe(at('2026-03-08T09:00:00Z'));
});

test('ticks of the clock fall on its minutes', () => {
  // A five-minute window from 12:00:30: the whole minutes inside it.
  expect(iso(timeTicks(at('2026-05-01T12:00:30Z'), at('2026-05-01T12:05:30Z'), 5, 'UTC'))).toEqual([
    '2026-05-01T12:01:00.000Z',
    '2026-05-01T12:02:00.000Z',
    '2026-05-01T12:03:00.000Z',
    '2026-05-01T12:04:00.000Z',
    '2026-05-01T12:05:00.000Z',
  ]);
  // A start within a second is not rounded down onto a tick before it.
  expect(
    iso(timeTicks(at('2026-05-01T12:00:00.500Z'), at('2026-05-01T12:00:02.500Z'), 2, 'UTC')),
  ).toEqual(['2026-05-01T12:00:01.000Z', '2026-05-01T12:00:02.000Z']);
});

test('half hours are those of the zone, not of UTC', () => {
  // Kathmandu is 5 h 45 min ahead: its half hours are at :15 and :45 UTC.
  expect(
    iso(
      timeTicksOf(
        at('2026-05-01T00:00:00Z'),
        at('2026-05-01T01:00:00Z'),
        { unit: 'minute', step: 30 },
        'Asia/Kathmandu',
      ),
    ),
  ).toEqual(['2026-05-01T00:15:00.000Z', '2026-05-01T00:45:00.000Z']);
});

test('midnights follow the zone through a day of 23 hours', () => {
  // New York's clock goes forward on 2026-03-08: midnight is 05:00Z before and 04:00Z after.
  expect(
    iso(
      timeTicksOf(
        at('2026-03-07T00:00:00Z'),
        at('2026-03-10T00:00:00Z'),
        { unit: 'day', step: 1 },
        NEW_YORK,
      ),
    ),
  ).toEqual(['2026-03-07T05:00:00.000Z', '2026-03-08T05:00:00.000Z', '2026-03-09T04:00:00.000Z']);
});

test('an hour the clock shows twice is two ticks', () => {
  // New York's clock goes back at 06:00Z on 2026-11-01, from 02:00 to 01:00.
  expect(
    iso(
      timeTicksOf(
        at('2026-11-01T04:00:00Z'),
        at('2026-11-01T08:00:00Z'),
        { unit: 'hour', step: 1 },
        NEW_YORK,
      ),
    ),
  ).toEqual([
    '2026-11-01T04:00:00.000Z',
    '2026-11-01T05:00:00.000Z',
    '2026-11-01T06:00:00.000Z',
    '2026-11-01T07:00:00.000Z',
    '2026-11-01T08:00:00.000Z',
  ]);
});

test('three-hour ticks stay on the clock after it goes forward', () => {
  // 00:00 is 05:00Z; three hours on the clock shows 04:00, so the next tick is 06:00, 10:00Z.
  expect(
    iso(
      timeTicksOf(
        at('2026-03-08T05:00:00Z'),
        at('2026-03-08T14:00:00Z'),
        { unit: 'hour', step: 3 },
        NEW_YORK,
      ),
    ),
  ).toEqual(['2026-03-08T05:00:00.000Z', '2026-03-08T10:00:00.000Z', '2026-03-08T13:00:00.000Z']);
});

test('weeks start on a Monday, months on the first, years in January', () => {
  // 2026-05-04, 11 and 18 are Mondays.
  expect(
    iso(
      timeTicksOf(
        at('2026-05-01T00:00:00Z'),
        at('2026-05-20T00:00:00Z'),
        { unit: 'day', step: 7 },
        'UTC',
      ),
    ),
  ).toEqual(['2026-05-04T00:00:00.000Z', '2026-05-11T00:00:00.000Z', '2026-05-18T00:00:00.000Z']);
  // Quarters, across a year's end.
  expect(
    iso(
      timeTicksOf(
        at('2026-08-15T00:00:00Z'),
        at('2027-04-15T00:00:00Z'),
        { unit: 'month', step: 3 },
        'UTC',
      ),
    ),
  ).toEqual(['2026-10-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z', '2027-04-01T00:00:00.000Z']);
  expect(
    iso(
      timeTicksOf(
        at('2019-06-01T00:00:00Z'),
        at('2026-06-01T00:00:00Z'),
        { unit: 'year', step: 2 },
        'UTC',
      ),
    ),
  ).toEqual([
    '2020-01-01T00:00:00.000Z',
    '2022-01-01T00:00:00.000Z',
    '2024-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z',
  ]);
});

test('a reversed or an empty span has no ticks to give', () => {
  expect(timeTicksOf(10, 0, { unit: 'second', step: 1 }, 'UTC')).toEqual([]);
  expect(timeTicksOf(0, 10, { unit: 'second', step: 0 }, 'UTC')).toEqual([]);
  expect(timeTicks(Number.NaN, 10, 5, 'UTC')).toEqual([]);
});

test('a tick is labelled with the fields its unit distinguishes', () => {
  const instant = at('2026-03-08T17:05:09Z');
  expect(timeTickFormat('minute', 'UTC', 'en-US')(instant)).toBe('5:05 PM');
  expect(timeTickFormat('second', 'UTC', 'en-US')(instant)).toBe('5:05:09 PM');
  expect(timeTickFormat('minute', NEW_YORK, 'en-US')(instant)).toBe('1:05 PM');
  expect(timeTickFormat('day', 'UTC', 'en-US')(instant)).toBe('Mar 8');
  expect(timeTickFormat('month', 'UTC', 'en-US')(instant)).toBe('Mar 2026');
  expect(timeTickFormat('year', 'UTC', 'en-US')(instant)).toBe('2026');
});
