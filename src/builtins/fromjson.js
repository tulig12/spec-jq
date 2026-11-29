// L49-fromjson: the builtin fromjson, jq's JSON text parser. It reads the input string with the parser of
// ./fromjson/parser.js (the cursor and the token scanners of ./fromjson/scan.js) and yields the one value the
// text holds, or raises jq's own error for a text that is not one. Its row is in DESIGN.md "Leaves".

import { defineBuiltin } from '../core/registry.js';
import { typeError } from '../core/messages.js';
import { parseJson } from './fromjson/parser.js';

/** fromjson/0: the JSON value the input string holds, or jq's error for a text that is not one. */
function* fromjson(input) {
  if (typeof input !== 'string') throw typeError(input, 'only strings can be parsed');
  yield parseJson(input);
}

defineBuiltin({ name: 'fromjson', arity: 0, gen: fromjson });
