// L71-capture-scan: the builtins capture, capture(re; flags), scan and scan(re; flags) (DESIGN.md "Leaves"),
// after jq-1.8.2's builtin.jq definitions, on top of L70's matches():
//
//   def capture(re; mods): match(re; mods)
//     | reduce (.captures | .[] | select(.name != null) | {(.name): .string}) as $pair ({}; . + $pair);
//   def capture($val): ($val|type) as $vt | if $vt == "string" then capture($val; null)
//     elif $vt == "array" and ($val|length) > 1 then capture($val[0]; $val[1])
//     elif $vt == "array" and ($val|length) > 0 then capture($val[0]; null)
//     else error($vt + " not a string or array") end;
//   def scan($re; $flags): match($re; "g" + $flags)
//     | if (.captures|length > 0) then [.captures | .[] | .string] else .string end;
//   def scan($re): scan($re; null);
//
// So capture yields one object per match (a `g` flag yields one per match), with only the NAMED captures
// (an unmatched one null, a repeated name keeping its last value, from the left-to-right `+` merge), and
// nothing at all when the pattern does not match; scan yields, per match, the array of ALL capture strings
// (null for one that did not participate) when the pattern has groups, else the whole match string. The
// one-argument capture unpacks a [regex, flags] array; the one-argument scan does NOT. Argument order, probed
// on real jq 1.8.2: capture/2 runs the flags outermost and the regex innermost (like L70's match/2),
// scan/2 the other way round (the regex outermost, the flags innermost) — the two defs differ because
// scan's second argument is the expression "g" + $flags, and a non-string flags there raises jq's `+` error
// (`string ("g") and number (5) cannot be added`). All of it probed on real jq 1.8.2.
//
// Caveat, inherited from L70 (not this leaf's to fix): the `l` (longest) flag is broken for alternation in
// groups, and an invalid regex raises an error quoting the JS RegExp instead of Oniguruma.

import { evaluate } from '../core/eval.js';
import { JqError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';
import { newObject, typeOf } from '../core/value.js';
import { add } from '../eval/additive.js';
import { matches } from './regex.js';

function* captureWith(input, re, flags) {
  for (const m of matches(input, re, flags, false)) {
    const obj = newObject();
    for (const cap of m.captures) {
      if (cap.name !== null) obj[cap.name] = cap.string;
    }
    yield obj;
  }
}

function* captureOneGen(input, [valArg]) {
  for (const val of evaluate(valArg.node, input, valArg.env)) {
    if (typeof val === 'string') yield* captureWith(input, val, null);
    else if (Array.isArray(val) && val.length > 1) yield* captureWith(input, val[0], val[1]);
    else if (Array.isArray(val) && val.length > 0) yield* captureWith(input, val[0], null);
    else throw new JqError(`${typeOf(val)} not a string or array`);
  }
}

function* captureTwoGen(input, [reArg, flArg]) {
  for (const fl of evaluate(flArg.node, input, flArg.env)) {
    for (const re of evaluate(reArg.node, input, reArg.env)) {
      yield* captureWith(input, re, fl);
    }
  }
}

function* scanWith(input, re, flags) {
  for (const m of matches(input, re, flags, false)) {
    if (m.captures.length > 0) yield m.captures.map((c) => c.string);
    else yield m.string;
  }
}

function* scanOneGen(input, [reArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    yield* scanWith(input, re, 'g');
  }
}

function* scanTwoGen(input, [reArg, flArg]) {
  for (const re of evaluate(reArg.node, input, reArg.env)) {
    for (const fl of evaluate(flArg.node, input, flArg.env)) {
      yield* scanWith(input, re, add('g', fl));
    }
  }
}

defineBuiltin({ name: 'capture', arity: 1, gen: captureOneGen });
defineBuiltin({ name: 'capture', arity: 2, gen: captureTwoGen });
defineBuiltin({ name: 'scan', arity: 1, gen: scanOneGen });
defineBuiltin({ name: 'scan', arity: 2, gen: scanTwoGen });
