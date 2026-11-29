# L57-formats — Formats: `@name`, `@name "...\(e)..."`, format(f), @text @json @html @uri @urid

Registers the prefix syntax `format`, the node `Format`, the builtin `format/1` (generator form), and the
formats `text`, `json`, `html`, `uri`, `urid`.

## Files

- `src/eval/formats.js` — the syntax, the node, the builtin, and the five formats (plus hand-written UTF-8).
- `test/L57-formats.test.js` — 7 tests.
- `docs/leaves/L57-formats.md` — this file.

## How a format reads

- `@name` alone is a `Format` node holding the name. A string after it is a template: each `\(...)`
  interpolation is piped through the format, while the literal text is left alone (`@json"x"` reads as
  `x`; `@html "<b>\(.)</b>"` on `<script>hax</script>` reads as `<b>&lt;script&gt;hax&lt;/script&gt;</b>`).
  A field suffix applies to the format node (`@text.a` parses as `(@text).a`).
- The `Format` node looks the name up in the registry at run time with `formatOf`. An unknown name is a
  runtime error, `${name} is not a valid format` — so `if false then @bogus else 1 end` reads as `1`, and
  `try @bogus catch .` reads as `"bogus is not a valid format"`. The formats of other leaves (`@csv`, `@base64`
  and the rest) are looked up the same way, so they keep working as their leaves land.
- No `definePaths`: the identity rule applies (a format's output keeps the input's path only when it is
  identical to the input).

## The formats

- `@text` is `renderText`: a string as it is, anything else as its jq JSON text.
- `@json` is `dump`: the input's jq JSON text.
- `@html` escapes `renderText`: `&` → `&amp;`, `<` → `&lt;`, `>` → `&gt;`, `"` → `&quot;`,
  `'` → `&apos;` (note `&apos;`, not `&#39;`).
- `@uri` percent-encodes `renderText`: only the unreserved characters `A-Za-z0-9-_.~` stay; every other
  UTF-8 byte reads as `%XX` in upper-case hex (a space is `%20`, `/` is `%2F`, `😀` is `%F0%9F%98%80`).
- `@urid` percent-decodes `renderText`: each `%XX` is a byte (hex in either case), the bytes read back as
  strict UTF-8. Any failure — a `%` with no two hex digits after it, a byte that is not valid UTF-8 —
  raises `${describe(input)} is not a valid uri encoding` (`%`, `%2`, `%zz`, `%FF`, `%C3%28`, `%E2%82`
  all fail; `%00` reads as U+0000; `%25` reads as `%`; `+` is not decoded to a space). A non-string input
  is rendered to text first (`5 | @urid` reads as `"5"`).

## format(f)

`format(f)` evaluates `f` on the input; each output names a format, applied to the input in turn.
A non-string output raises `${describe(value)} is not a valid format` (`number (5) is not a valid
format`); a string that names no format raises `${name} is not a valid format` — the name as given, so
`format("@json")` raises `"@json is not a valid format"`. `format("json","text")` yields twice;
`format(empty)` yields nothing.

## UTF-8

`TextEncoder` and `TextDecoder` are WHATWG globals, not ES built-ins, and the gate refuses them, so
`@uri` and `@urid` use hand-written UTF-8 in this file: `utf8Encode` (a code point to its bytes) and
`utf8Decode` (bytes to a string, or null — strict: no overlong form, no surrogate, nothing past
U+10FFFF).

## Verification

- `node --test test/L57-formats.test.js` — 7/7; whole suite 9/9.
- Differential vs jq 1.8.2 (`node diff-singles.mjs l57`) — 382 pass / 0 fail (hand cases, random values
  per format, random URI and percent strings, round-trips, `format(f)` cases, templates). Value-based
  random cases avoid the number `1e21`: a format writes a number as text, and jq 1.8.2 writes a number
  literal's decNumber form (`1E+21`) where this tree, waves 1-3, writes `formatNumber` of the double
  (`1e+21`) — the wave-4 literal difference, not a leaf bug (see the harness header).
- ESLint clean on the new files; gate (`node gate-singles.mjs l57`) — cruise 0 violations, duplication 0.
