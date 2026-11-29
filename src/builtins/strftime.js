// L75-strftime: the builtins strftime(fmt), todate and todateiso8601, broken-down time formatted in UTC. Its row
// is in DESIGN.md "Leaves". Written from the behaviour of the jq-1.8.2 binary on Linux (the C locale, UTC) and
// from DESIGN.md "Time (L74 to L76)" and "The platform".
//
//   strftime(fmt)  a number of seconds since the epoch, or a broken-down time, formatted with fmt. A number goes
//                  through gmtime (the whole seconds truncated toward zero, the fraction `x - floor(x)` added to
//                  the seconds); an array is normalised first (missing fields 0, each truncated toward zero and
//                  cut to a 32-bit int, the year through year - 1900; out-of-range fields carry over, the
//                  weekday and day of the year recomputed), so [2024, 12, 1] is 2025-01-01 and [2024, 2, 15] is
//                  a Friday even when the array says Sunday. Anything but a number or an array, or an array with
//                  a non-number or NaN element, raises `strftime/1 requires parsed datetime inputs`; a number
//                  whose year less 1900 does not fit a 32-bit int, NaN or an infinity raises
//                  `error converting number of seconds since epoch to datetime`. A format that is no string
//                  raises `strftime/1 requires a string format`. The format writes the C99 conversions plus
//                  `%s` (seconds since the epoch, exact); `%Z` writes `GMT`, `%z` writes `+0000`, an unknown
//                  conversion is written literally (`%Q` stays `%Q`), a trailing `%` is written as `%`, and the
//                  format stops at a NUL. The output holds at most `length(format) + 99` characters, else it
//                  raises `strftime/1: unknown system failure`.
//   todate         `strftime("%Y-%m-%dT%H:%M:%SZ")`.
//   todateiso8601  the same format: jq-1.8.2 writes no fractional seconds for either (1425599507.25 gives
//                  "2015-03-05T23:51:47Z" for both), and both take a number or an array and raise strftime's
//                  messages.
//
// Where this parts from jq.test (which is newer than jq 1.8.2): jq.test expects `strftime("%c" * 10)` to raise
// `strftime/1: result too long`, but jq 1.8.2 raises `strftime/1: unknown system failure`, as DESIGN.md says.
// The garbage band near year 2147485547 (totals around 6.7768e16), where glibc's gmtime wraps to a garbage year,
// is past the design's subset (years 1000 to 9999, epochs within +/-2^53) and is not reproduced: exact
// arithmetic answers there instead. glibc's extensions (`%k %l %P %+`, flags, widths) are out of scope by the
// design and are written literally. Years print through a 32-bit int (`%Y` of year 2147485547 is -2147481749),
// `%C` is the floor of the year over 100 and unpadded, `%y` is the year less 1900 modulo 100, and `%G`/`%g`/
// `%V` are the ISO-8601 week year, its last two digits, and its week number.

import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';

const INT_MAX = 2147483647;
const INT_MIN = -2147483648;

/** A double cut to a 32-bit int: saturating at the bounds, toward zero. NaN must be rejected before calling. */
function toInt(d) {
  if (d > INT_MAX) return INT_MAX;
  if (d < INT_MIN) return INT_MIN;
  return Math.trunc(d);
}

const floorDiv = (a, b) => (a >= 0n ? a / b : -((b - 1n - a) / b));

// Days from 1970-01-01 to day `d` of month `m` (0-11) of `year` (any integer year), exact. Howard Hinnant's
// days-from-civil: the era is 400 years, the month is counted from March, and the day of the year falls out.
function daysFromCivil(year, m, d) {
  const y = BigInt(year) - (m <= 1 ? 1n : 0n);
  const era = (y >= 0n ? y : y - 399n) / 400n;
  const yoe = y - era * 400n;
  const mp = BigInt((m + 10) % 12);
  const doy = (153n * mp + 2n) / 5n + BigInt(d) - 1n;
  const doe = yoe * 365n + yoe / 4n - yoe / 100n + doy;
  return era * 146097n + doe - 719468n;
}

