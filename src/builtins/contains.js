// L44-contains (claim group G04-contains): the builtin contains(b), substring on strings and recursive on
// arrays and objects. Its row is in DESIGN.md "Leaves". The check itself lives in contains/check.js, shared
// with inside (L45), which is contains turned round.

import { typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { checkContains, isMismatchPair } from './contains/check.js';

/**
 * Whether the input contains `needle`. A kind mismatch at the outermost call raises jq's error,
 * "<type> (<input>) and <type> (<needle>) cannot have their containment checked".
 */
function contains(input, needle) {
  if (isMismatchPair(input, needle)) throw typeError2(input, needle, 'cannot have their containment checked');
  return checkContains(input, needle);
}

defineBuiltin({ name: 'contains', arity: 1, fn: contains });
