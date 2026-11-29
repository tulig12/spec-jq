// L57-formats: `@name`, `@name "...\(e)..."`, the builtin format(f), and the formats @text, @json, @html, @uri and
// @urid (DESIGN.md "Leaves"). A format is a function of the input; the Format node looks it up by name at run time,
// so an unknown name is a runtime error, not a compile error, and a string after a format is a template whose
// interpolations are each piped through the format.

import { dump } from '../core/dump.js';
import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { describe } from '../core/messages.js';
import { defineBuiltin, defineFormat, defineNode, defineSyntax, formatOf } from '../core/registry.js';
import { parseTemplate, renderText } from './basics.js';

// UTF-8, written by hand: TextEncoder and TextDecoder are WHATWG globals, not ES built-ins, and the gate refuses
// them, so a format that reads or writes UTF-8 bytes does it here.

/** The UTF-8 bytes of the code point `cp`. */
function utf8Encode(cp) {
  if (cp < 0x80) return [cp];
  if (cp < 0x800) return [0xc0 | (cp >> 6), 0x80 | (cp & 0x3f)];
  if (cp < 0x10000) return [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f)];
  return [0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f)];
}

/** The string of the UTF-8 bytes `bytes`, or null when they are not valid UTF-8 (strict: no overlong form, no surrogate, nothing past U+10FFFF). */
function utf8Decode(bytes) {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    if (b < 0x80) {
      out += String.fromCodePoint(b);
      i += 1;
      continue;
    }
    let len;
    let cp;
    let min;
    if (b >= 0xc2 && b <= 0xdf) { len = 2; cp = b & 0x1f; min = 0x80; }
    else if (b >= 0xe0 && b <= 0xef) { len = 3; cp = b & 0x0f; min = 0x800; }
    else if (b >= 0xf0 && b <= 0xf4) { len = 4; cp = b & 0x07; min = 0x10000; }
    else return null;
    if (i + len > bytes.length) return null;
    for (let j = 1; j < len; j += 1) {
      const c = bytes[i + j];
      if (c < 0x80 || c > 0xbf) return null;
      cp = (cp << 6) | (c & 0x3f);
    }
    if (cp < min || (cp >= 0xd800 && cp <= 0xdfff) || cp > 0x10ffff) return null;
    out += String.fromCodePoint(cp);
    i += len;
  }
  return out;
}

/** @text: the input as string interpolation writes it: a string as it is, anything else as its jq JSON text. */
function formatText(input) {
  return renderText(input);
}

/** @json: the input's jq JSON text. */
function formatJson(input) {
  return dump(input);
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

/** @html: the input as @text, with the five characters HTML escapes. */
function formatHtml(input) {
  let out = '';
  for (const ch of renderText(input)) out += HTML_ESCAPES[ch] ?? ch;
  return out;
}

/** Whether the code point `cp` is an unreserved URI character, one @uri leaves alone. */
function isUnreserved(cp) {
  return (cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a) || (cp >= 0x30 && cp <= 0x39)
    || cp === 0x2d || cp === 0x5f || cp === 0x2e || cp === 0x7e;
}

/** @uri: the input as @text, percent-encoded: only the unreserved characters stay, every other UTF-8 byte as %XX in upper-case hex. */
function formatUri(input) {
  let out = '';
  for (const ch of renderText(input)) {
    const cp = ch.codePointAt(0);
    if (isUnreserved(cp)) {
      out += ch;
      continue;
    }
    for (const b of utf8Encode(cp)) out += `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

/** @urid: the input as @text, percent-decoded: each %XX a byte, the bytes read back as strict UTF-8. */
function formatUrid(input) {
  const text = renderText(input);
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '%') {
      const hex = text.slice(i + 1, i + 3);
      if (!/^[0-9a-fA-F]{2}$/.test(hex)) throw new JqError(`${describe(input)} is not a valid uri encoding`);
      bytes.push(parseInt(hex, 16));
      i += 2;
      continue;
    }
    const cp = text.codePointAt(i);
    for (const b of utf8Encode(cp)) bytes.push(b);
    if (cp > 0xffff) i += 1;
  }
  const decoded = utf8Decode(bytes);
  if (decoded === null) throw new JqError(`${describe(input)} is not a valid uri encoding`);
  return decoded;
}

/** `@name` or `@name "..."`: a format alone, or a template whose interpolations are each piped through the format. */
function parseFormat(p, token) {
  const name = token.value;
  if (p.at('string')) {
    return parseTemplate(p, p.next(), (node) => ({ kind: 'Pipe', left: node, right: { kind: 'Format', name } }));
  }
  return { kind: 'Format', name };
}

/** The Format node: the format of `node.name` applied to the input; an unknown name is a runtime error. */
function* evaluateFormat(node, input) {
  const fn = formatOf(node.name);
  if (fn === undefined) throw new JqError(`${node.name} is not a valid format`);
  yield fn(input);
}

/** format(f): each output of f on the input names a format, applied to the input in turn. */
function* formatBuiltin(input, args, _env) {
  for (const value of evaluate(args[0].node, input, args[0].env)) {
    if (typeof value !== 'string') throw new JqError(`${describe(value)} is not a valid format`);
    const fn = formatOf(value);
    if (fn === undefined) throw new JqError(`${value} is not a valid format`);
    yield fn(input);
  }
}

defineSyntax('prefix', 'format', parseFormat);
defineNode('Format', evaluateFormat);
defineBuiltin({ name: 'format', arity: 1, gen: formatBuiltin });
defineFormat('text', formatText);
defineFormat('json', formatJson);
defineFormat('html', formatHtml);
defineFormat('uri', formatUri);
defineFormat('urid', formatUrid);
