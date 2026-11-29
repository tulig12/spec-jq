// L49-fromjson: jq's JSON text parser, the value reader of fromjson. It reads one JSON value from the cursor
// on an explicit stack of the containers open, so a text 10000 containers deep parses without growing the call
// stack, and it raises jq's own messages, letter for letter, for every text that is not a value.

import { newObject } from '../../core/value.js';
import { Cursor, QUOTE, SINGLE } from './scan.js';
import {
  CLOSE_ARRAY, CLOSE_OBJECT, COLON, COMMA, OPEN_ARRAY, OPEN_OBJECT,
  isScalarStart, parseScalar,
} from './words.js';

/** The depth limit: an open container counts 1, and an object awaiting its value counts 1 more for the key. */
const MAX_DEPTH = 10000;

/**
 * The parser of one JSON text, on an explicit stack of the containers open. A frame is an array or an object
 * being read, with the state of what comes next and the role of the value it will hold.
 */
class Parser {
  constructor(text) {
    this.cursor = new Cursor(text);
    this.stack = [];
    this.depth = 0;
    this.pending = null;
    this.havePending = false;
    this.pendingKind = 'value';
    this.topValue = null;
    this.trailing = false;
  }

  /** The frame on top of the stack, or null at the top level. */
  top() {
    return this.stack.length === 0 ? null : this.stack[this.stack.length - 1];
  }

  /** Parse the text and return its one value. */
  run() {
    for (;;) {
      if (this.havePending) {
        this.havePending = false;
        if (this.pendingKind === 'key') {
          this.afterKey(this.pending);
          continue;
        }
        if (this.pendingKind === 'extra') {
          this.cursor.failPlain('Unexpected extra JSON values');
        }
        if (this.stack.length === 0) {
          this.topValue = this.pending;
          this.trailing = true;
          continue;
        }
        this.deliver(this.pending);
        continue;
      }
      if (this.trailing) {
        const done = this.trailingToken();
        if (done !== undefined) return done;
        continue;
      }
      this.readToken();
    }
  }

  /**
   * The token after the first value at the top level: the end of the input ends it, a value after it is extra,
   * and any other token is its own error. It returns the value when the input ends, else undefined.
   */
  trailingToken() {
    this.cursor.skipWs();
    if (this.cursor.eof()) return this.topValue;
    const c = this.cursor.peek();
    if (c === COMMA) {
      this.cursor.next();
      this.cursor.fail("Expected value before ','");
    }
    if (c === COLON) {
      this.cursor.next();
      this.cursor.fail("Expected string key before ':'");
    }
    if (c === CLOSE_OBJECT) {
      this.cursor.next();
      this.cursor.fail("Unmatched '}'");
    }
    if (c === CLOSE_ARRAY) {
      this.cursor.next();
      this.cursor.fail("Unmatched ']'");
    }
    this.trailing = false;
    if (c === OPEN_ARRAY || c === OPEN_OBJECT) {
      this.pushContainer(c === OPEN_ARRAY ? 'array' : 'object', 'extra');
    } else {
      const scalar = parseScalar(this.cursor);
      this.pending = scalar.value;
      this.pendingKind = 'extra';
      this.havePending = true;
    }
    return undefined;
  }

  /** Read the next token in the current context: a value, a bracket, or a punctuation error. */
  readToken() {
    this.cursor.skipWs();
    if (this.cursor.eof()) {
      if (this.stack.length === 0) this.cursor.failPlain('Expected JSON value');
      this.cursor.fail('Unfinished JSON term', true);
    }
    const frame = this.top();
    const c = this.cursor.peek();
    if (c === OPEN_ARRAY || c === OPEN_OBJECT) {
      this.openContainer(c, frame);
      return;
    }
    if (isScalarStart(c)) {
      this.scalarToken(frame);
      return;
    }
    if (c === COMMA) {
      this.commaToken(frame);
      return;
    }
    if (c === COLON) {
      this.colonToken(frame);
      return;
    }
    if (c === CLOSE_ARRAY) {
      this.closeArrayToken(frame);
      return;
    }
    // The only token left is the closing brace.
    this.closeObjectToken(frame);
  }

  /** The role of a container opened in the current context: a key candidate of its object, else a value. */
  roleFor(frame) {
    if (frame !== null && frame.kind === 'object' && (frame.state === 'first' || frame.state === 'key')) {
      return 'key';
    }
    return 'value';
  }

  /** Push the container of `kind` with `role`, opening it. */
  pushContainer(kind, role) {
    if (this.depth >= MAX_DEPTH) {
      this.cursor.next();
      this.cursor.fail('Exceeds depth limit for parsing');
    }
    this.cursor.next();
    this.depth += 1;
    if (kind === 'array') this.stack.push({ kind, items: [], state: 'first', role });
    else this.stack.push({ kind, obj: newObject(), key: null, state: 'first', role });
  }

