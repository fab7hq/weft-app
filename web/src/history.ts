// History: the search for a project's ended sessions, read a page at a time,
// and the reads of what an earlier Weft recorded.
import { signal } from '@preact/signals';
import { request } from './machine';
import type { Ended, Past } from './past';
import { useRead } from './reading';
import { type Report, type Status, sessions, tree } from './said';
import { why } from './waits';
import { w } from './words';

/** What is looked for, and the earlier sessions read for it; one project's at a time. */
interface Looked {
  project: string;
  q: string;
  /** Of what search these pages are. */
  of: string;
  rows: Ended[];
  next: string | null;
  total: number | null;
  asking: boolean;
  failed: string | null;
}
const fresh = (project: string): Looked => ({ project, q: '', of: '', rows: [], next: null, total: null, asking: false, failed: null });
export const looked = signal<Looked>(fresh(''));
const set = (to: Partial<Looked>) => void (looked.value = { ...looked.value, ...to });

/** How long after the last letter a search is sent. */
const TYPED = 200;

/** The search of this project; another's is let go. */
export function lookIn(project: string): Looked {
  if (looked.value.project !== project) looked.value = fresh(project);
  return looked.value;
}

/** What is typed in the search. */
export const typed = (q: string) => set({ q });

/** Search for `q` once typing rests, unless the returned function is called first; for nothing, the pages found go. */
export function search(project: string, q: string): (() => void) | undefined {
  const { of } = looked.value;
  if (!q) return void (of && set({ of: '', rows: [], total: null, next: null, failed: null }));
  if (of === q) return undefined;
  const t = setTimeout(() => void more(project, q), TYPED);
  return () => clearTimeout(t);
}

/** The next page of the earlier sessions `q` finds. */
export async function more(project: string, q: string): Promise<void> {
  const l = looked.value;
  const after = l.of === q && l.total !== null ? l.next : null;
  set({ of: q, rows: after ? l.rows : [], total: after ? l.total : null, next: null, asking: true, failed: null });
  const answer = await request({ type: 'read', what: 'sessions', project, q, ...(after && { after }) });
  // Another search, or another project, since.
  if (looked.value.project !== project || looked.value.of !== q) return;
  if (answer?.type !== 'ok') return set({ asking: false, next: after, failed: answer ? why(answer) : w('web.why.not_connected') });
  const page = answer.sessions as { rows: Ended[]; next: string | null; total: number };
  set({ asking: false, rows: [...(after ? looked.value.rows : []), ...page.rows], next: page.next, total: page.total });
}

export const projectOf = (name: string) => tree.value.find((p) => p.project === name);
/** The ended sessions the tree's message carries. */
export const carried = (name: string) => (projectOf(name)?.agents.rows ?? []).filter((r) => r.state === 'ended');
/** A session as a list that was read holds it. */
export const listed = (project: string, harness: string, session: string): Ended | undefined =>
  [...(projectOf(project)?.agents.rows ?? []), ...looked.value.rows].find((r) => r.harness === harness && r.session === session);

/** Ask for a session that no list holds; one the machine does not have is null. */
export function find(project: string, session: string, found: (s: Ended | null) => void): void {
  void request({ type: 'read', what: 'sessions', project, q: session })?.then((a) => a.type === 'ok' && found((a.sessions as { rows: Ended[] }).rows.find((r) => r.session === session) ?? null));
}

/** A project's Evals, read again as a session's Eval, or the decision on it, moves on. */
export function usePast(project: string) {
  const moved = Object.values(sessions.value).map((t) => [t.session.eval, t.evals.length]);
  return useRead<{ evals: Past[] }>({ project }, 'past', [JSON.stringify(moved), projectOf(project)?.agents.ended]);
}

/** One step of earlier work, as the machine recorded it. */
export type Was =
  | { step: 'ask'; unit: string; title: string; follow_up: boolean; aside: string }
  | { step: 'eval'; eval: string; n: number; report: Report | null; aside: string }
  | { step: 'seal'; seal: string; n: number; decision: string; reason?: string | null; aside: string }
  | { step: 'not_sealed' };
interface Work { unit: string; title: string; harness: string; status: Status; aside: string; steps: Was[] }

/** Work an earlier Weft had read. */
export const useWork = (project: string, unit: string) => useRead<Work>({ project, unit }, 'work');

/** An Ask of earlier work. */
export const useAsk = (unit: string) => useRead<{ title: string; harness: string; ask: { aside: string; lines: string[] }; session: Ended | null }>({ unit }, 'detail');

export interface Sealed { seal: string; decision: string; at: number | null; eval: { eval: string; n: number; report: Report | null } | null; asks: { unit: string; title: string; harness: string }[]; next: string | null; total: number }

/** A Seal of earlier work, with the first of the Asks it covered. */
export const useSeal = (project: string, seal: string) => useRead<Sealed>({ project, seal }, 'seal');

/** Whether its receipt still holds: RingFrame checks it against the work as it is now, which takes a while. */
export const useReceipt = (project: string, seal: string) => useRead<{ receipt: string; holds: boolean | null; broken: string[] }>({ project, seal }, 'receipt');

/** The next of the Asks a Seal covered; null when they could not be read. */
export async function moreAsks(project: string, seal: string, after: string | null): Promise<Pick<Sealed, 'asks' | 'next'> | null> {
  const a = await request({ type: 'read', what: 'seal', project, seal, after });
  return a?.type === 'ok' ? (a.seal as Sealed) : null;
}
