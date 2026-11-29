# L42-unique

`unique` and `unique_by(f)`.

Both sort first, then keep the first element of each run of equal values (or equal keys), in
sorted order. Equality is jq's `==`: the same kind and the same contents, so two NaNs are never
equal and both stay.

A value that is not an array raises `"<type> (<value>) cannot be sorted, as it is not an array"`.
`unique_by(f)` keys every element on every output of `f` first, so a value that cannot be iterated
raises `Cannot iterate over <type> (<value>)`, and an error of `f` propagates; an object (or any
non-array that iterates) then raises
`"<type> (<value>) and <type> (<keys>) cannot be sorted, as they are not both arrays"`.
