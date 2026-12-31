// What reads the person's speech on a machine, as the machine says it, and how
// it is said: the languages, their sizes, and where words go in a draft.
import { w } from './words';

/** One pack: a language, or a few related ones. */
export interface Pack {
  id: string;
  name: string;
  size: number;
  state: 'none' | 'coming' | 'here' | 'failed';
  got: number;
}

/** What reads speech, as the machine says it. */
export interface View {
  by: 'computer' | 'service';
  /** The person can speak: a language or a service is set up. */
  ready: boolean;
  packs: Pack[];
  /** `test`: `testing`, `works`, or why it did not pass, by its code. */
  service: { address: string; host: string; model: string; key: boolean; test: string | null };
}

/** The packs still to add that match what was typed: a language that begins with it first, then one that holds it. */
export function find(packs: Pack[], typed: string): Pack[] {
  const sought = typed.trim().toLowerCase();
  const left = packs.filter((p) => p.state === 'none' && p.name.toLowerCase().includes(sought));
  const begins = (p: Pack) => p.name.toLowerCase().split(', ').some((l) => l.startsWith(sought));
  return [...left.filter(begins), ...left.filter((p) => !begins(p))];
}

export const megabytes = (bytes: number): string => String(Math.round(bytes / (1 << 20)));

/** The few words of why speech was not read, by its code. */
export function faultWord(code: string): string {
  const key = `voice.fault.${code}`;
  return w(key) === key ? w('voice.fault.failed') : w(key);
}

/** Where words go in a draft: a space before them unless one is there, and one after when a word follows. */
export function placed(before: string, words: string, after: string): { text: string; end: number } {
  if (!words) return { text: before + after, end: before.length };
  const start = before + (before && !/\s$/.test(before) ? ' ' : '') + words;
  return { text: start + (/^[\p{L}\p{N}]/u.test(after) ? ' ' : '') + after, end: start.length };
}
