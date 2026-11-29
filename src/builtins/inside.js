// L45-inside (claim group G04-contains): the builtin inside(b). Its row is in DESIGN.md "Leaves". jq
// defines inside through contains, turned round: the input is inside `b` exactly when `b` contains the
// input, so the check is the one in contains/check.js with its two sides swapped — including the error,
// whose two sides swap with them.

import { typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { checkContains, isMismatchPair } from './contains/check.js';

/**
 * Whether the input is inside `outer`: `outer` contains the input. A kind mismatch at the outermost call
 * raises jq's error with the sides swapped, "<type> (<outer>) and <type> (<input>) cannot have their
 * containment checked".
 */
function inside(input, outer) {
  if (isMismatchPair(outer, input)) throw typeError2(outer, input, 'cannot have their containment checked');
  return checkContains(outer, input);
}

defineBuiltin({ name: 'inside', arity: 1, fn: inside });
