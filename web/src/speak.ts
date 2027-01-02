// What the person does to an agent's session from this device. Why something
// could not be done is said until they act again.
import { effect } from '@preact/signals';
import { type Added, addedAt, giveBack } from './added';
import { agentTime } from './bar';
import { request } from './machine';
import { sessions } from './said';
import { type Told, answerOf, keptOf } from './session';
import { type Step, stepOf } from './steps';
import { answeredNow, answers, back, heardOf, spoke, talkOf } from './talks';
import { answered, failed } from './waits';

let told: Record<string, Told> = {};
effect(() => {
  const now = sessions.value;
  for (const [agent, t] of Object.entries(now)) if (told[agent] !== t) heardOf(agent, told[agent]?.session ?? null, t.session);
  told = now;
});

/** Do something to its session; why not is said until the person acts again. */
export async function does(agent: string, verb: Record<string, unknown>): Promise<Record<string, any> | null> {
  failed.value = null;
  const r = answered(await request({ type: 'session', agent, verb }));
  if ('answer' in r) return r.answer;
  failed.value = r.why;
  return null;
}

/** What is left of its plan is looked at: the machine asks the app again, and says what moved. One that cannot has said what it knows. */
export const lookAtLimits = (agent: string): void => void request({ type: 'session', agent, verb: { verb: 'limits' } });

/** A message: the field is free at once, and has the words and the files back if they could not be taken. */
export async function say(agent: string, text: string, step: Step | null = null, added: Added[] = []): Promise<void> {
  failed.value = null;
  spoke(agent);
  const r = answered(await request({ type: 'text', agent, text, ...(step && { step }), ...(added.length > 0 && { files: added.map((a) => a.file) }) }));
  if (!('why' in r)) return;
  failed.value = r.why;
  back(agent, text, step);
  giveBack(agent, added);
}

/** What was chosen is answered. What its app asks for itself is answered at the machine, which reads its record again.
 * Null once answered, else why not. */
export async function proceed(agent: string): Promise<string | null> {
  const s = sessions.value[agent]?.session;
  const a = talkOf(agent).answering;
  if (!s || !a || a.sent) return null;
  if (a.need.is !== 'ask') return (await does(agent, { verb: 'resume' })) ? null : failed.value;
  const answer = answerOf(a, s);
  if (!answer) return null;
  answers(agent);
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

/** Take back a message its agent does not have, into the field. */
export async function edit(agent: string, id: string): Promise<void> {
  const answer = await does(agent, { verb: 'inbox', id, act: 'edit' });
  if (typeof answer?.text !== 'string') return;
  back(agent, answer.text, stepOf(answer.step));
  giveBack(agent, addedAt(answer.files));
}
