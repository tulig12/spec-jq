// L44-contains (claim group G04-contains): the containment check shared by contains and inside (L45). jq
// 1.8.2's jv_contains (src/jv.c, src/builtin.c at tag jq-1.8.2), verified case by case against the 1.8.2
// binary — the older builtin.jq wording ("Cannot check whether ... contains a ...") is NOT what 1.8.2
// answers. The check is recursive over arrays and objects; a kind mismatch deep inside the recursion is
// simply "not contained" for that element, never an error — only the outermost call raises, as
// type_error2, "<type> (<a>) and <type> (<b>) cannot have their containment checked".
//
// The recursion is run on an explicit stack, not the JS call stack: jq's limit is 10000 deep, past what
// a recursive JS function survives in this runtime (it overflows around 5000), so a plain recursion would
// crash exactly on the cases the depth limit exists for.

import { JqError } from '../../core/errors.js';
import { hasKey, isObject } from '../../core/value.js';
import { equals } from '../../eval/compare.js';

// jq's depth limit for containment (CVE-2026-40612): a check recursing deeper than this raises.
const MAX_DEPTH = 10000;

/**
 * The answer of a containment check whose two sides are of different kinds: not contained, not an error.
 * Only the outermost call turns this into jq's error; every recursive caller treats it as "not found" and
 * carries on to the next element or key.
 */
export const MISMATCH = Symbol('contains kind mismatch');

/**
 * jq's kind of a value (src/jv.h jv_kind): null, false and true are three separate kinds — so
 * `true | contains(false)` is a kind mismatch and raises, while `false | contains(false)` answers
 * true. The error message still spells both as `boolean`, as typeOf does.
 */
function jqKind(value) {
  if (value === null) return 0;
  if (value === false) return 1;
  if (value === true) return 2;
  if (typeof value === 'number') return 3;
  if (typeof value === 'string') return 4;
  return Array.isArray(value) ? 5 : 6;
}

/** Whether the outermost pair `(a, b)` is a kind mismatch, the one case that raises instead of answering. */
export function isMismatchPair(a, b) {
  if (typeof a === 'string' && typeof b === 'string') return false;
  if (Array.isArray(a) && Array.isArray(b)) return false;
  if (isObject(a) && isObject(b)) return false;
  return jqKind(a) !== jqKind(b);
}

/**
 * Whether `a` contains `b`. Strings: substring. Arrays: every element of `b` is contained in some element
 * of `a`, in order, the first miss ending the check. Objects: every key of `b` (in its own order) is
 * present in `a` with a containing value. Two values of the same other kind: jq's `==`. A kind mismatch
 * anywhere inside answers false for that element. A check recursing deeper than MAX_DEPTH raises
 * 'Containment check too deep'; the depth is counted on every nested check, including the leaf call on a
 * scalar or a string. Callers must have ruled out a top-level mismatch first (isMismatchPair).
 */
export function checkContains(a0, b0) {
  const stack = [{ op: 'check', a: a0, b: b0, depth: 0 }];
  let delivered;
  let hasDelivered = false;
  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    if (frame.op === 'check') {
      const { a, b, depth } = frame;
      if (depth > MAX_DEPTH) throw new JqError('Containment check too deep');
      if (typeof a === 'string' && typeof b === 'string') {
        stack.pop();
        delivered = a.includes(b);
        hasDelivered = true;
      } else if (Array.isArray(a) && Array.isArray(b)) {
        frame.op = 'arrayAll';
        frame.i = 0;
      } else if (isObject(a) && isObject(b)) {
        frame.op = 'objectAll';
        frame.keys = Object.keys(b);
        frame.i = 0;
      } else {
        stack.pop();
        delivered = jqKind(a) === jqKind(b) ? equals(a, b) : false;
        hasDelivered = true;
      }
      continue;
    }
    if (frame.op === 'arrayAll') {
      if (hasDelivered) {
        hasDelivered = false;
        if (delivered === true) frame.i += 1;
        else {
          stack.pop();
          delivered = false;
          hasDelivered = true;
          continue;
        }
      }
      if (frame.i >= frame.b.length) {
        stack.pop();
        delivered = true;
        hasDelivered = true;
        continue;
      }
      stack.push({ op: 'arrayAny', a: frame.a, y: frame.b[frame.i], j: 0, depth: frame.depth });
      continue;
    }
    if (frame.op === 'arrayAny') {
      if (hasDelivered) {
        hasDelivered = false;
        if (delivered === true) {
          stack.pop();
          delivered = true;
          hasDelivered = true;
          continue;
        }
        frame.j += 1;
      }
      if (frame.j >= frame.a.length) {
        stack.pop();
        delivered = false;
        hasDelivered = true;
        continue;
      }
      stack.push({ op: 'check', a: frame.a[frame.j], b: frame.y, depth: frame.depth + 1 });
      continue;
    }
    // frame.op === 'objectAll'
    if (hasDelivered) {
      hasDelivered = false;
      if (delivered === true) frame.i += 1;
      else {
        stack.pop();
        delivered = false;
        hasDelivered = true;
        continue;
      }
    }
    if (frame.i >= frame.keys.length) {
      stack.pop();
      delivered = true;
      hasDelivered = true;
      continue;
    }
    const key = frame.keys[frame.i];
    if (!hasKey(frame.a, key)) {
      stack.pop();
      delivered = false;
      hasDelivered = true;
      continue;
    }
    stack.push({ op: 'check', a: frame.a[key], b: frame.b[key], depth: frame.depth + 1 });
  }
  return delivered;
}
