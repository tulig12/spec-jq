# L48-convert — tostring, tojson, tonumber, toboolean

Wave 2. Parents: L12-call, L08-collections.

## Builtins

- `tostring/0`, `tojson/0`, `tonumber/0`, `toboolean/0` (`src/builtins/convert.js`).

## Semantics (jq 1.8.2)

jq defines `tostring` through `tojson` in `src/builtin.jq`
(`def tostring: if type == "string" then . else tojson end`), and `tojson` is the C
printer (`jv_dump`), so both write a value's compact JSON text:

- `tostring` keeps a string as it is; any other value becomes its `tojson` text.
  A number is written as `formatNumber` of the double (core `dump`); number-literal
  preservation is wave 4 (L81), so `1e21 | tostring` is `"1e+21"` here, not jq's
  literal `"1E+21"`.
- `tojson` writes the compact JSON text: object keys in insertion order, strings
  escaped as core `dump` escapes them. A value nested deeper than 10001 is cut
  short: the value at depth 10002 and everything inside it is replaced by
  `<skipped: too deep>` (probed against jq 1.8.2; the cut applies to any value,
  including a scalar at that depth, and to `tostring` the same way). The
  serialiser is iterative, so a value 10002 deep does not overflow the call stack.
- `tonumber` passes a number through, and parses a string as a jq number: an
  optional sign, then digits with an optional fraction (`[0-9]+(\.[0-9]*)?`) or a
  leading-point fraction (`\.[0-9]+`), then an optional exponent; the words `inf`,
  `infinity` and `nan`, case-insensitively, with an optional sign, are also numbers.
  No whitespace, no hex, no underscores, no trailing junk: `" 1"`, `"1 "`, `"0x10"`,
  `"1e"`, `"1..2"`, `"nan(123)"` are all refused. `"1e1000"` parses to infinity and
  `"1e-1000"` to `0` (doubles; the literal texts are wave 4).
- `toboolean` passes a boolean through and parses exactly `"true"` and `"false"`.

## Errors

- `tonumber` on anything else: `<type> (<value>) cannot be parsed as a number`
  (`typeError`), e.g. `"2a" | tonumber` raises
  `string ("2a") cannot be parsed as a number`, and `true | tonumber` raises
  `boolean (true) cannot be parsed as a number`.
- `toboolean` on anything else: `<type> (<value>) cannot be parsed as a boolean`
  (`typeError`), e.g. `0 | toboolean` raises
  `number (0) cannot be parsed as a boolean`, and `"tru" | toboolean` raises
  `string ("tru") cannot be parsed as a boolean`.
- The value in either message is truncated as jq truncates it (`dumpTrunc`, 30 bytes).
- `tostring` and `tojson` never raise: every JSON value has a text.
