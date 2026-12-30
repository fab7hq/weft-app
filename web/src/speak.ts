// What the person does to an agent's session from this device. Why something
// could not be done is said until they act again.
import { effect } from '@preact/signals';
import { type Added, addedAt, giveBack } from './added';
import { agentTime } from './bar';
import * as m from './machine';
import { answerOf, keptOf } from './session';
import { type Step, stepOf } from './steps';
import { answeredNow, back, close, heardOf, talkOf } from './talks';
import { failed } from './waits';

let told: Record<string, m.Told> = {};
effect(() => {
  const now = m.sessions.value;
  for (const [agent, t] of Object.entries(now)) if (told[agent] !== t) heardOf(agent, told[agent]?.session ?? null, t.session);
  told = now;
});

/** Do something to its session; why not is said until the person acts again. */
export async function does(agent: string, verb: Record<string, unknown>): Promise<Record<string, any> | null> {
  failed.value = null;
  const r = await m.onSession(agent, verb);
  if ('answer' in r) return r.answer;
  failed.value = r.why;
  return null;
}

/** A message: the field is free at once, and has the words and the files back if they could not be taken. `hold`: it goes when the agent finishes. */
export async function say(agent: string, text: string, step: Step | null = null, added: Added[] = [], hold = false): Promise<void> {
  failed.value = null;
  const r = m.answered(await m.request({ type: 'text', agent, text, ...(step && { step }), ...(added.length > 0 && { files: added.map((a) => a.file) }), ...(hold && { hold }) }));
  if (!('why' in r)) return;
  failed.value = r.why;
  back(agent, text, step);
  giveBack(agent, added);
}

/** What was chosen is answered. What its app asks for itself is answered at the machine, which reads its record again.
 * Null once answered, else why not. */
export async function proceed(agent: string): Promise<string | null> {
  const s = m.sessions.value[agent]?.session;
  const a = talkOf(agent).answering;
  if (!s || !a || a.closed) return null;
  if (a.need.is !== 'ask') return (await does(agent, { verb: 'resume' })) ? null : failed.value;
  const answer = answerOf(a, s);
  if (!answer) return null;
  close(agent);
  if (!(await does(agent, answer.verb))) {
    back(agent);
    return failed.value;
  }
  const now = Date.now();
  const kept = keptOf(s, answer.verb, agentTime(now).split(' ').pop()!);
  if (kept) answeredNow(agent, kept, now);
  if (answer.words) await say(agent, answer.words);
  return null;
}

/** Take a message out of the inbox, back into the field. */
export async function edit(agent: string, id: string): Promise<void> {
  const answer = await does(agent, { verb: 'inbox', id, act: 'edit' });
  if (typeof answer?.text !== 'string') return;
  back(agent, answer.text, stepOf(answer.step));
  giveBack(agent, addedAt(answer.files));
}
