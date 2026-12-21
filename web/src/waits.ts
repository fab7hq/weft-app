// What this device asked the machine for and still waits on, said at once
// where the person acted; and why one failed, said there until the person
// acts again. Nothing still working shows as empty, as none or as failed.
import { signal } from '@preact/signals';
import * as J from './jobs';
import { w } from './words';

/** A machine's answer, `ok` or `error`. */
export type Answer = Record<string, unknown>;

/** The number a request was sent with, when it was sent. */
const reqOf = (asked: Promise<Answer> | null) => (asked as { req?: number } | null)?.req;

/** Past this, a wait also shows a moving bar and the time it has taken. */
export const LONG_AFTER = 3000;

/** The time a wait has taken, as m:ss. */
export function elapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Whether a wait begun at `since` has taken long enough by `now` to show its bar and its time. */
export const isLong = (since: number, now: number) => now - since >= LONG_AFTER;

/** An act working after a yes, in the bar's place: its words, what it is on,
 * since when. */
export interface Working {
  words: string;
  about: string;
  since: number;
  /** The request it sent: the machine's job for it says its steps. */
  req?: number;
}

export const working = signal<Working | null>(null);

/** Why the last wait failed: said where its work was shown, until the person acts again. */
export const failed = signal<string | null>(null);

/** The person acted: a failure said before has been read. */
export function acted(): void {
  failed.value = null;
}

/** How many settings this device has sent the machine and it has not answered yet. */
export const saving = signal(0);

/** A setting sent: said saving until the machine answers; what it would not
 * take, or that nothing could be sent, stays said until the person acts again. */
export async function save(ask: () => Promise<Answer> | null): Promise<Answer | null> {
  failed.value = null;
  const asked = ask();
  if (!asked) {
    failed.value = w('web.why.not_connected');
    return null;
  }
  saving.value += 1;
  try {
    const answer = await asked;
    // One the connection dropped under is said at its row; one for a machine
    // the person left is not said on another's page.
    if (answer.type === 'error' && !answer.lost) failed.value = why(answer);
    return answer;
  } finally {
    saving.value -= 1;
  }
}

/** What a refusal says: the machine's sentence, else its code. */
export const why = (a: Answer) => String(a.message ?? a.code ?? '');

/**
 * Show `shown` working in the bar while the machine answers what `ask` sent;
 * nothing runs while another is working. Its refusal, or that nothing could
 * be sent, stays as `failed` unless `keep` takes it. The answer, or null when
 * nothing was sent.
 */
export async function during(
  shown: Omit<Working, 'since'>,
  ask: () => Promise<Answer> | null,
  keep: (a: Answer) => boolean = () => false,
): Promise<Answer | null> {
  if (working.value) return null;
  failed.value = null;
  const asked = ask();
  if (!asked) {
    failed.value = w('web.why.not_connected');
    return null;
  }
  working.value = { ...shown, since: Date.now(), req: reqOf(asked) };
  try {
    const answer = await asked;
    if (answer.type === 'error' && !keep(answer)) failed.value = why(answer);
    return answer;
  } finally {
    working.value = null;
  }
}

/** A read of the machine's: what it said, why it failed, or neither while it is out. */
export type Read<T> = { got: T; failed: null } | { got: null; failed: string } | { got: null; failed: null };

/** What an answer to a read of `what` gives; a read not sent, or lost with
 * the connection, is still to come: it is read again once connected. */
export function readOf<T>(answer: Answer | null, what: string): Read<T> {
  if (!answer || answer.lost === true) return { got: null, failed: null };
  if (answer.type === 'ok') return { got: answer[what] as T, failed: null };
  return { got: null, failed: why(answer) };
}

/** Long enough after the machine welcomed this device again to have said its jobs. */
export const TOLD_WITHIN = 10_000;

/** Every job this device has seen running, and each failure it has said, so one said again after a welcome is not repeated. */
const seen = new Set<string>();
const told = new Set<string>();

/** A failure of a job this device began, or of one every device shows and
 * this one saw running, is said once, until the person acts. */
function heardJob(j: J.Held): void {
  if (!j.end) return void seen.add(j.id);
  // An Eval opening, or a folder being prepared, shows on every device; any other wait only where it was begun.
  const shown = j.req !== undefined || ((j.kind === 'eval_open' || j.kind === 'prepare') && seen.has(j.id));
  if (j.end.ok || !shown || told.has(j.id)) return;
  told.add(j.id);
  failed.value = J.failedWords(j);
}

/** A job moved. */
export function heardProgress(msg: Answer): void {
  const j = J.heardProgress(msg);
  if (j) heardJob(j);
}

/** Every job of one project, said after a welcome. */
export function heardJobs(msg: Answer): void {
  for (const j of J.heardJobs(msg)) heardJob(j);
}
