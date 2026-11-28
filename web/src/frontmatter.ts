// A team's file is YAML frontmatter between `---` lines, then the person's
// words. Save changes only the keys the person changed and keeps the rest,
// as Weft's desktop app does. The frontmatter Weft writes is plain block
// YAML: mappings, lists, and one-line values. Anything else does not read
// here, and the file is left to Edit files.

export type Yaml = string | number | boolean | null | Yaml[] | Map;
/** A mapping, its keys in the order the file has them. */
export type Map = { kind: 'map'; entries: [string, Yaml][] };

/** A value as Save sets it, as JSON says it. */
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

class Unread extends Error {}

/** The frontmatter and the words after it; null when the file has none. */
export function split(text: string): [front: string, body: string] | null {
  if (!text.startsWith('---\n')) return null;
  const rest = text.slice(4);
  if (rest.startsWith('---\n')) return ['', rest.slice(4)];
  const at = rest.indexOf('\n---\n');
  if (at >= 0) return [rest.slice(0, at + 1), rest.slice(at + 5)];
  if (rest.endsWith('\n---')) return [rest.slice(0, rest.length - 3), ''];
  return null;
}

const map = (entries: [string, Yaml][] = []): Map => ({ kind: 'map', entries });
const isMap = (v: Yaml | undefined): v is Map => typeof v === 'object' && v !== null && !Array.isArray(v);

interface Line {
  indent: number;
  text: string;
}

/** The frontmatter read; throws what does not read. */
export function parse(front: string): Map {
  const lines: Line[] = [];
  for (const raw of front.split('\n')) {
    if (raw.includes('\t')) throw new Unread('tab');
    const text = raw.trimEnd();
    const trimmed = text.trimStart();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    lines.push({ indent: text.length - trimmed.length, text: trimmed });
  }
  if (lines.length === 0) return map();
  const at = { i: 0 };
  const v = block(lines, at, lines[0].indent);
  if (at.i < lines.length || !isMap(v)) throw new Unread('shape');
  return v;
}

const isItem = (t: string) => t === '-' || t.startsWith('- ');

/** The key a line starts with, and what follows its colon. */
function keyOf(t: string): [string, string] | null {
  const m = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s#'"[\]{},&*!|>%@`-][^:#]*?|-[^\s:#][^:#]*?)\s*:(?:\s+(.*))?$/.exec(t);
  if (!m) return null;
  const key = m[1].startsWith('"') || m[1].startsWith("'") ? String(scalar(m[1])) : m[1];
  return [key, m[2] ?? ''];
}

function block(lines: Line[], at: { i: number }, indent: number): Yaml {
  return isItem(lines[at.i].text) ? list(lines, at, indent) : mapping(lines, at, indent);
}

function mapping(lines: Line[], at: { i: number }, indent: number): Map {
  const out = map();
  while (at.i < lines.length && lines[at.i].indent === indent && !isItem(lines[at.i].text)) {
    const kv = keyOf(lines[at.i].text);
    if (!kv) throw new Unread(lines[at.i].text);
    const [key, rest] = kv;
    at.i++;
    let value: Yaml;
    if (rest !== '') value = inline(rest);
    else if (at.i < lines.length && lines[at.i].indent > indent) value = block(lines, at, lines[at.i].indent);
    // A list may sit under its key at the key's own indent.
    else if (at.i < lines.length && lines[at.i].indent === indent && isItem(lines[at.i].text)) value = list(lines, at, indent);
    else value = null;
    if (out.entries.some(([k]) => k === key)) throw new Unread(`twice: ${key}`);
    out.entries.push([key, value]);
  }
  if (at.i < lines.length && lines[at.i].indent > indent) throw new Unread(lines[at.i].text);
  return out;
}

function list(lines: Line[], at: { i: number }, indent: number): Yaml[] {
  const out: Yaml[] = [];
  while (at.i < lines.length && lines[at.i].indent === indent && isItem(lines[at.i].text)) {
    const content = lines[at.i].text.slice(1).trimStart();
    if (content === '') {
      at.i++;
      out.push(at.i < lines.length && lines[at.i].indent > indent ? block(lines, at, lines[at.i].indent) : null);
    } else if (isItem(content) || keyOf(content)) {
      // What follows `- ` is a block of its own, at the column it starts in.
      const column = indent + lines[at.i].text.length - content.length;
      lines[at.i] = { indent: column, text: content };
      out.push(block(lines, at, column));
    } else {
      out.push(inline(content));
      at.i++;
    }
  }
  return out;
}

/** A value on its key's line: a scalar, or a flow list or mapping. */
function inline(text: string): Yaml {
  const t = stripComment(text);
  if (t.startsWith('[')) {
    if (!t.endsWith(']')) throw new Unread(t);
    return parts(t.slice(1, -1)).map(inline);
  }
  if (t.startsWith('{')) {
    if (!t.endsWith('}')) throw new Unread(t);
    return map(parts(t.slice(1, -1)).map((p) => {
      const kv = keyOf(p);
      if (!kv) throw new Unread(p);
      return [kv[0], kv[1] === '' ? null : inline(kv[1])];
    }));
  }
  if (t === '|' || t === '>' || /^[|>][-+0-9]*$/.test(t) || t.startsWith('&') || t.startsWith('*') || t.startsWith('!')) throw new Unread(t);
  return scalar(t);
}

