# L22-foreach

`foreach SOURCE as PATTERNS (INIT; UPDATE)` yields one output per UPDATE output, and
`foreach SOURCE as PATTERNS (INIT; UPDATE; EXTRACT)` yields the EXTRACT of each instead.
It is reduce's loop (L17) with the yield moved inside: the source re-runs for each INIT
output (the first on the input, the rest on null), the accumulator starts at the INIT
value, and after each UPDATE output the accumulator takes that value and the EXTRACT runs
on it in the bound scope — so the EXTRACT sees the pattern variables, and a two-expression
form yields the accumulator itself.

- An INIT that yields several values runs the whole loop once per value, in order.
- An UPDATE that yields several values yields one output per value, and the accumulator
  takes each in turn; an UPDATE that yields nothing leaves the accumulator null and
  yields nothing for that source item.
- An empty source yields nothing; the INIT is never yielded on its own.
- An error in the UPDATE (or the source, or the EXTRACT) leaves the outputs before it
  and then throws, as any jq error does.
- A pattern that does not match (an array pattern on a number, say) raises the index
  error, it does not skip the item.
- The INIT is parsed in the outer scope: it cannot see the pattern variables
  (`foreach .[] as $x (. + $x; .)` does not compile, `$x is not defined`). The UPDATE
  and the EXTRACT are parsed in the binder's scope.
- One expression in the parentheses is a syntax error, and so is a fourth.
