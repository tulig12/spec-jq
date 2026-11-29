# L39-with-entries — with_entries(f)

Claim group G02-entries. Parents: L19-keys-has, L08-collections.

## Builtin

- `with_entries/1` (`src/builtins/with-entries.js`).

## Semantics (jq 1.8.2)

jq defines it in `src/builtin.jq` as `def with_entries(f): to_entries |
map(f) | from_entries;` — this implementation is that composition, so it
inherits the semantics of L38 exactly:

- `f` runs on each `{key, value}` entry in turn, and all of its outputs are
  collected; an entry `f` drops disappears, one `f` multiplies stays (later
  keys replace earlier ones in `from_entries`).
- `with_entries({key: ("KEY_" + .key), value: .value})` prefixes every key;
  `with_entries({key: .key, value: (.value + 10)})` adds 10 to every value.

## Errors

- On anything but an object or array: the error of `to_entries`, e.g.
  `1 | with_entries(.)` raises `number (1) has no keys`.
- An error of `f` propagates before anything is built, e.g.
  `{"a":1} | with_entries(error("boom"))` raises `boom`.
- A value `f` produces that is not a valid entry fails in `from_entries`, e.g.
  `{"a":1} | with_entries(.key)` raises
  `Cannot index string with string ("key")`, and `[1,2] | with_entries(.)`
  raises `Cannot use number (0) as object key` (the numeric keys of an array
  are not strings).
