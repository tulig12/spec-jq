# L75-strftime

`strftime(fmt)`, `todate` and `todateiso8601`. All of it is in `src/builtins/strftime.js`, checked against the
`jq-1.8.2` binary (the C locale, UTC).

## Shape

- `strftime(fmt)` takes a number of seconds since the epoch, or a broken-down time, and formats it with `fmt`.
  A number goes through gmtime (the whole seconds truncated toward zero, the fraction `x - floor(x)` added to
  the seconds); an array is normalised first (a missing field is 0, each truncated toward zero and cut to a
  32-bit int, the year through year - 1900; out-of-range fields carry over, the weekday and the day of the year
  recomputed), so `[2024, 12, 1]` is 2025-01-01 and `[2024, 2, 15]` is a Friday even when the array says Sunday.
  The format argument is a filter: one output per format value (`strftime("%Y", "%m")` gives two outputs).
- `todate` and `todateiso8601` are both `strftime("%Y-%m-%dT%H:%M:%SZ")`: jq 1.8.2 writes no fractional seconds
  for either (1425599507.25 gives `"2015-03-05T23:51:47Z"` for both).

## Conversions

The C99 conversions plus `%s` (seconds since the epoch, exact past 2^53). `%Z` writes `GMT`, `%z` writes
`+0000`. `%c` is `"%a %b %e %H:%M:%S %Y"`, `%x` is `"%m/%d/%y"`, `%X` is `"%H:%M:%S"`, `%r` is `"%I:%M:%S %p"`,
`%D` is `"%m/%d/%y"`, `%F` is `"%Y-%m-%d"`, `%R` is `"%H:%M"`, `%T` is `"%H:%M:%S"`. `%C` is the floor of the
year over 100 and unpadded, `%y` is the year less 1900 modulo 100, `%G`/`%g`/`%V` are the ISO-8601 week year,
its last two digits, and its week number, `%U` counts weeks from the first Sunday, `%W` from the first Monday.
An unknown conversion is written literally (`%Q` stays `%Q`), a trailing `%` is written as `%`, and the format
stops at a NUL. The output holds at most `length(format) + 99` characters.

## Errors

- `strftime/1 requires a string format` when the format is no string (checked before the input).
- `strftime/1 requires parsed datetime inputs` for anything but a number or an array, and for an array with a
  non-number or NaN element. An infinity element is cut to a 32-bit int, as in mktime.
- `error converting number of seconds since epoch to datetime` for a number whose year less 1900 does not fit a
  32-bit int, NaN, or an infinity.
- `strftime/1: unknown system failure` when the output is longer than `length(format) + 99`.
- Unlike mktime, strftime has no -1/-2 sentinel: `[1969, 11, 31, 23, 59, 59]` answers `"1969-12-31T23:59:59Z"`
  and `%s` answers `-1`.

## Where this parts from jq

- jq.test (newer than jq 1.8.2) expects `strftime("%c" * 10)` to raise `strftime/1: result too long`; jq 1.8.2
  raises `strftime/1: unknown system failure`, as DESIGN.md says. This leaf follows 1.8.2.
- Years print through a 32-bit int (`%Y` of year 2147485547 is -2147481749). Near that band glibc's gmtime
  wraps to a garbage year; that band is past the design's subset (years 1000 to 9999, epochs within +/-2^53)
  and exact arithmetic answers there instead.
- glibc's extensions (`%k %l %P %+`, flags, widths) are out of scope by the design and are written literally.
