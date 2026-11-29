// L39-with-entries (claim group G02-entries): the builtin with_entries(f). Its row is in DESIGN.md "Leaves".
// jq-1.8.2 defines it in src/builtin.jq as `def with_entries(f): to_entries | map(f) | from_entries;` —
// this implementation is that composition, so an error of f propagates, an entry f drops disappears, and one
// f multiplies stays (later keys replace earlier ones in from_entries).

import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { fromEntries, toEntries } from './entries.js';

function* evalWithEntries(input, [f]) {
  const mapped = [];
  for (const entry of toEntries(input)) {
    for (const out of evaluate(f.node, entry, f.env)) mapped.push(out);
  }
  yield fromEntries(mapped);
}

defineBuiltin({ name: 'with_entries', arity: 1, gen: evalWithEntries });
