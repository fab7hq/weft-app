// What an agent asks of the person, the last thing in its conversation: amber
// says it waits. Choose or write, then Proceed: it stays until it is
// answered.
import type { ComponentChildren } from 'preact';
import { clockHere } from '../bar';
import { link } from '../machine';
import * as m from '../said';
import { type AgentSession, type Answering, type Ask, answerOf, chooses, inputSaid } from '../session';
import { proceed } from '../speak';
import { pick, talkOf, write } from '../talks';
import { failed } from '../waits';
import { fill, w } from '../words';
import { useBusy } from './Busy';
import { Markdown } from './Markdown';

/** What a request says over its body, and what it is about. */
function said(s: AgentSession, a: Answering, project: string, ask: Ask | undefined): { title: string; body: ComponentChildren } {
  const harness = s.harness;
  switch (a.need.is) {
    case 'trust':
      return { title: fill('request.trust', { harness }), body: <><pre>{s.folder}</pre><p>{fill('request.on_machine', { harness })}</p></> };
    case 'signed_out':
      return { title: fill('request.signed_out', { harness }), body: <p>{w('request.sign_in_there')}</p> };
    case 'hooks':
    case 'servers':
      return { title: fill(`request.${a.need.is}${a.need.n === 1 ? '_one' : ''}`, { harness, n: String(a.need.n) }), body: <p>{fill('request.on_machine', { harness })}</p> };
  }
  if (ask?.questions) {
    const [only, ...more] = ask.questions;
    return { title: more.length ? fill('request.asks_many', { harness, n: String(ask.questions.length) }) : fill('request.asks', { harness, question: only.text }), body: null };
  }
  const also = Object.keys(ask?.also ?? {}).length > 0 && <pre>{inputSaid(ask?.also)}</pre>;
  if (ask?.plan) return { title: fill('request.plan', { harness, project }), body: <><div class="req-plan convo-text convo-md"><Markdown text={ask.plan} /></div>{also}</> };
  if (!ask?.command) return { title: fill('request.use', { harness, tool: ask?.tool ?? '', project }), body: <pre>{inputSaid(ask?.input)}</pre> };
  return {
    title: fill('request.run', { harness, project: ask.folder ?? project }),
    body: <><pre>{ask.command}</pre>{also}</>,
  };
}

/** An option's words, the command in them as a command is written. */
const Label = ({ label, command }: { label: string; command: string | null | undefined }) => {
  const at = command ? label.indexOf(command) : -1;
  return at < 0 ? <>{label}</> : <>{label.slice(0, at)}<span class="mono">{command}</span>{label.slice(at + command!.length)}</>;
};

export function Request({ agent }: { agent: string }) {
  // Proceed waits for Weft's answer, and says why it failed beside it.
  const b = useBusy(`agent ${agent}`);
  const s = m.sessions.value[agent]?.session;
  const a = talkOf(agent).answering;
  if (!s || !a || a.sent) return null;
  const need = a.need;
  const ask = need.is === 'ask' ? s.asks.find((x) => x.id === need.id) : undefined;
  const from = m.agents.value.find((x) => x.agent === agent);
  const project = (from?.project ?? '').split('/').pop()!;
  const { title, body } = said(s, a, project, ask);
  const ready = link.value === 'connected' && (need.is !== 'ask' || answerOf(a, s) !== null);
  return (
    <section class="req" aria-label={title}>
      <header><span>{title}</span>{from?.turn === 'waiting' && from.since > 0 && <span class="convo-time">{clockHere(from.since)}</span>}</header>
      <div class="req-body">
        {body}
        {ask && chooses(ask, s.harness).map((c, part) => (
          <div key={part} class="req-part">
            {c.text && <p class="req-text">{c.text}</p>}
            {c.options.length > 0 && (
              <div class="pending-how" role={c.many ? 'group' : 'radiogroup'} aria-label={c.text ?? title}>
                {c.options.map((o, at) => {
                  const on = a.picked[part]?.includes(at) ?? false;
                  return (
                    <label key={at} class={on ? 'pending-how-opt pending-how-opt--on' : 'pending-how-opt'}>
                      <input type={c.many ? 'checkbox' : 'radio'} name={`${agent} ${ask.id} ${part}`} checked={on} onChange={() => pick(agent, part, at, c.many)} />
                      <span class="pending-how-text">
                        <span class="pending-how-name"><Label label={o.label} command={ask.command} /></span>
                        {o.about && <span class="pending-how-why">{o.about}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            <input class="req-own" aria-label={c.own} placeholder={c.own} value={a.own[part] ?? ''} onInput={(e) => write(agent, part, (e.target as HTMLInputElement).value, c.many)} />
          </div>
        ))}
        <div class="pending-acts">
          <span class="spacer" />
          {b.why('proceed')}
          <button {...b.on('proceed', 'tree-act tree-act--go')} type="button" disabled={!ready} onClick={() => void b.press('proceed', async () => {
            const why = await proceed(agent);
            // Said beside Proceed, not again under the field.
            if (why) failed.value = null;
            return why;
          })}>{w('request.proceed')}</button>
        </div>
      </div>
    </section>
  );
}
