// Putting the work of a rejected Eval back: the commits it may go back to,
// and the act on the one picked. What its agent is told is the machine's.
import { fill, w } from './words';

/** A commit the work can be put back to, as the machine lists it. */
export interface Commit {
  id: string;
  short: string;
  subject: string;
  when: string;
  /** Where the work started: picked already. */
  start: boolean;
}

/** The read of the commits Undo offers, newest first. */
export function commitsRead(project: string, eval_: string): Record<string, unknown> {
  return { type: 'read', what: 'commits', project, unit: eval_ };
}

/** Undo's yes: the work back to the commit picked. */
export function undoMessage(project: string, eval_: string, commit: string): Record<string, unknown> {
  return { act: 'undo', project, eval: eval_, text: commit };
}

/** How many commits the list holds. */
export function commitCount(n: number): string {
  return n === 1 ? w('dialog.undo.count_one') : fill('dialog.undo.count', { n: String(n) });
}
