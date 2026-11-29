# L33-add-any-all

`add` folds the input's entries with `+`, from null; `add(f)` folds the outputs of f
on the whole input from null. `any` and `all` are one short-circuit quantifier, with no
condition, with a condition, or with a generator and a condition.

- `add` on an empty array or object is null. A mixed-type entry raises the shared `+`
  error (`number (1) and string ("a") cannot be added`); a value that cannot be
  iterated raises `Cannot iterate over <type> (<value>)`.
- `add(f)` runs f on the whole input, not on each entry: `[1,2] | add(.,.+10)` raises
  `array ([1,2]) and number (10) cannot be added`, and `5 | add(.)` is 5.
- `any` is true when some entry (or some condition output, or some generator value's
  condition output) is truthy; `all` is false when some one is falsy. Empty is false
  for `any` and true for `all`.
- The condition is only run until the answer is known: `any(true, error; .)` is true
  and `all(false, error; .)` is false, and the `error` never fires. A condition that
  yields nothing for an element leaves that element out.
- The two-argument form takes its values from the generator, so the input need not be
  iterable: `any(empty; .)` is false and `all(empty; .)` is true on any input.
