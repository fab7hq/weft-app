// History: what it lists, the rows a search finds, and how long ago each was.
import { clock, dayTime } from './bar';
import { fill, w } from './words';

/** One of History's rows, in the words a person reads. */
export interface Past {
  /** The Eval; `earlier`, the first Ask of the work it read. */
  id: string;
  /** An earlier Weft made it: it is only read. */
  earlier: boolean;
  title: string;
  /** The app whose work it is, or the team. */
  by: string;
  at: number;
  /** `rejected · broke something`, `no decision`, or `stopped`. */
  decided: string;
  /** `1 found`, or `nothing found`; null when nothing read it. */
  found: string | null;
  clean: boolean;
}

/** An ended session as the machine lists it. */
export interface Ended {
  session: string;
  harness: string;
  state: 'running' | 'ended' | 'quiet';
  title: string | null;
  whole?: string | null;
  started?: number;
  at: number;
  resumable?: boolean;
  agent: string | null;
}

const has = (q: string, ...of: (string | null)[]) => of.some((x) => x?.toLowerCase().includes(q.trim().toLowerCase()));

export const foundIn = (rows: Past[], q: string) => rows.filter((r) => has(q, r.title, r.by, r.decided));
export const endedIn = <T extends Ended>(rows: T[], q: string) => rows.filter((r) => has(q, r.title, r.harness, r.session));

/** How many earlier sessions one read brings. */
export const PAGE = 50;

/** A count with thousands separators: `1,204`. */
export const count = (n: number): string => n.toLocaleString('en-US');

/** The row under the sessions shown: `Show 50 more`, `50 of 1,204`; none once every one is. */
export function left(shown: number, total: number): { more: string; shown: string } | null {
  if (shown >= total) return null;
  return {
    more: fill('tree.earlier_more', { n: String(Math.min(PAGE, total - shown)) }),
    shown: fill('tree.earlier_shown', { shown: count(shown), total: count(total) }),
  };
}

/** `Today 09:02 to 09:12`: its end a time alone when both are of one day. */
export function spanOf(from: number, to: number, now: number, offset: number): string {
  const [a, b] = [dayTime(from, now, offset), dayTime(to, now, offset)];
  const day = (x: string) => x.slice(0, x.lastIndexOf(' '));
  return fill('past.span', { from: a, to: day(a) === day(b) ? clock(to + offset) : b });
}

/** A session named with its app, taken apart. */
export function idOf(key: string): { harness: string; session: string } {
  const at = key.indexOf('/');
  return { harness: key.slice(0, at), session: key.slice(at + 1) };
}

/** A session id as the screens shorten it: `3f9c2b71…a21e`. */
export const shortId = (id: string) => (id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id);

/** Why a session cannot be resumed; null when it can. Its one writer runs in another program, or nothing was said in it. */
export const mayResume = (r: { harness: string; state: string; resumable?: boolean }): string | null =>
  r.state === 'running' ? fill('why.elsewhere', { harness: r.harness }) : r.resumable === false ? w('resume.nothing') : null;