/** A flow collection's items, split at commas outside quotes. */
function parts(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: string | null = null;
  for (const c of text) {
    if (quote) {
      cur += c;
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
      cur += c;
    } else if (c === '[' || c === '{') throw new Unread('nested flow');
    else if (c === ',') {
      out.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function stripComment(text: string): string {
  if (text.startsWith('"') || text.startsWith("'")) return text.trim();
  const at = text.search(/\s#/);
  return (at >= 0 ? text.slice(0, at) : text).trim();
}

function scalar(t: string): Yaml {
  if (t.startsWith("'")) {
    if (!t.endsWith("'") || t.length < 2) throw new Unread(t);
    return t.slice(1, -1).replaceAll("''", "'");
  }
  if (t.startsWith('"')) {
    try {
      return JSON.parse(t) as string;
    } catch {
      throw new Unread(t);
    }
  }
  if (t === '' || t === '~' || /^(null|Null|NULL)$/.test(t)) return null;
  if (/^(true|True|TRUE)$/.test(t)) return true;
  if (/^(false|False|FALSE)$/.test(t)) return false;
  if (/^[-+]?[0-9]+$/.test(t)) return Number(t);
  if (/^[-+]?(\.[0-9]+|[0-9]+(\.[0-9]*)?)([eE][-+]?[0-9]+)?$/.test(t)) return Number(t);
  return t;
}

/** A string as it can stand plain, else quoted. */
function str(s: string): string {
  if (/[\n\r\t\u0000-\u001f\u007f]/.test(s)) return JSON.stringify(s);
  const plain =
    s !== '' &&
    s === s.trim() &&
    !/^[-?:,[\]{}#&*!|>'"%@`]/.test(s) &&
    !/: |:$| #/.test(s) &&
    typeof scalar(s) === 'string';
  return plain ? s : `'${s.replaceAll("'", "''")}'`;
}

function line(v: Yaml): string {
  if (v === null) return 'null';
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  if (typeof v === 'string') return str(v);
  if (Array.isArray(v)) return '[]';
  return '{}';
}

/** Block YAML for a mapping, two spaces a level, lists under their key. */
export function emit(m: Map, indent = ''): string {
  let out = '';
  for (const [k, v] of m.entries) {
    const key = `${indent}${str(k)}:`;
    if (isMap(v) && v.entries.length > 0) out += `${key}\n${emit(v, `${indent}  `)}`;
    else if (Array.isArray(v) && v.length > 0) out += `${key}\n${items(v, indent)}`;
    else out += `${key} ${line(v)}\n`;
  }
  return out;
}

function items(list: Yaml[], indent: string): string {
  let out = '';
  for (const v of list) {
    if (isMap(v) && v.entries.length > 0) {
      const inner = emit(v, `${indent}  `);
      out += `${indent}- ${inner.slice(indent.length + 2)}`;
    } else if (Array.isArray(v) && v.length > 0) {
      out += `${indent}-\n${items(v, `${indent}  `)}`;
    } else out += `${indent}- ${line(v)}\n`;
  }
  return out;
}

/** JSON as YAML: an object is a mapping in its keys' order. */
export function fromJson(v: Json): Yaml {
  if (Array.isArray(v)) return v.map(fromJson);
  if (v !== null && typeof v === 'object') return map(Object.entries(v).map(([k, x]) => [k, fromJson(x)]));
  return v;
}

/** The file with its frontmatter changed: each key set (a dotted key
 * reaching into a mapping, `limits.agents_at_once`) or taken out with no
 * value, and its words replaced when given. What it does not name stays.
 * Null when its frontmatter does not read. Nothing set and no words: the
 * file as it was. */
export function edit(text: string, sets: [string, Json | undefined][], body?: string | null): string | null {
  const parts = split(text);
  if (!parts) return null;
  const [front, kept] = parts;
  let root: Map;
  try {
    root = parse(front);
  } catch {
    return null;
  }
  if (sets.length === 0 && (body === undefined || body === null)) return text;
  for (const [key, value] of sets) {
    const keys = key.split('.');
    const last = keys.pop()!;
    let at = root;
    for (const k of keys) {
      const found = at.entries.find(([x]) => x === k);
      if (found && isMap(found[1])) at = found[1];
      else {
        const made = map();
        if (found) found[1] = made;
        else at.entries.push([k, made]);
        at = made;
      }
    }
    const i = at.entries.findIndex(([x]) => x === last);
    if (value === undefined) {
      if (i >= 0) at.entries.splice(i, 1);
    } else if (i >= 0) at.entries[i][1] = fromJson(value);
    else at.entries.push([last, fromJson(value)]);
  }
  // A mapping emptied by what was taken out goes too.
  root.entries = root.entries.filter(([, v]) => !(isMap(v) && v.entries.length === 0));
  const words = body === undefined || body === null ? kept : `\n${body.trim()}\n`;
  return `---\n${emit(root)}---\n${words}`;
}

/** The frontmatter as JSON, for reading back what Save would write. */
export function toJson(v: Yaml): Json {
  if (Array.isArray(v)) return v.map(toJson);
  if (isMap(v)) return Object.fromEntries(v.entries.map(([k, x]) => [k, toJson(x)]));
  return v;
}
