// The line of a session's Eval, above its message field: what there is for an
// Eval to check, or what the last one came to, in the desktop app's words.
import { clock } from './bar';
import { elapsed } from './waits';
import { fill, w } from './words';

export type EvalLine =
  | { is: 'nothing' }
  | { is: 'works' }
  | { is: 'check'; files: number }
  | { is: 'reading'; eval: string; files: number; since: number }
  | { is: 'found'; eval: string; found: string }
  | { is: 'more'; eval: string; files: number }
  | { is: 'stopped'; at: number; files: number }
  | { is: 'failed'; eval: string; at: number; files: number };

const n = (key: string, count: number) => fill(count === 1 ? `${key}_one` : key, { n: String(count) });

/** The Eval the line opens. */
export const evalOf = (l: EvalLine | null): string | null => (l && 'eval' in l ? l.eval : null);

/** Whether an Eval can be started. */
export const ready = (l: EvalLine | null): boolean => l?.is === 'check' || l?.is === 'more' || l?.is === 'stopped' || l?.is === 'failed';

/** The line in words, for the session of `agent`; `on` is the Eval whose own page it stands on. */
export function lineSaid(l: EvalLine | null, agent: string, now: number, offset: number, on?: string): string {
  if (!l) return w('evline.unknown');
  const here = on !== undefined && evalOf(l) === on;
  switch (l.is) {
    case 'nothing':
      return w('evline.nothing');
    case 'works':
      return fill('evline.works', { agent });
    case 'check':
      return n('evline.check', l.files);
    case 'reading':
      return `${n('evline.reading', l.files)} · ${elapsed(now - l.since)}`;
    case 'found':
      return here ? w('evline.same') : l.found;
    case 'more':
      return n(here ? 'evline.more_here' : 'evline.more', l.files);
    case 'stopped':
    case 'failed':
      return `${fill(`evline.${l.is}`, { at: clock(l.at + offset) })} · ${n('evline.check', l.files)}`;
  }
}
