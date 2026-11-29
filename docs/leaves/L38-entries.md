# L38-entries — to_entries, from_entries

Claim group G02-entries. Parents: L19-keys-has, L08-collections.

## Builtins

- `to_entries/0`, `from_entries/0` (`src/builtins/entries.js`).

## Semantics (jq 1.8.2)

jq defines them in `src/builtin.c` (`f_to_entries`, `f_from_entries`) at tag
`jq-1.8.2`:

- `to_entries` turns an object into its `{key, value}` pairs in key order, and
  an array into `{key: index, value}` pairs. The order is the object's own key
  order (unsorted — `{"b":2,"a":1} | to_entries` gives `b` first), as `.[]`
  (L07) walks it.
- `from_entries` iterates its input as `.[]` — an array's elements, an object's
  values — and reduces it into an object. Each element's key is read from
  `key`, `Key`, `name` or `Name`, the first of those that is neither null nor
  false (jq's `//` chain); the value is read from `value` when the element has
  that key, else from `Value`, else null; any other name is ignored. A later
  key replaces an earlier one in place.
- The two are inverses on objects: `to_entries | from_entries` is the identity
  (on arrays it is not — the numeric keys are not strings).

## Errors

- `to_entries` on anything but an object or array: `<type> (<value>) has no
  keys` (`typeError`, as `keys` does), e.g. `1 | to_entries` raises
  `number (1) has no keys`.
- `from_entries` on anything but an array or object: `Cannot iterate over
  <type> (<value>)`, the error of `.[]`, e.g. `1 | from_entries` raises
  `Cannot iterate over number (1)`. An object input is iterated over its
  values, so `{"a":1} | from_entries` raises
  `Cannot index number with string ("key")`, while `{}` gives `{}`.
- An element whose key is missing, or whose key spellings are all null or
  false: `Cannot use null (null) as object key` / `Cannot use boolean (false)
  as object key`, e.g. `[{"k":"a","v":1}] | from_entries` raises
  `Cannot use null (null) as object key`, and `[{"key":"a"}]` gives
  `{"a":null}`.
- A key that is not a string: `Cannot use <type> (<value>) as object key`,
  e.g. `[{"key":1,"value":2}]` raises `Cannot use number (1) as object key`.
- An element that is not an object or null: `Cannot index <type> with string
  ("key")`, e.g. `[1,2] | from_entries` raises
  `Cannot index number with string ("key")`.
