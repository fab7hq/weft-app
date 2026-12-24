// The Eval view as the machine sends it (`read eval_view`): one item per line,
// what to look at first, then what is settled. What an item means is the
// machine's; here each kind gets its one mark and colour, and the view knows
// which item is chosen and where it stands among the others.
import type { Progress } from './progress';
import type { NotRead } from './skip';

export type Kind = 'before' | 'look' | 'unsettled' | 'unchecked' | 'settled';

/** What one read said of an item. */
export interface Read {
  who: string;
  said: string;
}

export interface Item {
  key: string;
  kind: Kind;
  /** The line in the list. */
  text: string;
  count: number;
  /** One per read, filled when that read agrees. */
  dots: boolean[];
  /** It is being read again: no dots yet. */
  again: boolean;
  /** The detail's first line, after the mark. */
  head: string;
  big: string;
  why: string[];
  /** How sure, beside the dots. */
  sure: string;
  /** What the agent said of it, in its own words. */
  said: string | null;
  /** What would settle it. */
  check: string | null;
  /** The changes whose lines show it. */
  windows: string[];
  reads: Read[];
  /** The checks the change took out of a test, a line each. */
  gone?: string[];
  /** The rule of the project it goes against, or that settled it before and has changed since. */
  rule?: Rule | null;
}

/** A rule an item names: where it is written (`AGENTS.md`, `docs/security.md, as it was on 10 Nov`), and its words. */
export interface Rule {
  label: string;
  quote: string;
}

/** The rule an item names, as its block shows it: its label, then its words in quotes; none when it names none. */
export function ruleOf(item: Item): { label: string; quote: string } | null {
  const r = item.rule;
  return r && (r.label || r.quote) ? { label: r.label, quote: quoted(r.quote) } : null;
}

/** Words set in quotes. */
export const quoted = (s: string) => `“${s}”`;

/** What a message field holds once a finding is quoted in it: after what was there, a line of its own to go on from. */
export function quoteInto(held: string, words: string): string {
  const before = held.trimEnd();
  return `${before && `${before}\n\n`}${words.split('\n').map((l) => `> ${l}`).join('\n')}\n`;
}

/** An Eval's three facts, as the machine says them now, and what the person may do with it. */
export interface Head {
  n: number;
  /** `claude’s work to 11:24 · 3 files`. */
  scope: string;
  /** How its agent stands, where that is known. */
  agent: string | null;
  eval: string;
  reading: boolean;
  /** It ended with nothing read. */
  failed?: boolean;
  seal: string;
  may_seal: boolean;
  /** Rejected, so the work may be put back. */
  may_undo: boolean;
  /** What it counted and did not read. */
  not_read: NotRead[];
}

export interface Line {
  n: number | null;
  text: string;
  /** A read quoted it. */
  lit: boolean;
}

export interface Lines {
  path: string;
  lines: Line[];
}

export interface Payload {
  eval_id: string;
  title: string;
  closed: boolean;
  headline: string;
  /** While it runs, before the first read is in. */
  waiting: boolean;
  items: Item[];
  lines: Record<string, Lines>;
  progress: Progress | null;
  /** Why it ended with nothing read, a sentence each. */
  failed?: { said: string[] } | null;
}

/** Each kind's shape. */
export const MARK: Record<Kind, string> = { before: '↺', look: '■', unsettled: '◆', unchecked: '?', settled: '●' };

/** Each kind's colour, a `--fab7-` token: on its mark and its dots, never on a whole line. */
export const COLOUR: Record<Kind, string> = { before: 'teal', look: 'amber', unsettled: 'accent', unchecked: 'text', settled: 'muted' };

/** The style that colours a kind's mark and dots. */
export const tint = (k: Kind) => ({ '--c': `var(--fab7-${COLOUR[k]})` });

export const toLookAt = (k: Kind) => k !== 'settled' && k !== 'unchecked';

/** What to look at, what no reading could tell, then what is settled, each in the order sent. */
export function sections(items: Item[]): { look: Item[]; unchecked: Item[]; settled: Item[] } {
  return { look: items.filter((i) => toLookAt(i.kind)), unchecked: items.filter((i) => i.kind === 'unchecked'), settled: items.filter((i) => i.kind === 'settled') };
}

/** The item asked for, else the first. */
export function chosen(items: Item[], key?: string): Item | null {
  return items.find((i) => i.key === key) ?? items[0] ?? null;
}

/** Where an item stands: one to look at among those to look at, a settled one among all. */
export function place(items: Item[], item: Item): { k: number; n: number } {
  const among = toLookAt(item.kind) ? items.filter((i) => toLookAt(i.kind)) : items;
  return { k: among.findIndex((i) => i.key === item.key) + 1, n: among.length };
}

/** What a line shows at its end: its dots, that it is being read again, or nothing. */
export function aside(item: Item): { dots: boolean[] } | { again: true } | null {
  if (item.again) return { again: true };
  return item.dots.length > 0 ? { dots: item.dots } : null;
}

/** The view's pages, by the place its address holds. */
export type Page = { name: 'list' } | { name: 'item'; key: string } | { name: 'lines'; key: string };

export const toItem = (key: string) => `i:${key}`;
export const toLines = (key: string) => `l:${key}`;

export function pageOf(at: string | undefined): Page {
  if (at?.startsWith('i:')) return { name: 'item', key: at.slice(2) };
  if (at?.startsWith('l:')) return { name: 'lines', key: at.slice(2) };
  return { name: 'list' };
}

/** The lines of each change an item points at, those the machine sent. */
export function windowsOf(v: Payload, item: Item): Lines[] {
  return item.windows.flatMap((id) => (v.lines[id] ? [v.lines[id]] : []));
}
