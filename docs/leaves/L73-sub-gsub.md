# L73-sub-gsub

`sub/2`, `sub/3`, `gsub/2`, `gsub/3`. All of it is in `src/builtins/sub-gsub.js`, built on L70's
`matches` (`src/builtins/regex.js`), checked against the `jq-1.8.2` binary.

## Shape

- `sub($re; $repl)` is `sub($re; $repl; "")`; `gsub($re; $repl)` is `sub($re; $repl; "g")`.
- `sub($re; $repl; $flags)` replaces the first match; `gsub` appends `"g"` to the flags with jq's
  `+`, so a non-string flags is the additive error, and `null` flags is just `"g"`.
- The regex argument takes a string only — the array form that `test/1` and `match/1` accept is
  refused here (`array (["a","i"]) is not a string`).

## Semantics

The implementation follows jq's own definition (from `src/builtin.jq`):

```
def sub($re; s; $flags): . as $in
 | (reduce match($re; $flags) as $edit
 ({result: [], previous: 0};
  $in[.previous: ($edit |.offset)] as $gap
  | [reduce ( $edit |.captures |.[] | select(.name != null) | { (.name):.string}) as $pair
  ({}; . + $pair) | s] as $inserts
  | reduce range(0; $inserts|length) as $ix (.; .result[$ix] += $gap + $inserts[$ix])
  |.previous = ($edit |.offset + .length))
 |.result[] + $in[.previous:])
 // $in;
```

- The replacement filter runs once per match, and its input is the **capture object**: the named
  captures as `{name: string}`, an unmatched named capture as `null`, a repeated name keeping its
  last value, unnamed captures absent. It is not the match object — `.string`, `.offset`, `.length`,
  and `.captures` are all null there, and `.` itself is the object.
- The replacement's outputs are laid down in **parallel by index**: output `ix` of the `n`th match
  is added to slot `ix` of the result, never crossed. A slot that gets no insert for a later match
  keeps its old value, and the tail after the last match is appended to every slot.
- No match, or no replacement output at all, yields the input unchanged (the `// $in` fallback).
- The replacement is joined with jq's `+`, not `tostring`'d: a number, boolean, array, or object
  replacement is the additive error; `null` is the identity, so it deletes the match.
- Empty matches are replaced where `match` finds them (`gsub("a*"; "X")` on `"bbb"` is `"XbXbXbX"`).
- The regex is evaluated outermost and the flags innermost, so `sub("a","b"; "X"; "i","g")` on
  `"AB"` is `["XB", "AB", "AX", "AB"]`.
- Offsets and lengths are code points, so astral characters and combining marks are one unit each.

## Errors

- A non-string input: `<type> (<value>) cannot be matched, as it is not a string`.
- A non-string regex or flags: `<type> (<value>) is not a string`.
- An invalid flag letter: `<letter> is not a valid modifier string`.
- An invalid regex: `Regex failure: <message>` (the message is L70's).
- An error raised by the replacement filter propagates; a matchless input never runs it.

## Left to other leaves

- The match list itself, the flag letters, and the regex engine are L70's (`matches` in
  `src/builtins/regex.js`). This leaf does not parse a pattern.
- The `l` (longest) flag and the invalid-regex message therefore behave exactly as L70's do:
  L70's longest mode only compares top-level alternatives, so a group-internal alternation such as
  `"(a|ab)"` still matches its first alternative, and its compile error quotes the JavaScript
  regular-expression error rather than Oniguruma's text.
