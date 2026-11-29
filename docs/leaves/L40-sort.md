# L40-sort

`sort` and `sort_by(f)`.

`sort` orders an array by jq's total order (null < false < true < numbers < strings < arrays <
objects; strings by code point, arrays lexically, objects by sorted keys then values; NaN below
every number and never equal to anything). The sort is stable. A value that is not an array raises
`"<type> (<value>) cannot be sorted, as it is not an array"`.

`sort_by(f)` keys every element on every output of `f`, in order, then sorts stably by the key.
The key of an element is the array of all of `f`'s outputs on it. The elements are walked before
the array check, so a value that cannot be iterated raises `Cannot iterate over <type> (<value>)`
first, and an error of `f` propagates; an object (or any non-array that iterates) then raises
`"<type> (<value>) and <type> (<keys>) cannot be sorted, as they are not both arrays"`.
