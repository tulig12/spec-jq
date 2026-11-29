// L38-entries (claim group G02-entries): the builtins to_entries and from_entries. Its row is in DESIGN.md
// "Leaves". jq-1.8.2 defines them in src/builtin.c (f_to_entries, f_from_entries) and src/builtin.jq
// (with_entries is defined through them, L39):
//
//   to_entries: an object gives its {key, value} pairs in key order, an array its {key: index, value} pairs;
//     anything else raises "<type> (<value>) has no keys" (typeError, as keys does).
//   from_entries: iterates the input as `.[]` (an array's elements, an object's values; anything else raises
//     "Cannot iterate over <type> (<value>)"), and reduces it into an object. Each element's key is read from
//     `key`, `Key`, `name` or `Name`, the first of those that is neither null nor false (jq's `//` chain — a
//     wholly-missing key reads null, an all-false one reads false); the value is read from `value` when the
//     element has that key, else from `Value`, else null; any other name is ignored. A key that is not a string
//     raises "Cannot use <type> (<value>) as object key". A later key replaces an earlier one in place.

import { JqError } from '../core/errors.js';
import { describe, typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { hasKey, isObject, newObject, truthy } from '../core/value.js';
import { indexValue } from '../eval/access.js';
import { entriesOf } from '../eval/iterate.js';

/** A fresh {key, value} pair object. */
function entry(key, value) {
  const out = newObject();
  out.key = key;
  out.value = value;
  return out;
}

/** The {key, value} pairs of `input`: an object's in key order, an array's with index keys. */
export function toEntries(input) {
  if (Array.isArray(input)) return input.map((value, key) => entry(key, value));
  if (isObject(input)) return Object.keys(input).map((key) => entry(key, input[key]));
  throw typeError(input, 'has no keys');
}

/** The key of a from_entries element: the first of key, Key, name, Name that is neither null nor false. */
function entryKey(element) {
  let key = null;
  for (const name of ['key', 'Key', 'name', 'Name']) {
    const candidate = indexValue(element, name);
    if (truthy(candidate)) return candidate;
    key = candidate;
  }
  return key;
}

/** The value of a from_entries element: `value` when present, else `Value`, else null. */
function entryValue(element) {
  if (isObject(element) && hasKey(element, 'value')) return element.value;
  if (isObject(element) && hasKey(element, 'Value')) return element.Value;
  return null;
}

/** The object `input`'s entries reduce to: later keys replace earlier ones in place. */
export function fromEntries(input) {
  const out = newObject();
  for (const [, element] of entriesOf(input)) {
    const key = entryKey(element);
    if (typeof key !== 'string') throw new JqError(`Cannot use ${describe(key)} as object key`);
    out[key] = entryValue(element);
  }
  return out;
}

defineBuiltin({ name: 'to_entries', arity: 0, fn: toEntries });
defineBuiltin({ name: 'from_entries', arity: 0, fn: fromEntries });