// The civil date `days` after 1970-01-01, with the weekday (0 = Sunday) and the day of the year (0-based).
function civilFromDays(days) {
  const z = days + 719468n;
  const era = (z >= 0n ? z : z - 146096n) / 146097n;
  const doe = z - era * 146097n;
  const yoe = (doe - doe / 1460n + doe / 36524n - doe / 146096n) / 365n;
  const y = yoe + era * 400n;
  const doy = doe - (365n * yoe + yoe / 4n - yoe / 100n);
  const mp = (5n * doy + 2n) / 153n;
  const d = Number(doy - (153n * mp + 2n) / 5n + 1n);
  const m = Number(mp < 10n ? mp + 3n : mp - 9n);
  const year = Number(y + (m <= 2 ? 1n : 0n));
  // `doy` counts from March 1st of the March-year; the day of the year counts from January 1st.
  return { year, mon: m - 1, mday: d, yday: Number(days - daysFromCivil(year, 0, 1)), wday: Number(((days + 4n) % 7n + 7n) % 7n) };
}

/** The exact second (a BigInt) the int fields name, whole years of months carried first, with `sec` seconds. */
function secondsOf(tmYear, mon, mday, hour, min, sec) {
  const years = Math.floor(mon / 12);
  const days = daysFromCivil(1900 + tmYear + years, mon - 12 * years, mday);
  return days * 86400n + BigInt(hour) * 3600n + BigInt(min) * 60n + BigInt(sec);
}

// The seconds gmtime can break down: the years whose value less 1900 fits a 32-bit int.
const FIRST = secondsOf(INT_MIN, 0, 1, 0, 0, 0);
const LAST = secondsOf(INT_MAX, 11, 31, 23, 59, 59);

/** The broken-down time of the whole seconds `t` (a BigInt), with the seconds field `sec` (a double). */
function breakDown(t, sec) {
  const days = floorDiv(t, 86400n);
  const clock = Number(t - days * 86400n);
  const date = civilFromDays(days);
  return {
    year: date.year, mon: date.mon, mday: date.mday,
    hour: Math.floor(clock / 3600), min: Math.floor((clock % 3600) / 60), sec,
    wday: date.wday, yday: date.yday,
  };
}

/**
 * The broken-down time and the exact second the input names. A number goes through gmtime (the whole seconds
 * truncated toward zero, the fraction added to the seconds); an array is normalised arithmetically, with no
 * -1/-2 sentinel: [1969, 11, 31, 23, 59, 59] is -1 and answers. The returned `total` is the exact second (a
 * BigInt); the `sec` field of the time keeps the fraction for numbers and is whole for arrays.
 */
function toTm(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      throw new JqError('error converting number of seconds since epoch to datetime');
    }
    const whole = Math.trunc(input);
    if (Math.abs(whole) >= 2 ** 63) {
      throw new JqError('error converting number of seconds since epoch to datetime');
    }
    const t = BigInt(whole);
    if (t < FIRST || t > LAST) {
      throw new JqError('error converting number of seconds since epoch to datetime');
    }
    const clock = Number(t - floorDiv(t, 86400n) * 86400n);
    const tm = breakDown(t, (clock % 60) + (input - Math.floor(input)));
    return { tm, total: t };
  }
  if (Array.isArray(input)) {
    const f = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < Math.min(input.length, 8); i += 1) {
      const d = input[i];
      if (typeof d !== 'number' || Number.isNaN(d)) {
        throw new JqError('strftime/1 requires parsed datetime inputs');
      }
      f[i] = i === 0 ? toInt(Math.trunc(d) - 1900) : toInt(d);
    }
    const total = secondsOf(f[0], f[1], f[2], f[3], f[4], f[5]);
    const tm = breakDown(total, Number(total - floorDiv(total, 86400n) * 86400n) % 60);
    return { tm, total };
  }
  throw new JqError('strftime/1 requires parsed datetime inputs');
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const MONTHS_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad2 = (n) => String(n).padStart(2, '0');
const pad3 = (n) => String(n).padStart(3, '0');
const padSpace = (n) => String(n).padStart(2, ' ');
const floorMod = (a, n) => ((a % n) + n) % n;

