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

/** What Seal sends: the Eval it decides on, the disposition, the reason picked, and the answers to its Eval's questions when it asked any. */
export function sealMessage(project: string, eval_: string, disposition: Disposition, reason: string | null, answers: SealAnswer[] | null = null): Record<string, unknown> {
  const draft = { ...(reason ? { reason } : {}), ...(answers ? { answers } : {}) };
  return { act: 'seal', project, eval: eval_, text: disposition, ...(Object.keys(draft).length ? { draft } : {}) };
}

/** The read of the questions an Eval left for its Seal. */
export function questionsRead(project: string, eval_: string): Record<string, unknown> {
  return { type: 'read', what: 'questions', project, unit: eval_ };
}