  /** Open the bracket at the cursor: a new container, or an offending value after a value. */
  openContainer(c, frame) {
    if (frame !== null && frame.state === 'sep') {
      this.cursor.next();
      this.cursor.fail('Expected separator between values');
    }
    this.pushContainer(c === OPEN_ARRAY ? 'array' : 'object', this.roleFor(frame));
  }

  /** Read the scalar at the cursor: a value, a key candidate, or an offending value after a value. */
  scalarToken(frame) {
    if (frame !== null && frame.state === 'sep') this.separatorOffender();
    const scalar = parseScalar(this.cursor);
    this.pending = scalar.value;
    this.pendingKind = this.roleFor(frame);
    this.havePending = true;
  }

  /** Read the comma at the cursor: the next element or pair, or a value expected before it. */
  commaToken(frame) {
    this.cursor.next();
    if (frame !== null && frame.kind === 'array' && frame.state === 'sep') {
      frame.state = 'value';
      return;
    }
    if (frame !== null && frame.kind === 'object' && frame.state === 'sep') {
      frame.state = 'key';
      return;
    }
    this.cursor.fail("Expected value before ','");
  }

  /** Read the colon at the cursor: never a separator, and never where a value or key is expected. */
  colonToken(frame) {
    this.cursor.next();
    if (frame !== null && frame.state === 'sep') {
      this.cursor.fail("':' not as part of an object");
    }
    this.cursor.fail("Expected string key before ':'");
  }

  /** Read the closing bracket at the cursor: the array ends, or another element was expected. */
  closeArrayToken(frame) {
    this.cursor.next();
    if (frame !== null && frame.kind === 'array' && frame.state === 'value') {
      this.cursor.fail('Expected another array element');
    }
    if (frame !== null && frame.kind === 'array') {
      const items = frame.items;
      this.stack.pop();
      this.depth -= 1;
      this.pending = items;
      this.pendingKind = frame.role;
      this.havePending = true;
      return;
    }
    this.cursor.fail("Unmatched ']'");
  }

  /** Read the closing brace at the cursor: the object ends, or another pair, or a key, was expected. */
  closeObjectToken(frame) {
    this.cursor.next();
    if (frame !== null && frame.kind === 'object' && frame.state === 'key') {
      this.cursor.fail('Expected another key-value pair');
    }
    if (frame !== null && frame.kind === 'object' && frame.state === 'value') {
      this.cursor.fail("Unmatched '}'");
    }
    if (frame !== null && frame.kind === 'object') {
      const obj = frame.obj;
      this.stack.pop();
      this.depth -= 1;
      this.pending = obj;
      this.pendingKind = frame.role;
      this.havePending = true;
      return;
    }
    if (frame !== null && frame.kind === 'array' && frame.state === 'sep') {
      this.cursor.fail('Objects must consist of key:value pairs');
    }
    this.cursor.fail("Unmatched '}'");
  }

  /** Deliver the completed `value` to the frame on top of the stack. */
  deliver(value) {
    const frame = this.top();
    if (frame.kind === 'array') {
      frame.items.push(value);
      frame.state = 'sep';
    } else {
      frame.obj[frame.key] = value;
      frame.key = null;
      frame.state = 'sep';
      this.depth -= 1;
    }
  }

  /** The token after a key candidate: a colon takes the key, a brace or comma wants a pair, a value wants a separator. */
  afterKey(candidate) {
    const frame = this.top();
    this.cursor.skipWs();
    if (this.cursor.eof()) this.cursor.fail('Unfinished JSON term', true);
    const c = this.cursor.peek();
    if (c === COLON) {
      this.cursor.next();
      if (typeof candidate !== 'string') this.cursor.fail('Object keys must be strings');
      frame.key = candidate;
      frame.state = 'value';
      this.depth += 1;
      return;
    }
    if (c === CLOSE_OBJECT || c === COMMA) {
      this.cursor.next();
      this.cursor.fail('Objects must consist of key:value pairs');
    }
    if (c === CLOSE_ARRAY) {
      this.cursor.next();
      this.cursor.fail("Unmatched ']'");
    }
    this.separatorOffender();
  }

  /** Parse the value after a value, then fail for the missing separator between them. */
  separatorOffender() {
    const c = this.cursor.peek();
    if (c === OPEN_ARRAY || c === OPEN_OBJECT) {
      this.cursor.next();
      this.cursor.fail('Expected separator between values');
    }
    const isWord = c !== QUOTE && c !== SINGLE;
    const scalar = parseScalar(this.cursor);
    if (isWord && !scalar.atEof) this.cursor.next();
    this.cursor.fail('Expected separator between values', scalar.atEof);
  }
}

/** Parse the JSON text `text` and return its one value. */
export function parseJson(text) {
  return new Parser(text).run();
}
