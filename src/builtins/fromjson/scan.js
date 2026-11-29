// L49-fromjson: the cursor over the JSON text and the scanners for its tokens. The cursor tracks the position of
// the last character consumed, as jq's scanner does: the line, and the 1-based UTF-8 byte column on it (a newline
// moves to the next line, column 0; any other character adds its byte length). A leading byte-order mark is
// skipped and counts for nothing. Every error is a JqError whose value is jq's message, letter for letter, the
// input quoted verbatim (a NUL cuts it short, as a C string would).

import { JqError } from '../../core/errors.js';

const BOM = 0xfeff;
export const QUOTE = 0x22; // "
export const SINGLE = 0x27; // '
const BACKSLASH = 0x5c; // \
const NEWLINE = 0x0a;

/** The UTF-8 byte length of the code point `cp`. */
function utf8Size(cp) {
  if (cp < 0x80) return 1;
  if (cp < 0x800) return 2;
  return cp < 0x10000 ? 3 : 4;
}

/** The cursor over the JSON text, tracking the position of the last character consumed. */
export class Cursor {
  constructor(text) {
    this.text = text;
    this.i = 0;
    this.line = 1;
    this.col = 0;
    if (text.charCodeAt(0) === BOM) this.i = 1;
  }

  /** Whether the cursor is at the end of the text. */
  eof() {
    return this.i >= this.text.length;
  }

  /** The code unit at the cursor, or -1 at the end. */
  peek() {
    return this.eof() ? -1 : this.text.charCodeAt(this.i);
  }

  /** Consume the code point at the cursor and return it, or -1 at the end. */
  next() {
    if (this.eof()) return -1;
    const cp = this.text.codePointAt(this.i);
    this.i += cp > 0xffff ? 2 : 1;
    if (cp === NEWLINE) {
      this.line += 1;
      this.col = 0;
    } else {
      this.col += utf8Size(cp);
    }
    return cp;
  }

  /** Skip JSON whitespace: space, tab, newline, carriage return. */
  skipWs() {
    for (;;) {
      const c = this.peek();
      if (c === 0x20 || c === 0x09 || c === NEWLINE || c === 0x0d) this.next();
      else return;
    }
  }

  /** The input as jq quotes it in an error: verbatim, cut short at a NUL, as a C string would. */
  quoted() {
    const cut = this.text.indexOf('\0');
    return cut === -1 ? this.text : this.text.slice(0, cut);
  }

  /** Throw jq's error for `detail` at the current position, `at EOF` when it is at the end of the input. */
  fail(detail, atEof = false) {
    const at = atEof ? ' at EOF' : '';
    throw new JqError(`${detail}${at} at line ${this.line}, column ${this.col} (while parsing '${this.quoted()}')`);
  }

  /** Throw jq's error for `detail` with no position. */
  failPlain(detail) {
    throw new JqError(`${detail} (while parsing '${this.quoted()}')`);
  }
}

/** Whether the code unit `c` ends a word token: whitespace, or one of , } ] : [ { ". */
function isTerminator(c) {
  return c === 0x20 || c === 0x09 || c === NEWLINE || c === 0x0d
    || c === 0x2c || c === 0x7d || c === 0x5d || c === 0x3a
    || c === 0x5b || c === 0x7b || c === QUOTE;
}

/**
 * Scan a word token (a number or a literal) at the cursor. It consumes the word and one character of lookahead,
 * the terminator that ends it, and returns the word's text with whether the end of the input ended it.
 */
export function scanWord(cursor) {
  const start = cursor.i;
  for (;;) {
    if (cursor.eof()) return { text: cursor.text.slice(start, cursor.i), atEof: true };
    if (isTerminator(cursor.peek())) {
      // The terminator stays unread: the parser needs it, and only an error consumes it as lookahead.
      return { text: cursor.text.slice(start, cursor.i), atEof: false };
    }
    cursor.next();
  }
}

const INVALID_STRING = 'Invalid string literal; expected ", but got \'';

/**
 * Scan a single-quoted string at the cursor. It always fails: jq reads a `'` where a value is expected as the
 * start of a string it never accepts, and reports where the string, its closer or the word after it ends.
 */
export function scanSingleQuoted(cursor) {
  cursor.next();
  for (;;) {
    if (cursor.eof()) cursor.fail(INVALID_STRING, true);
    const c = cursor.peek();
    if (c === SINGLE) {
      cursor.next();
      break;
    }
    if (isTerminator(c)) {
      cursor.next();
      cursor.fail(INVALID_STRING);
    }
    cursor.next();
  }
  if (cursor.eof()) cursor.fail(INVALID_STRING, true);
  if (isTerminator(cursor.peek())) {
    cursor.next();
    cursor.fail(INVALID_STRING);
  }
  const word = scanWord(cursor);
  if (!word.atEof) cursor.next();
  cursor.fail(INVALID_STRING, word.atEof);
}

const INVALID_ESCAPE = 'Invalid escape';
const INVALID_U_ESCAPE = 'Invalid \\uXXXX escape';
const INVALID_U_CHARS = 'Invalid characters in \\uXXXX escape';
const INVALID_SURROGATE = 'Invalid \\uXXXX\\uXXXX surrogate pair escape';
const CONTROL_CHARS = 'Invalid string: control characters from U+0000 through U+001F must be escaped';
const UNFINISHED_STRING = 'Unfinished string';

// The escape letters jq accepts after a backslash, and the character each stands for, in the same order.
const ESCAPE_LETTERS = '"\\/bfnrt';
const ESCAPE_VALUES = '"\\/\b\f\n\r\t';

