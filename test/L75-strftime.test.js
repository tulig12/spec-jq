// L75-strftime: strftime(fmt), todate and todateiso8601, broken-down time formatted in UTC. Checked against
// the jq-1.8.2 binary (the C locale, UTC) and DESIGN.md "Time (L74 to L76)".

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);
const ALL = '%a %A %b %B %c %C %d %D %e %F %G %g %h %H %I %j %m %M %n %p %r %R %s %S %t %T %u %U %V %w %W %x %X %y %Y %z %Z %%';

test('strftime on a number writes every C99 conversion plus %s', () => {
  assert.deepEqual(run(`strftime("${ALL}")`, 1425599507), [
    'Thu Thursday Mar March Thu Mar  5 23:51:47 2015 20 05 03/05/15  5 2015-03-05 2015 15 Mar 23 11 064 03 51 '
    + '\n PM 11:51:47 PM 23:51 1425599507 47 \t 23:51:47 4 09 10 4 09 03/05/15 23:51:47 15 2015 +0000 GMT %',
  ]);
  assert.deepEqual(run('strftime("%A, %B %d, %Y")', 1435677542.822351), ['Tuesday, June 30, 2015']);
  assert.deepEqual(run('strftime("%Y-%m-%dT%H:%M:%SZ")', 1425599507), ['2015-03-05T23:51:47Z']);
  assert.deepEqual(run('strftime("[%c][%x][%X][%r][%p][%I]")', 0), ['[Thu Jan  1 00:00:00 1970][01/01/70][00:00:00][12:00:00 AM][AM][12]']);
  assert.deepEqual(run('strftime("%Y-%m-%d")', 951782400), ['2000-02-29']);
  assert.deepEqual(run('strftime("%j %U %W %V %G")', 951782400), ['060 09 09 09 2000']);
});

test('strftime on an array normalises it first', () => {
  assert.deepEqual(run('strftime("%Y-%m-%dT%H:%M:%SZ")', [2015, 2, 5, 23, 51, 47, 4, 63]), ['2015-03-05T23:51:47Z']);
  assert.deepEqual(run('strftime("%Y-%m-%dT%H:%M:%SZ")', [2024, 2, 15]), ['2024-03-15T00:00:00Z']);
  assert.deepEqual(run('strftime("%A %w %j")', [2015, 2, 5, 23, 51, 47, 0, 0]), ['Thursday 4 064']);
  assert.deepEqual(run('strftime("%A %w %j")', [2015, 2, 5]), ['Thursday 4 064']);
  assert.deepEqual(run('strftime("%Y-%m-%d %H:%M:%S %A %j")', [2024]), ['2023-12-31 00:00:00 Sunday 365']);
  assert.deepEqual(run('strftime("%Y-%m-%d %H:%M:%S %A %j")', [2024, 2]), ['2024-02-29 00:00:00 Thursday 060']);
  assert.deepEqual(run('strftime("%Y-%m-%d %H:%M:%S %A %j")', []), ['1899-12-31 00:00:00 Sunday 365']);
  assert.deepEqual(run('strftime("%Y-%m-%dT%H:%M:%SZ")', [2024, 12, 1]), ['2025-01-01T00:00:00Z']);
  assert.deepEqual(run('strftime("%Y-%m-%dT%H:%M:%SZ")', [2024, 0, 0]), ['2023-12-31T00:00:00Z']);
  assert.deepEqual(run('strftime("%Y-%m-%dT%H:%M:%SZ")', [2024, 1, 29, 25, 61, 61]), ['2024-03-01T02:02:01Z']);
  assert.deepEqual(run('strftime("%s|%Y-%m-%d")', [2024, 12, 1]), ['1735689600|2025-01-01']);
  // The -1/-2 instants answer here: strftime has no mktime sentinel.
  assert.deepEqual(run('strftime("%Y-%m-%dT%H:%M:%SZ")', [1969, 11, 31, 23, 59, 59]), ['1969-12-31T23:59:59Z']);
  assert.deepEqual(run('strftime("%Y-%m-%dT%H:%M:%SZ")', [1969, 11, 31, 23, 59, 58]), ['1969-12-31T23:59:58Z']);
  assert.deepEqual(run('strftime("%s")', [1969, 11, 31, 23, 59, 59]), ['-1']);
  // Fractional seconds in an array are truncated toward zero.
  assert.deepEqual(run('strftime("%S|%s")', [2015, 2, 5, 23, 51, 47.9]), ['47|1425599507']);
  assert.deepEqual(run('strftime("%S|%s")', [2015, 2, 5, 23, 51, -0.5]), ['00|1425599460']);
  assert.deepEqual(run('strftime("%H:%M:%S|%s")', [2015, 2, 5, 23, 51, 60.5]), ['23:52:00|1425599520']);
  // The year prints through a 32-bit int; %C is the floor of the year over 100, %y the year less 1900 mod 100.
  assert.deepEqual(run('strftime("%Y|%C|%y")', [999, 0, 1]), ['999|9|99']);
  assert.deepEqual(run('strftime("%Y|%C|%y")', [1001, 0, 1]), ['1001|10|01']);
  assert.deepEqual(run('strftime("%Y|%C|%y|%G|%g|%V")', [2147485547, 0, 1]), ['-2147481749|-21474818|47|-2147481749|51|01']);
});

