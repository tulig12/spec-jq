# L45-inside

`inside(b)`.

Claim group G04-contains. Parents: L12-call, L08-collections.

## Semantics (jq 1.8.2)

`inside` is `contains` turned round: the input is inside `b` exactly when `b` contains
the input. It is the check in `src/builtins/contains/check.js` (L44) with its two sides
swapped, so it inherits contains' recursion over arrays and objects, its depth limit
(`Containment check too deep` past 10000) and its rule that a kind mismatch deep inside
the recursion is simply "not contained".

## Errors

- A kind mismatch at the outermost call: `<type> (<b>) and <type> (<input>) cannot have
  their containment checked` (`typeError2`), with the sides swapped as the check is,
  e.g. `1 | inside("foo")` raises
  `string ("foo") and number (1) cannot have their containment checked`.
