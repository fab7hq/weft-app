// What this device asked the machine to do, and the confirmation in the
// bar's place while the machine waits for the person's yes: answered on the
// machine first, it says so and goes. And a session started again by its id.
import { refused } from '../refused';
import { batch, signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { why, yesOf } from '../bar';
import * as m from '../machine';
import { go, still } from '../nav';
import { began, ended, keyOf } from '../acts';
import { type Working, during, failed } from '../waits';
import { fill, w } from '../words';

/** The pending this device asked for and shows. */
export const shown = signal<string | null>(null);

/** An act on an Eval, as the table of acts names it. */
export const evalAct = (project: unknown, eval_: unknown, act: unknown) => keyOf(`${project} ${eval_}`, String(act));

/** Why a session cannot be resumed; null when it can. Its one writer runs in another program, or nothing was said in it. */
export const mayResume = (r: { harness: string; state: string; resumable?: boolean }): string | null =>
  r.state === 'running' ? fill('why.elsewhere', { harness: r.harness }) : r.resumable === false ? w('resume.nothing') : null;

/** Start a session again by its id, then go to its agent. */
export async function resume(machine: string, project: string, harness: string, session: string): Promise<void> {
  const here = still();
  const started = await during({ of: `resume ${project} ${session}`, words: w('wait.resuming'), about: `${harness} · ${shortId(session)}` }, () => m.request({ type: 'start', project, harness, resume: session }), (a) => a.code === 'running');
  // Held already: go there.
  const agent = started?.type === 'ok' || started?.code === 'running' ? started.agent : null;
  if (agent && here()) go({ name: 'agent', machine, agent: String(agent) });
}

/** An act; the pending it staged is shown when the machine answers. With
 * `shows`, the bar says it works until then. Why it was not done stays said
 * where the act was until the person acts again: null once it was done, and
 * then `done` has the machine's answer. */
export async function act(message: Record<string, unknown>, shows?: Omit<Working, 'since' | 'of'>, done?: (answer: Record<string, unknown>) => void): Promise<string | null> {
  const key = evalAct(message.project, message.eval, message.act);
  if (!began(key)) return null;
  failed.value = null;
  const ask = () => m.request({ type: 'act', ...message });
  const answer = shows ? await during({ of: key, ...shows }, ask, () => true) : await ask();
  batch(() => {
    ended(key);
    if (answer?.type !== 'ok') return void (failed.value = refused(answer));
    if (answer.pending) shown.value = String(answer.pending);
    done?.(answer);
  });
  return failed.value;
}

/** A session id as the screens shorten it: `3f9c2b71…a21e`. */
export const shortId = (id: string) => (id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id);

export function PendingBar() {
  const id = shown.value;
  const pending = m.pendings.value.find((p) => p.id === id) ?? null;
  const [kept, setKept] = useState<m.Pending | null>(null);
  const [answered, setAnswered] = useState(false);
  // This device's own answer, sent and not yet answered: the machine says it
  // was resolved before it answers, and that is not "answered on the machine".
  const [sending, setSending] = useState(false);
  if (pending && pending !== kept) setKept(pending);
  // Answered on the machine first: say so, then go. The timer hangs on
  // `answered` alone, so a later message cannot cancel it.
  const r = m.resolved.value;
  if (r && r.id === id && !answered && !sending) setAnswered(true);
  useEffect(() => {
    if (!answered) return;
    const t = setTimeout(() => {
      shown.value = null;
      setAnswered(false);
    }, 2500);
    return () => clearTimeout(t);
  }, [answered]);
  const showing = pending ?? (kept?.id === id ? kept : null);
  if (!id || !showing) return null;
  if (answered) {
    return (
      <div class="pending-bar pending-bar--answered" role="dialog" aria-label={showing.what}>
        <span class="pending-what">{showing.what}</span>
        <p class="pending-answered" role="status">{w('web.bar.answered')}</p>
      </div>
    );
  }
  const answer = async (yes: boolean) => {
    if (sending) return;
    setSending(true);
    await m.request({ type: 'resolve', pending: id, yes });
    setSending(false);
    shown.value = null;
  };
  const yes = yesOf(showing);
  // What it is about leads, when the machine names it on a line of its own.
  const raw = showing.why.split('\n').map((l) => l.trim()).filter(Boolean);
  const about = raw.length > 1 && !/[.?!:]$/.test(raw[0]) ? raw[0] : null;
  return (
    <div class={yes.tone === 'warn' ? 'pending-bar pending-bar--warn' : 'pending-bar'} role="dialog" aria-label={showing.what}>
      <div class="pending-head">
        <span class="pending-what">{showing.what}</span>
        {about && <span class="pending-into">{about}</span>}
      </div>
      {why(about ? raw.slice(1).join('\n') : showing.why).map((s) => <p key={s} class="pending-why">{s}</p>)}
      {showing.text && <pre class="pending-text">{showing.text}</pre>}
      <div class="pending-acts">
        <span class="spacer" />
        <button class="tree-act" type="button" onClick={() => void answer(false)}>{w('act.close')}</button>
        <button class={`tree-act tree-act--${yes.tone}`} type="button" onClick={() => void answer(true)} aria-busy={sending || undefined}>{yes.label}</button>
      </div>
    </div>
  );
}