test('ISO weeks, %U and %W', () => {
  const weeks = (epoch, fmt) => run(`strftime("${fmt}")`, epoch)[0];
  assert.equal(weeks(1420070400, '%Y %G %g %V %u'), '2015 2015 15 01 4');
  assert.equal(weeks(1451606400, '%Y %G %g %V %u'), '2016 2015 15 53 5');
  assert.equal(weeks(1483228800, '%Y %G %g %V %u'), '2017 2016 16 52 7');
  assert.equal(weeks(1577836800, '%Y %G %g %V %u'), '2020 2020 20 01 3');
  assert.equal(weeks(1609459200, '%Y %G %g %V %u'), '2021 2020 20 53 5');
  assert.equal(weeks(1577577600, '%G %g %V %u'), '2019 19 52 7'); // 2019-12-29, Sunday
  assert.equal(weeks(1577664000, '%G %g %V %u'), '2020 20 01 1'); // 2019-12-30, Monday
  assert.equal(weeks(1609372800, '%G %g %V %u'), '2020 20 53 4'); // 2020-12-31
  assert.equal(weeks(1104537600, '%G %g %V %u'), '2004 04 53 6'); // 2005-01-01, Saturday
  assert.equal(weeks(946684800, '%G %g %V %u'), '1999 99 52 6'); // 2000-01-01, Saturday
  assert.equal(weeks(1483228800 - 86400, '%G %g %V'), '2016 16 52'); // 2016-12-31
  assert.equal(weeks(0, '%U %W'), '00 00');
  assert.equal(weeks(86400 * 6, '%U %W'), '01 01'); // 1970-01-07, Wednesday
  assert.equal(weeks(1483228800, '%U %W'), '01 00'); // 2017-01-01, Sunday
  assert.equal(weeks(1483315200, '%U %W'), '01 01'); // 2017-01-02, Monday
  assert.equal(weeks(946684800, '%U %W'), '00 00'); // 2000-01-01, Saturday
  assert.equal(weeks(946771200, '%U %W'), '01 00'); // 2000-01-02, Sunday
  assert.equal(weeks(946857600, '%U %W'), '01 01'); // 2000-01-03, Monday
});

test('the 12-hour clock and padding', () => {
  const clock = (h) => run('strftime("%I %p %H")', [2024, 0, 1, h, 0, 0])[0];
  assert.equal(clock(0), '12 AM 00');
  assert.equal(clock(1), '01 AM 01');
  assert.equal(clock(11), '11 AM 11');
  assert.equal(clock(12), '12 PM 12');
  assert.equal(clock(13), '01 PM 13');
  assert.equal(clock(23), '11 PM 23');
  assert.deepEqual(run('strftime("[%d][%e][%m][%H][%M][%S][%j][%U][%W]")', [2024, 0, 5, 0, 0, 0]), ['[05][ 5][01][00][00][00][005][00][01]']);
  assert.deepEqual(run('strftime("[%d][%e][%j]")', [2024, 11, 31, 0, 0, 0]), ['[31][31][366]']);
});

test('strftime errors', () => {
  fails('strftime("%Y")', 'x', 'strftime/1 requires parsed datetime inputs');
  fails('strftime("%Y")', null, 'strftime/1 requires parsed datetime inputs');
  fails('strftime("%Y")', true, 'strftime/1 requires parsed datetime inputs');
  fails('strftime("%Y")', {}, 'strftime/1 requires parsed datetime inputs');
  fails('strftime("%Y")', ['a', 1, 2, 3, 4, 5, 6, 7], 'strftime/1 requires parsed datetime inputs');
  fails('strftime("%Y")', [2024, 'x', 1], 'strftime/1 requires parsed datetime inputs');
  fails('strftime("%Y")', [NaN, 0, 1], 'strftime/1 requires parsed datetime inputs');
  fails('strftime("%Y")', [0, 0, NaN], 'strftime/1 requires parsed datetime inputs');
  fails('strftime([])', 0, 'strftime/1 requires a string format');
  fails('strftime(5)', 0, 'strftime/1 requires a string format');
  fails('strftime(null)', 0, 'strftime/1 requires a string format');
  fails('strftime("%Y")', 1e17, 'error converting number of seconds since epoch to datetime');
  fails('strftime("%Y")', -1e17, 'error converting number of seconds since epoch to datetime');
  fails('strftime("%Y")', 7e16, 'error converting number of seconds since epoch to datetime');
  fails('nan | strftime("%Y")', null, 'error converting number of seconds since epoch to datetime');
  fails('infinite | strftime("%Y")', null, 'error converting number of seconds since epoch to datetime');
  // A number whose year fits answers; the format is checked before the input.
  assert.deepEqual(run('strftime("%Y-%m-%d")', 6.7e16), ['2123147449-12-15']);
  fails('strftime(5)', 'x', 'strftime/1 requires a string format');
  // The output holds at most length(format) + 99: jq 1.8.2 raises "unknown system failure" here, where the
  // newer jq.test expects "result too long".
  fails('strftime("%c" * 5)', 0, 'strftime/1: unknown system failure');
  fails('strftime("%c" * 10)', 0, 'strftime/1: unknown system failure');
  assert.deepEqual(run('strftime("%c" * 4)', 0), ['Thu Jan  1 00:00:00 1970Thu Jan  1 00:00:00 1970Thu Jan  1 00:00:00 1970Thu Jan  1 00:00:00 1970']);
});

