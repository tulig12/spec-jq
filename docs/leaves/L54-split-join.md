# L54-split-join — split(s) on a plain string separator, join(s)

Registers builtins `split/1` and `join/1` (function form).

## Files

- `src/builtins/split-join.js` — both builtins.
- `test/L54-split-join.test.js` — 4 tests.
- `docs/leaves/L54-split-join.md` — this file.

## split

`split(input, sep)` reads the string `input` into its pieces on the plain string `sep` — a plain
string, never a pattern (`.` splits on a dot, not on any character). The type check comes first:
if the input or the separator is not a string, it raises `split input and separator must be strings`,
before the empty-input shortcut, so `"" | split(5)` fails. An empty input reads as `[]`. An empty
separator reads the input into its code points (`"a😀b"` → `["a", "😀", "b"]`). Otherwise it is
`String.prototype.split` on the literal separator, non-overlapping left to right (`"aaa"` on `"aa"` →
`["", "a"]`).

## join

`join(input, sep)` reads the elements of `input` into one string, the separator between them. The
input is walked with `entriesOf`, so an array gives its elements and an object its values, and a value
that cannot be iterated raises `Cannot iterate over <type> (<value>)`. The result starts as `""`; for
each element after the first, the separator is added raw with the shared `add` (so `["a", "b"] | join(5)`
raises `string ("a") and number (5) cannot be added`, and `join(null)` puts nothing between the elements);
then the element is added, read as text: a string as it is, `null` as nothing, a number or boolean by
`dump`, an array or object as itself, so `add` raises (`[[1]]` → `string ("") and array ([1]) cannot be
added`; `["x", [1]]` → `string ("x,") and array ([1]) cannot be added`). An empty array reads as `""`;
`[true]` reads as `"true"`, `[1]` as `"1"`, `[null]` as `""`.

## Verification

- `node --test test/L54-split-join.test.js` — 4/4; whole suite 6/6.
- Differential vs jq 1.8.2 (`node diff-singles.mjs l54`) — 426 pass / 0 fail (hand cases, random
  strings and separators, random arrays and objects, `try` cases, chained `split | join` and
  `join | split`). The random join inputs avoid the number `1e21`: `join` writes a number as text, and
  jq 1.8.2 writes a number literal's decNumber form (`1E+21`) where this tree, waves 1-3, writes
  `formatNumber` of the double (`1e+21`) — the wave-4 literal difference, not a leaf bug (see the
  harness header). Error messages are compared with that difference normalised in `sameErr`.
- ESLint clean on the new files; gate (`node gate-singles.mjs l54`) — cruise 0 violations, duplication 0.
