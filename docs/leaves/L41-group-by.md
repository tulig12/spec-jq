# L41-group-by

`group_by(f)`.

It keys every element on every output of `f`, in order, sorts stably by the key, then groups the
elements whose keys compare equal, adjacent in that order. An empty array groups to no group;
a filter that yields nothing groups everything into one group.

The elements are walked before the array check, so a value that cannot be iterated raises
`Cannot iterate over <type> (<value>)` first, and an error of `f` propagates; an object (or any
non-array that iterates) then raises
`"<type> (<value>) and <type> (<keys>) cannot be sorted, as they are not both arrays"`.
