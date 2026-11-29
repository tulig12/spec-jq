# L44-contains

`contains(b)`.

Claim group G04-contains. Parents: L12-call, L08-collections.

## Semantics (jq 1.8.2)

`contains(b)` asks whether the input contains `b`, recursively: a string contains a
substring; an array contains an array when every element of `b` is contained in some
element of the input; an object contains an object when every key of `b` is present in
the input with a containing value; two values of the same other kind contain each other
exactly when they are `==`. (jq's kinds: null, false and true are three separate kinds, so
`true | contains(false)` raises while `false | contains(false)` answers true.) The shared check is `src/builtins/contains/check.js`; a kind
mismatch deep inside the recursion is simply "not contained" for that element and the
check carries on to the next one — only the outermost pair is tested for a mismatch
first (`isMismatchPair`) and raises. The recursion runs on an explicit stack, not the JS
call stack: jq's limit is 10000 deep, past what a recursive JS function survives in this
runtime.

The wording of the error is jq 1.8.2's, verified case by case against the 1.8.2 binary:
the older `builtin.jq` wording ("Cannot check whether ... contains a ...") is NOT what
1.8.2 answers.

## Errors

- A kind mismatch at the outermost call: `<type> (<input>) and <type> (<needle>) cannot
  have their containment checked` (`typeError2`), e.g. `1 | contains("a")` raises
  `number (1) and string ("a") cannot have their containment checked`.
- A check recursing deeper than jq's limit (CVE-2026-40612): `Containment check too deep`.
  The limit is 10000: a value nested 10000 deep still contains itself, one nested 10001
  deep raises. The depth is counted on every recursive call, including the leaf call on
  a scalar or a string.
