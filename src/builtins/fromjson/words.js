// L49-fromjson: the scalar tokens of the JSON text: the punctuation that delimits them, and the string or
// word at the cursor. A word is a literal, a number read as a double (one that overflows reading as an
// infinity), or jq's error for it: a word that starts like a literal is an invalid literal, any other an
// invalid number. The words nan and inf read as NaN and the largest double.

import { QUOTE, SINGLE, scanSingleQuoted, scanString, scanWord } from './scan.js';

export const OPEN_ARRAY = 0x5b; // [
export const OPEN_OBJECT = 0x7b; // {
export const CLOSE_ARRAY = 0x5d; // ]
export const CLOSE_OBJECT = 0x7d; // }
export const COMMA = 0x2c; // ,
export const COLON = 0x3a; // :

/** Whether the code unit `c` starts a value that is not a container: anything but a bracket or punctuation. */
export function isScalarStart(c) {
  return c !== OPEN_ARRAY && c !== OPEN_OBJECT && c !== CLOSE_ARRAY
    && c !== CLOSE_OBJECT && c !== COMMA && c !== COLON;
}

/** A number jq's parser reads: strtod's shape, a sign, digits, a dot, an exponent. */
const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

/**
 * The value of the word `word` (its text, and whether the end of the input ended it), or jq's error for it.
 * The words true, false and null are literals; a number is a double, one that overflows reading as an infinity;
 * nan and inf, in any case, read as NaN and the largest double. A word that starts like a literal is an invalid
 * literal, any other an invalid number.
 */
function classifyWord(cursor, word) {
  const text = word.text;
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null') return null;
  if (NUMBER.test(text)) {
    return Number(text);
  }
  const lower = text.toLowerCase();
  const bare = lower.startsWith('+') || lower.startsWith('-') ? lower.slice(1) : lower;
  if (bare === 'nan') return NaN;
  if (bare === 'inf' || bare === 'infinity') {
    return lower.startsWith('-') ? -Number.MAX_VALUE : Number.MAX_VALUE;
  }
  const literal = text.startsWith('t') || text.startsWith('f') || text.startsWith('nu');
  if (!word.atEof) cursor.next();
  cursor.fail(literal ? 'Invalid literal' : 'Invalid numeric literal', word.atEof);
  return null;
}

/**
 * Parse the string or word at the cursor, a value that is not a container. It returns the value with whether a
 * word ended at the end of the input. A single-quoted string always fails.
 */
export function parseScalar(cursor) {
  const c = cursor.peek();
  if (c === QUOTE) return { value: scanString(cursor), atEof: false };
  // A single-quoted string always fails, so scanSingleQuoted never returns.
  if (c === SINGLE) scanSingleQuoted(cursor);
  const word = scanWord(cursor);
  return { value: classifyWord(cursor, word), atEof: word.atEof };
}
