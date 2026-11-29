# L49-fromjson — fromjson, jq's JSON parser and its messages

Registers builtin `fromjson/0` (a generator). It reads one JSON value from the input string and
yields it, or raises jq's own error, letter for letter, for a text that is not one. Non-string input
raises `typeError(input, 'only strings can be parsed')`.

## Files

- `src/builtins/fromjson.js` — the builtin: a string in, one value out.
- `src/builtins/fromjson/parser.js` — the parser on an explicit stack of the containers open.
- `src/builtins/fromjson/scan.js` — the cursor (position tracking) and the token scanners.
- `src/builtins/fromjson/words.js` — the scalar tokens: the punctuation, and the string or word at the cursor.

## How it reads

- **Position.** The cursor tracks the position of the last character consumed: the line, and the
  1-based UTF-8 byte column on it (a newline moves to the next line, column 0; any other character adds
  its byte length). A leading byte-order mark is skipped and counts for nothing. Trailing whitespace is
  consumed and counts.
- **Whitespace.** Exactly space, tab, newline, carriage return. Vertical tab, form feed, non-breaking
  space and other Unicode spaces are word characters, not whitespace.
- **Words.** A word is a maximal run of non-terminator characters (terminators: whitespace and
  `,}] :[{ "`). Classification by first character: a word starting with `t`, `f`, or `nu` that is not a
  valid literal is an "Invalid literal"; any other invalid word is an "Invalid numeric literal". Valid
  words: `true`, `false`, `null`; numbers by strtod's shape (`01` → 1, `.5` → 0.5, `+1` → 1), read as a
  double — one that overflows reads as that infinity, not NaN; `nan`/`NaN` (any case, either sign) → NaN;
  `inf`/`Infinity` (any case, either sign) → ± the largest double. `nan(123)` and `inf(1)` are invalid.
- **Strings.** The first content error wins and is reported at the closing quote; the end of the input
  before it is "Unfinished string at EOF". Valid escapes: `" \ / b f n r t` and `\uXXXX`. A high surrogate
  requires a following `\uXXXX` low surrogate; a low surrogate alone reads as U+FFFD. A `\u` read takes
  four characters, but a backslash ends the four without being read: the main loop reads it as a new
  escape, so the quote after it is not the closer. Whether the four are cut short or merely not all
  hexadecimal is the room the escape had: under six characters from its backslash to the closer, it is
  cut short ("Invalid \uXXXX escape"); otherwise "Invalid characters in \uXXXX escape". A raw control
  character (U+0000–U+001F) is a deferred error; U+007F and U+0080 are valid.
- **Single-quoted strings.** A `'` where a value is expected is never accepted. The scan reports where
  the string, its closer, or the word after it ends, always as "Invalid string literal; expected \", but
  got '".
- **Objects.** A key must be a string (`Object keys must be strings` at the `:`); a `}` or `,` after a key
  wants a pair (`Objects must consist of key:value pairs`); a value after a key wants a separator. A `:` where
  a key or value is expected is "Expected string key before ':'"; a `:` after a complete value inside a
  container is "':' not as part of an object". Duplicate keys: the last wins, the key keeps its first position.
- **Separators and closers.** After a complete value, a value-start is parsed first and then reported as
  "Expected separator between values" just past it (a word offender consumes its terminator as lookahead; a
  `[`/`{` offender consumes just the bracket). A closer where a value is expected is "Unmatched '<closer>'",
  except the matching closer after a comma, which wants another element or pair. A `,` where a value or key
  is expected is "Expected value before ','". After a complete value at the top level, a further value is
  "Unexpected extra JSON values" (no position); if the extra value fails to parse, that error wins.
- **Depth.** An open container counts 1, and an object awaiting its value counts 1 more for the key, so a
  nested object costs 2 and a nested array 1; the limit is 10000, checked only when a container is pushed.
  10000 nested arrays and 5000 nested objects succeed; the next bracket fails with "Exceeds depth limit for
  parsing" at that bracket. The parser is iterative (an explicit stack), so a 10000-deep text parses without
  growing the call stack.
- **Errors.** `<detail> (while parsing '<input>')`, the input verbatim (cut short at the first NUL, as a C
  string would), with `at line <L>, column <C>` and `at EOF` inserted before it when the error is at the end
  of the input. `Expected JSON value` and `Unexpected extra JSON values` carry no position.

## Verification

- `node --test test/L49-fromjson.test.js` — 7/7; whole suite 9/9.
- Differential vs jq 1.8.2 (`node diff-singles.mjs l49`) — 778 pass / 0 fail (hand cases, depth and
  long cases, 200 random JSON texts, 80 random strings, 80 random words, type cases). The 10000-deep
  array and 5000-deep object success cases are verified separately (the harness's recursive compare
  cannot hold a 10000-deep output).
- ESLint clean on the new files; gate (`node gate-singles.mjs l49`) — cruise 0 violations, duplication 0.
