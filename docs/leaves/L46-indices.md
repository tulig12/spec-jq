# L46-indices

`indices(i)`.

On a string it gives every code-point offset where the needle starts, overlaps allowed; an empty
needle matches nowhere. On an array it gives every position where the needle sits: where an
element equals it, or, for an array needle, where the needle's elements start in order (an empty
needle matches nowhere).

Any other input answers as jq's index does: the value at the key (an object by a string key,
missing keys answering null; null answering null), or the error
`Cannot index <type> with <type> (<key>)`.
