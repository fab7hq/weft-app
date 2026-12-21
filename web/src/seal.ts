// What a Seal's dialog offers and sends: the disposition, accepted unless
// another is picked, and for the others an optional reason from a fixed list,
// as weft-core's `tree::reasons` holds it.

import { signal } from '@preact/signals';
import type { SealAnswer } from './answering';

/** When this device last decided on an Eval or put its work back: its page is read again. */
export const decidedAt = signal(0);

export const DISPOSITIONS = ['accepted', 'deferred', 'rejected', 'abandoned'] as const;
export type Disposition = (typeof DISPOSITIONS)[number];

const REASONS: Record<Disposition, string[]> = {
  accepted: [],
  rejected: ['wrong_approach', 'broke_something', 'not_what_i_asked'],
  deferred: ['finish_later', 'waiting_on_something'],
  abandoned: ['not_needed', 'superseded'],
};

export const reasonsFor = (d: Disposition): string[] => REASONS[d];

/** What Seal sends: the Eval it decides on, the disposition, the reason picked, the answers to its Eval's questions when it asked any, and a Git note when ticked. */
export function sealMessage(project: string, eval_: string, disposition: Disposition, reason: string | null, answers: SealAnswer[] | null = null, gitNote = false): Record<string, unknown> {
  const draft = { ...(reason ? { reason } : {}), ...(answers ? { answers } : {}), ...(gitNote ? { git_note: true } : {}) };
  return { act: 'seal', project, eval: eval_, text: disposition, ...(Object.keys(draft).length ? { draft } : {}) };
}

/** The read of the questions an Eval left for its Seal. */
export function questionsRead(project: string, eval_: string): Record<string, unknown> {
  return { type: 'read', what: 'questions', project, unit: eval_ };
}

/** The commit a Git note of a Seal goes on, shortened, and its repository. */
export type NoteOn = { commit: string; repo: string };

/** The commit the read before a Seal named; null while none holds what the Eval read. */
export function noteOn(read: unknown): NoteOn | null {
  return placeOf((read as { git?: unknown } | undefined)?.git);
}

const placeOf = (at: unknown): NoteOn | null => {
  const { commit, repo } = (at ?? {}) as Partial<NoteOn>;
  return commit && repo ? { commit: commit.slice(0, 7), repo } : null;
};

/** Why a note that a recorded Seal asked for was not added, and where it was to go; null when it was added, or not asked for. */
export function noteFailed(note: unknown): { on: NoteOn | null; why: string } | null {
  const why = (note as { failed?: string | null } | null)?.failed;
  return why ? { on: placeOf(note), why: why.trim().replace(/\.$/, '') } : null;
}

/** The Eval whose Seal is recorded without its Git note, and why, until the person puts it away. */
export const noteNotAdded = signal<{ eval: string; on: NoteOn | null; why: string } | null>(null);
