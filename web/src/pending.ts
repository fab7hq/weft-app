// What this device asked the machine to do on an Eval, and the pending the
// machine then holds until the person says yes.
import { batch, signal } from '@preact/signals';
import { began, ended, keyOf } from './acts';
import { request } from './machine';
import { refused } from './refused';
import { type Working, during, failed } from './waits';

/** The pending this device asked for and shows. */
export const shown = signal<string | null>(null);

/** An act on an Eval, as the table of acts names it. */
export const evalAct = (project: unknown, eval_: unknown, act: unknown) => keyOf(`${project} ${eval_}`, String(act));

/** An act; the pending it staged is shown when the machine answers. With
 * `shows`, the bar says it works until then. Why it was not done stays said
 * where the act was until the person acts again: null once it was done, and
 * then `done` has the machine's answer. */
export async function act(message: Record<string, unknown>, shows?: Omit<Working, 'since' | 'of'>, done?: (answer: Record<string, unknown>) => void): Promise<string | null> {
  const key = evalAct(message.project, message.eval, message.act);
  if (!began(key)) return null;
  failed.value = null;
  const ask = () => request({ type: 'act', ...message });
  const answer = shows ? await during({ of: key, ...shows }, ask, () => true) : await ask();
  batch(() => {
    ended(key);
    if (answer?.type !== 'ok') return void (failed.value = refused(answer));
    if (answer.pending) shown.value = String(answer.pending);
    done?.(answer);
  });
  return failed.value;
}

/** The person's yes or no to a pending: null once taken, and it goes; else why not, and it stays. */
export async function resolve(id: string, yes: boolean): Promise<string | null> {
  const said = await request({ type: 'resolve', pending: id, yes });
  if (said?.type !== 'ok') return refused(said);
  shown.value = null;
  return null;
}
