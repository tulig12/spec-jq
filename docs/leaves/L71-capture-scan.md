# L71-capture-scan

The builtins `capture`, `capture(re; flags)`, `scan` and `scan(re; flags)`. All of it is in
`src/builtins/capture-scan.js`, on top of L70's exported `matches()`, checked against the `jq-1.8.2`
binary and against jq's own `src/builtin.jq` definitions:

```
def capture(re; mods): match(re; mods)
  | reduce (.captures | .[] | select(.name != null) | {(.name): .string}) as $pair ({}; . + $pair);
def capture($val): ($val|type) as $vt | if $vt == "string" then capture($val; null)
  elif $vt == "array" and ($val|length) > 1 then capture($val[0]; $val[1])
  elif $vt == "array" and ($val|length) > 0 then capture($val[0]; null)
  else error($vt + " not a string or array") end;
def scan($re; $flags): match($re; "g" + $flags)
  | if (.captures|length > 0) then [.captures | .[] | .string] else .string end;
def scan($re): scan($re; null);
```

## Shape

- `capture` yields one object per match, with only the NAMED captures: an unmatched named group is
  `null`, a repeated name keeps its last value (the left-to-right `+` merge), and a pattern with no
  named groups yields `{}`. No match yields nothing at all.
- `scan` yields, per match, the array of ALL capture strings (named and unnamed, `null` for one that
  did not participate) when the pattern has groups, else the whole match string. Empty matches are
  yielded (`scan("a*")` on `"aaa"` is `"aaa"` then `""`).
- The one-argument `capture` unpacks a `[regex, flags]` array (a one-element array takes `null` flags,
  an empty array errors `array not a string or array`, anything else errors
  `<type> not a string or array`); the one-argument `scan` does NOT unpack — `scan(["a","i"])` raises
  `array (["a","i"]) is not a string`.

## Argument order (probed, and it differs between the two)

- `capture/2` runs the flags outermost and the regex innermost, like L70's `match/2`:
  `[capture(("(?<x>b)","(?<x>a)"); ("i",""))]` on `"banana"` is
  `[{"x":"b"},{"x":"a"},{"x":"b"},{"x":"a"}]`.
- `scan/2` runs the regex outermost and the flags innermost:
  `[scan(("b","a"); ("i",""))]` on `"banana"` is `["b","b","a","a","a","a","a","a"]`.
  The two defs differ because scan's second argument is the expression `"g" + $flags`; a non-string
  flags there raises jq's `+` error (`string ("g") and number (5) cannot be added`, via `add`).

## Errors

- A non-string input raises `cannot be matched, as it is not a string` (from L70's `matches()`); a
  non-string regex raises `is not a string`; an invalid flags string raises
  `<flags> is not a valid modifier string`.

## Caveats, inherited from L70 (not this leaf's to fix)

- The `l` (longest) flag is broken for alternation in groups: `scan("(a|ab)"; "l")` on `"ab"` gives
  `["a"]` where jq gives `["ab"]`; same for `capture("(?<x>a|ab)"; "l")`.
- An invalid regex raises an error quoting the JS RegExp instead of Oniguruma:
  `capture("[")` raises `Regex failure: Invalid regular expression: /[/dgu: Unterminated character class`
  where jq raises `Regex failure: premature end of char-class`.
- NEW, found by this leaf's battery: L70's translator accepts the `(?P<name>...)` group syntax, which
  jq 1.8.2 rejects (`Regex failure: undefined group option`) — `capture("(?P<x>a)")` on `"a"` yields
  `{"x":"a"}` here and raises there. The acceptance lives in L70's `src/builtins/regex/compile.js`;
  fixing it would touch L70's files, so it is documented, not fixed.
