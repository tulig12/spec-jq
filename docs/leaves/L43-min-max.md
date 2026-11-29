# L43-min-max

`min`, `max`, `min_by(f)` and `max_by(f)`.

The plain pair scans from the first element: `min` keeps an element only when it compares
strictly below the best so far, `max` only when strictly above, so `min` takes the first of equal
minima and `max` the last of equal maxima. The `_by` pair scans the keys the same way, answering
the element behind the best key. An empty array answers null.

A value that is not an array raises
`"<type> (<value>) and <type> (<value>) cannot be iterated over"` (the value twice), and for the
`_by` pair the second value is the keys array. A value that cannot be iterated raises
`Cannot iterate over <type> (<value>)` first, and an error of `f` propagates.