test('unknown conversions, stray % and empty formats', () => {
  assert.deepEqual(run('strftime("%Q")', 0), ['%Q']);
  assert.deepEqual(run('strftime("%E")', 0), ['%E']);
  assert.deepEqual(run('strftime("%O")', 0), ['%O']);
  assert.deepEqual(run('strftime("%+")', 0), ['%+']);
  assert.deepEqual(run('strftime("%")', 0), ['%']);
  assert.deepEqual(run('strftime("abc%")', 0), ['abc%']);
  assert.deepEqual(run('strftime("")', 0), ['']);
  assert.deepEqual(run('strftime("hello")', 0), ['hello']);
  assert.deepEqual(run('[strftime("", " %Y ")]', 0), [['', ' 1970 ']]);
  assert.deepEqual(run('strftime("%Y\\u0000ZZ")', 0), ['1970']);
});

test('the format argument is a filter: one output per format value', () => {
  assert.deepEqual(run('[strftime(["%Y","%m"] | .[])]', 0), [['1970', '01']]);
  assert.deepEqual(run('strftime("%Y", "%m")', 0), ['1970', '01']);
  assert.deepEqual(run('[strftime(empty)]', 0), [[]]);
  assert.deepEqual(run('strftime(if . == 0 then "%Y" else "%m" end)', 0), ['1970']);
  fails('strftime(1,2)', 0, 'strftime/1 requires a string format');
});

test('todate and todateiso8601', () => {
  assert.deepEqual(run('todate', 0), ['1970-01-01T00:00:00Z']);
  assert.deepEqual(run('todate', 1425599507), ['2015-03-05T23:51:47Z']);
  assert.deepEqual(run('todate', -1), ['1969-12-31T23:59:59Z']);
  assert.deepEqual(run('todate', 253402300799), ['9999-12-31T23:59:59Z']);
  assert.deepEqual(run('todate', [2015, 2, 5, 23, 51, 47]), ['2015-03-05T23:51:47Z']);
  assert.deepEqual(run('todate', [2024, 2, 15]), ['2024-03-15T00:00:00Z']);
  // Neither writes fractional seconds in jq 1.8.2.
  assert.deepEqual(run('todate', 1425599507.25), ['2015-03-05T23:51:47Z']);
  assert.deepEqual(run('todateiso8601', 1425599507.25), ['2015-03-05T23:51:47Z']);
  assert.deepEqual(run('todateiso8601', 1425599507.5), ['2015-03-05T23:51:47Z']);
  assert.deepEqual(run('todateiso8601', [2015, 2, 5, 23, 51, 47.5]), ['2015-03-05T23:51:47Z']);
  assert.deepEqual(run('todateiso8601', 0), ['1970-01-01T00:00:00Z']);
  assert.deepEqual(run('todateiso8601', -1.5), ['1969-12-31T23:59:59Z']);
  fails('todate', 'x', 'strftime/1 requires parsed datetime inputs');
  fails('todateiso8601', null, 'strftime/1 requires parsed datetime inputs');
  fails('todate', 1e17, 'error converting number of seconds since epoch to datetime');
  fails('todateiso8601', 1e17, 'error converting number of seconds since epoch to datetime');
});

test('%s is exact even past 2^53', () => {
  assert.deepEqual(run('strftime("%s")', 0), ['0']);
  assert.deepEqual(run('strftime("%s")', 1425599507), ['1425599507']);
  assert.deepEqual(run('strftime("%s")', [2015, 2, 5, 23, 51, 47]), ['1425599507']);
  assert.deepEqual(run('strftime("%s")', [2147485547, 0, 1, 0, 0, 1]), ['67768036160140801']);
  assert.deepEqual(run('strftime("%s")', [2147485547, 0, 1, 0, 0, 7]), ['67768036160140807']);
  assert.deepEqual(run('strftime("%s")', 1425599507.9), ['1425599507']);
  assert.deepEqual(run('strftime("%s")', -1.5), ['-1']);
  assert.deepEqual(run('strftime("%s")', 0.5), ['0']);
  assert.deepEqual(run('strftime("%s")', [3000000000, 0, 1]), ['67768036160140800']);
  assert.deepEqual(run('strftime("%z|%Z")', 0), ['+0000|GMT']);
});
