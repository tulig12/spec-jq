// L73-sub-gsub: the builtins sub and gsub with two and three arguments, named captures bound as the replacement's
// input, a replacement that yields a stream. Its row is in DESIGN.md "Leaves".
//
// jq's own definition (src/builtin.jq, jq-1.8.2):
//
//   def sub($re; s; $flags): . as $in
//    | (reduce match($re; $flags) as $edit
//    ({result: [], previous: 0};
//     $in[ .previous: ($edit | .offset) ] as $gap
//     | [reduce ( $edit | .captures | .[] | select(.name != null) | { (.name) : .string } ) as $pair
//     ({}; . + $pair) | s ] as $inserts
//     | reduce range(0; $inserts|length) as $ix (.; .result[$ix] += $gap + $inserts[$ix])
//     | .previous = ($edit | .offset + .length ) )
//     | .result[] + $in[.previous:] )
//    // $in;
//   def sub($re; s): sub($re; s; "");
//   def gsub($re; s; flags): sub($re; s; flags + "g");
//   def gsub($re; s): sub($re; s; "g");
//
// So the replacement filter s is run once per match on that match's capture object (the named captures as an
// object, an unmatched one null, a repeated name keeping its last value), and its outputs are laid down in
// parallel: the i-th output of the whole sub is the input with every match replaced by the i-th output of s
// for that match — never crossed. A match whose replacement yields nothing leaves its result slot untouched,
// and no match at all, or no replacement output at all, yields the input unchanged (the `// $in`). The
// replacement is joined with jq's `+`, so a non-string, non-null replacement is the additive error, and null
// is the identity. sub/3 with a "g" flag replaces every match, as gsub does; gsub/3 appends "g" to the flags
// with jq's `+`, so a non-string flags is that additive error and null flags is just "g".

import { evaluate } from '../core/eval.js';
import { add } from '../eval/additive.js';
import { defineBuiltin } from '../core/registry.js';
import { newObject } from '../core/value.js';
import { matches } from './regex.js';

/** The capture object of a match: {name: string|null} for every named capture, in order, last wins. */
function captureObject(match) {
  const cap = newObject();
  for (const c of match.captures) {
    if (c.name !== null && c.name !== undefined) cap[c.name] = c.string;
  }
  return cap;
}

/**
 * The substitution of `sub($re; s; $flags)` for one regex and one flags value: the input with every match
 * of the regex replaced by the replacement filter's outputs for that match, laid down in parallel by index.
 * No match, or no replacement output at all, yields the input unchanged.
 */
function* substitute(input, regex, flags, repl) {
  const found = matches(input, regex, flags, false);
  if (found.length === 0) {
    yield input;
    return;
  }
  const chars = Array.from(input);
  const result = [];
  let previous = 0;
  for (const m of found) {
    const gap = chars.slice(previous, m.offset).join('');
    const inserts = [...evaluate(repl.node, captureObject(m), repl.env)];
    for (let ix = 0; ix < inserts.length; ix++) {
      result[ix] = add(result[ix] ?? null, add(gap, inserts[ix]));
    }
    previous = m.offset + m.length;
  }
  if (result.length === 0) {
    yield input;
    return;
  }
  const tail = chars.slice(previous).join('');
  for (const r of result) yield add(r, tail);
}

/** sub/2 and gsub/2: the regex is a value, the replacement a filter; flags "" for sub, "g" for gsub. */
function* subTwo(input, args, global) {
  const [reArg, replArg] = args;
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    yield* substitute(input, re, global ? 'g' : '', replArg);
  }
}

/**
 * sub/3 and gsub/3: the regex and the flags are values, the replacement a filter. jq evaluates the regex
 * outermost and the flags innermost for these (the observed order of sub/3 on jq-1.8.2), and gsub appends
 * "g" to the flags with jq's `+`.
 */
function* subThree(input, args, global) {
  const [reArg, replArg, flArg] = args;
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    for (const fl of evaluate(flArg.node, input, flArg.env)) {
      yield* substitute(input, re, global ? add(fl, 'g') : fl, replArg);
    }
  }
}

defineBuiltin({ name: 'sub', arity: 2, gen: (input, args) => subTwo(input, args, false) });
defineBuiltin({ name: 'sub', arity: 3, gen: (input, args) => subThree(input, args, false) });
defineBuiltin({ name: 'gsub', arity: 2, gen: (input, args) => subTwo(input, args, true) });
defineBuiltin({ name: 'gsub', arity: 3, gen: (input, args) => subThree(input, args, true) });