// The ISO-8601 week year and week number of the broken-down time: the week is the one holding the Thursday of
// this week, and week 1 is the week holding the first Thursday (January 4th) of its year.
function isoWeek(tm) {
  const days = daysFromCivil(tm.year, tm.mon, tm.mday);
  const wdayIso = Number(((days + 3n) % 7n + 7n) % 7n) + 1;
  const thursday = days + BigInt(4 - wdayIso);
  const isoYear = civilFromDays(thursday).year;
  const week = Number((thursday - daysFromCivil(isoYear, 0, 1)) / 7n) + 1;
  return { year: isoYear, week };
}

function render(tm, total, format) {
  const year = tm.year | 0; // the year through a 32-bit int, as glibc's strftime prints it
  const tmYear = tm.year - 1900;
  const iso = isoWeek(tm);
  const isoYear = iso.year | 0;
  const hour12 = tm.hour % 12 === 0 ? 12 : tm.hour % 12;
  const jan1Wday = floorMod(tm.wday - tm.yday, 7);
  const firstSunday = (7 - jan1Wday) % 7;
  const firstMonday = (8 - jan1Wday) % 7;
  const weekU = tm.yday < firstSunday ? 0 : Math.floor((tm.yday - firstSunday) / 7) + 1;
  const weekW = tm.yday < firstMonday ? 0 : Math.floor((tm.yday - firstMonday) / 7) + 1;
  const H = pad2(tm.hour);
  const M = pad2(tm.min);
  const S = pad2(Math.trunc(tm.sec));
  const Y = String(year);
  const y = pad2(floorMod(tmYear, 100));
  const m = pad2(tm.mon + 1);
  const d = pad2(tm.mday);
  const e = padSpace(tm.mday);
  const conversions = {
    a: WEEKDAYS_ABBR[tm.wday],
    A: WEEKDAYS[tm.wday],
    b: MONTHS_ABBR[tm.mon],
    B: MONTHS[tm.mon],
    c: `${WEEKDAYS_ABBR[tm.wday]} ${MONTHS_ABBR[tm.mon]} ${e} ${H}:${M}:${S} ${Y}`,
    C: String(Math.floor(year / 100)),
    d,
    D: `${m}/${d}/${y}`,
    e,
    F: `${Y}-${m}-${d}`,
    G: String(isoYear),
    g: pad2(floorMod(isoYear, 100)),
    h: MONTHS_ABBR[tm.mon],
    H,
    I: pad2(hour12),
    j: pad3(tm.yday + 1),
    m,
    M,
    n: '\n',
    p: tm.hour < 12 ? 'AM' : 'PM',
    r: `${pad2(hour12)}:${M}:${S} ${tm.hour < 12 ? 'AM' : 'PM'}`,
    R: `${H}:${M}`,
    s: total.toString(),
    S,
    t: '\t',
    T: `${H}:${M}:${S}`,
    u: String(floorMod(tm.wday - 1, 7) + 1),
    U: pad2(weekU),
    V: pad2(iso.week),
    w: String(tm.wday),
    W: pad2(weekW),
    x: `${m}/${d}/${y}`,
    X: `${H}:${M}:${S}`,
    y,
    Y,
    z: '+0000',
    Z: 'GMT',
    '%': '%',
  };
  let out = '';
  for (let i = 0; i < format.length; i += 1) {
    if (format[i] !== '%') {
      out += format[i];
    } else if (i + 1 >= format.length) {
      out += '%';
    } else {
      const ch = format[i + 1];
      out += ch in conversions ? conversions[ch] : `%${ch}`;
      i += 1;
    }
  }
  return out;
}

function formatTime(input, format) {
  const fmt = format.split('\0')[0];
  const { tm, total } = toTm(input);
  const out = render(tm, total, fmt);
  if (out.length > fmt.length + 99) throw new JqError('strftime/1: unknown system failure');
  return out;
}

function* strftime(input, args) {
  for (const format of evaluate(args[0].node, input, args[0].env)) {
    if (typeof format !== 'string') throw new JqError('strftime/1 requires a string format');
    yield formatTime(input, format);
  }
}

function todate(input) {
  return formatTime(input, '%Y-%m-%dT%H:%M:%SZ');
}

defineBuiltin({ name: 'strftime', arity: 1, gen: strftime });
defineBuiltin({ name: 'todate', arity: 0, fn: todate });
defineBuiltin({ name: 'todateiso8601', arity: 0, fn: todate });
