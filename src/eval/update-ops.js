// L31-update-ops: arithmetic update-assignment `+=`, `-=`, `*=`, `/=`, `%=` and `//=` (DESIGN.md "Leaves"),
// after jq-1.8.2's gen_update / gen_definedor_assign (src/parser.y) and _modify (src/builtin.jq).
//
// jq compiles `a += b` as: duplicate the input, evaluate `b` ONCE on the original input, store it in a fresh
// variable, then `_modify(a; . + $b)` — and `a //= b` the same with `. // $b`. So:
// - the RHS sees the ORIGINAL input, never the value at the path: `.foo += .foo` on {"foo":2} is {"foo":4},
//   and `.[] //= .[0]` gives "hello" for a false element;
// - the RHS is evaluated even when the left side is truthy: `.a //= error("x")` on {"a":1} raises "x";
// - each output of the RHS forks a whole _modify run: `.a += (2,3)` yields {"a":3} then {"a":4};
// - an empty RHS yields nothing at all: `.a += empty` has no output (it does NOT delete the path);
// - inside _modify only the first output of the update is kept, an error aborts with no output, and a path
//   the update leaves empty is deleted at the end; the update `. <op> $b` always yields exactly one value
//   or throws, so no delete ever happens here — but reusing L29's Update keeps every edge identical.
// All of it probed on real jq 1.8.2.

import { evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';

const OPS = { '+=': '+', '-=': '-', '*=': '*', '/=': '/', '%=': '%' };

function updateFn(op, rhs) {
  const value = { kind: 'Literal', value: rhs };
  if (op === '//=') return { kind: 'Alternative', left: { kind: 'Identity' }, right: value };
  return { kind: 'Binary', op: OPS[op], left: { kind: 'Identity' }, right: value };
}

function* evaluateUpdateOp(node, input, env) {
  for (const rhs of evaluate(node.right, input, env)) {
    yield* evaluate({ kind: 'Update', left: node.left, right: updateFn(node.op, rhs) }, input, env);
  }
}

function parseUpdateOp(op) {
  return (p, left, token) => ({ kind: 'UpdateOp', op, left, right: p.parseRight(token) });
}

for (const op of ['+=', '-=', '*=', '/=', '%=', '//=']) defineSyntax('infix', op, parseUpdateOp(op));
defineNode('UpdateOp', evaluateUpdateOp);