/** Whether the code unit `c` is a hexadecimal digit. */
function isHex(c) {
  return (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x46) || (c >= 0x61 && c <= 0x66);
}

/** The value of the hexadecimal digit `c`. */
function hexValue(c) {
  if (c >= 0x30 && c <= 0x39) return c - 0x30;
  if (c >= 0x41 && c <= 0x46) return c - 0x41 + 10;
  return c - 0x61 + 10;
}

/** The index of the string's closing quote at or after `from`, or -1. A quote preceded by an odd run of backslashes is escaped, not the closer. */
function closingQuote(text, from) {
  for (let i = from; i < text.length; i += 1) {
    if (text.charCodeAt(i) !== QUOTE) continue;
    let count = 0;
    let j = i - 1;
    while (j >= 0 && text.charCodeAt(j) === BACKSLASH) {
      count += 1;
      j -= 1;
    }
    if (count % 2 === 0) return i;
  }
  return -1;
}

/**
 * Read four hexadecimal digits at the cursor. It returns their value, or null when they are not all
 * hexadecimal, or when a quote or a backslash cuts the read short (the first content error, deferred through
 * `defer`). A backslash ends the four without being read: the main loop reads it as a new escape, so the quote
 * after it is not the closer. Whether the four are cut short or merely not all hexadecimal is the room the
 * escape had: under six characters from its backslash to the closer, it is cut short. The end of the input is
 * the unfinished string.
 */
function readHex4(cursor, cutDetail, badDetail, defer) {
  const backslashIdx = cursor.i - 2;
  let value = 0;
  let bad = false;
  for (let n = 0; n < 4; n += 1) {
    if (cursor.eof()) cursor.fail(UNFINISHED_STRING, true);
    if (cursor.peek() === QUOTE) {
      defer(cutDetail);
      return null;
    }
    if (cursor.peek() === BACKSLASH) {
      const close = closingQuote(cursor.text, cursor.i);
      const region = close === -1 ? 6 : close - backslashIdx;
      defer(region < 6 ? cutDetail : badDetail);
      return null;
    }
    const c = cursor.next();
    if (isHex(c)) value = value * 16 + hexValue(c);
    else bad = true;
  }
  if (bad) {
    defer(badDetail);
    return null;
  }
  return value;
}

/**
 * Read the low surrogate escape a high surrogate escape requires: a backslash, a `u`, four hexadecimal digits
 * that are a low surrogate. Anything else is the first content error, deferred; the string reports it at its
 * closing quote. The end of the input is the unfinished string.
 */
function scanLowSurrogate(cursor, high, defer) {
  if (cursor.eof()) cursor.fail(UNFINISHED_STRING, true);
  if (cursor.peek() !== BACKSLASH) {
    defer(INVALID_SURROGATE);
    return '';
  }
  cursor.next();
  if (cursor.eof()) cursor.fail(UNFINISHED_STRING, true);
  if (cursor.peek() !== 0x75) {
    // 'u'
    defer(INVALID_SURROGATE);
    return '';
  }
  cursor.next();
  const low = readHex4(cursor, INVALID_SURROGATE, INVALID_SURROGATE, defer);
  if (low === null) return '';
  if (low < 0xdc00 || low > 0xdfff) {
    defer(INVALID_SURROGATE);
    return '';
  }
  return String.fromCharCode(high, low);
}

/**
 * Read the `\u` escape the cursor has consumed the `u` of. It returns the character the escape stands for: a
 * lone low surrogate reads as U+FFFD, and a high surrogate reads its low surrogate after it.
 */
function scanUnicode(cursor, defer) {
  const code = readHex4(cursor, INVALID_U_ESCAPE, INVALID_U_CHARS, defer);
  if (code === null) return '';
  if (code >= 0xd800 && code <= 0xdbff) return scanLowSurrogate(cursor, code, defer);
  if (code >= 0xdc00 && code <= 0xdfff) return '�';
  return String.fromCharCode(code);
}

/**
 * Scan the escape after the backslash the cursor has consumed. It returns the characters the escape stands
 * for (nothing for one jq rejects), and reports a bad escape through `defer`, which records the first content
 * error of the string.
 */
function scanEscape(cursor, defer) {
  if (cursor.eof()) cursor.fail(UNFINISHED_STRING, true);
  const c = cursor.next();
  if (c < 0x80) {
    const at = ESCAPE_LETTERS.indexOf(String.fromCharCode(c));
    if (at !== -1) return ESCAPE_VALUES[at];
  }
  if (c !== 0x75) {
    // 'u'
    defer(INVALID_ESCAPE);
    return '';
  }
  return scanUnicode(cursor, defer);
}

/**
 * Scan the double-quoted string at the cursor and return the string it holds. The first content error of the
 * string (a bad escape, a bad `\u` escape, a bad surrogate pair, a raw control character) is reported at the
 * string's closing quote; the end of the input before it is the unfinished string.
 */
export function scanString(cursor) {
  cursor.next();
  let out = '';
  let deferred = null;
  const defer = (detail) => {
    if (deferred === null) deferred = detail;
  };
  for (;;) {
    if (cursor.eof()) cursor.fail(UNFINISHED_STRING, true);
    const c = cursor.peek();
    if (c === QUOTE) {
      cursor.next();
      if (deferred !== null) cursor.fail(deferred);
      return out;
    }
    if (c === BACKSLASH) {
      cursor.next();
      out += scanEscape(cursor, defer);
      continue;
    }
    const cp = cursor.next();
    if (cp < 0x20 && deferred === null) deferred = CONTROL_CHARS;
    out += cp >= 0xd800 && cp <= 0xdfff ? '�' : String.fromCodePoint(cp);
  }
}
