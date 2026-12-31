// Putting the work of a rejected Eval back: its commits read, the dialog
// opened on them, and the act on the one picked.
import { signal } from '@preact/signals';
import { request } from './machine';
import { decidedAt } from './seal';
import { type Commit, commitsRead, undoMessage } from './undo';
import { during, failed, why } from './waits';
import { w } from './words';

/** The work being undone, and its commits. */
export const undoing = signal<{ project: string; eval: string; commits: Commit[] } | null>(null);

/** Read the commits Undo offers, then open its dialog; why not stays said where Undo was pressed. */
export async function undo(project: string, eval_: string): Promise<void> {
  const answer = await request(commitsRead(project, eval_));
  if (answer?.type !== 'ok') return void (failed.value = answer ? why(answer) : w('web.why.not_connected'));
  const commits = (answer.commits as { commits: Commit[] }).commits;
  if (commits.some((c) => c.start)) undoing.value = { project, eval: eval_, commits };
  else failed.value = w('wait.no_start');
}

/** The dialog closes. */
export const shut = () => void (undoing.value = null);

/** Undo's yes: undoing… in the bar's place until the machine answers; why not, there, after. */
export async function putBack(project: string, eval_: string, to: Commit): Promise<void> {
  await during({ of: `undo ${project} ${eval_}`, words: w('wait.undoing'), about: `${to.short} ${to.subject}` }, () => request({ type: 'act', ...undoMessage(project, eval_, to.id) }));
  decidedAt.value = Date.now();
}
