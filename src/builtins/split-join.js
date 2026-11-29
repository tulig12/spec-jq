// L54-split-join: the builtins split(s) on a plain string separator and join(s) (DESIGN.md "Leaves").
// split reads a string into its pieces on a plain string separator, never a pattern; join reads the elements
// of an array or object into one string, the separator between them, each element read as text.

import { JqError } from '../core/errors.js';
import { dump } from '../core/dump.js';
import { defineBuiltin } from '../core/registry.js';
import { add } from '../eval/additive.js';
import { entriesOf } from '../eval/iterate.js';

/** split(input, sep): the pieces of the string input on the plain string sep. */
function split(input, sep) {
  if (typeof input !== 'string' || typeof sep !== 'string') {
    throw new JqError('split input and separator must be strings');
  }
  if (input === '') return [];
  if (sep === '') return Array.from(input);
  return input.split(sep);
}

/** The text of the element `value` join writes: a string as it is, null as nothing, a number or boolean by dump, an array or object as itself, so add raises. */
function convert(value) {
  if (typeof value === 'string') return value;
  if (value === null) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return dump(value);
  return value;
}

/** join(input, sep): the elements of input, the sep between them, each read as text. */
function join(input, sep) {
  let out = '';
  let first = true;
  for (const [, value] of entriesOf(input)) {
    if (!first) out = add(out, sep);
    first = false;
    out = add(out, convert(value));
  }
  return out;
}

defineBuiltin({ name: 'split', arity: 1, fn: split });
defineBuiltin({ name: 'join', arity: 1, fn: join });
