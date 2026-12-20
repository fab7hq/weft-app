// What the person does to an agent's session from this device. Why something
// could not be done is said until they act again.
import { effect } from '@preact/signals';
import { agentTime } from './bar';
import * as m from './machine';
import { answerOf, keptOf } from './session';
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

/** A message: the field is free at once, and has the words back if they could not be taken. */
export async function say(agent: string, text: string): Promise<void> {
  failed.value = null;
  const r = m.answered(await m.request({ type: 'text', agent, text }));
  if (!('why' in r)) return;
  failed.value = r.why;
  back(agent, text);
}

/** What was chosen is answered. What its app asks for itself is answered at the machine, which reads its record again. */
export async function proceed(agent: string): Promise<void> {
  const s = m.sessions.value[agent]?.session;
  const a = talkOf(agent).answering;
  if (!s || !a || a.closed) return;
  if (a.need.is !== 'ask') return void (await does(agent, { verb: 'resume' }));
  const answer = answerOf(a, s);
  if (!answer) return;
  close(agent);
  if (!(await does(agent, answer.verb))) return back(agent);
  const now = Date.now();
  const kept = keptOf(s, answer.verb, agentTime(now).split(' ').pop()!);
  if (kept) answeredNow(agent, kept, now);
  if (answer.words) await say(agent, answer.words);
}

/** Take a message out of the inbox, back into the field. */
export async function edit(agent: string, id: string): Promise<void> {
  const answer = await does(agent, { verb: 'inbox', id, act: 'edit' });
  if (typeof answer?.text === 'string') back(agent, answer.text);
}
