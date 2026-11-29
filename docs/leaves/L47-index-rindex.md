# L47-index-rindex

`index(i)` and `rindex(i)`, defined through `indices`: the first and the last position, or null
where there is none. A string is searched by code-point offsets, an array by positions (an array
needle matching where its elements start), and any other input answers as jq's index does: the
value at the key, or the error `Cannot index <type> with <type> (<key>)`.
