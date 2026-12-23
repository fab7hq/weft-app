// What sits under a session's conversation, and under its Eval's page: its
// inbox and its Eval on one line, then the message field; or, when the
// session does not run, Resume and nothing else.
import { signal } from '@preact/signals';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clockHere } from '../bar';
import { evalOf, lineSaid, ready } from '../evalline';
import { byOn } from '../jobs';
import * as m from '../machine';
import { adding, mentionAt, put } from '../mention';
import { go } from '../nav';
import { type AgentSession, type Message as Mail, type Named, takes } from '../session';
import { does, edit, say } from '../speak';
import { setDraft, talkOf } from '../talks';
import { own } from '../textkeys';
import { titleOf } from '../weave';
import { paneName } from './Agents';
import { fill, w } from '../words';
import { act } from './Asked';
import { askEval } from './EvalAsk';
import { Confirm } from './Confirm';
import { Icon, Running, Sign } from './Icon';
import { makingOfAgent } from './NewTeam';
import { FailedLine, useNow } from './Wait';

/** What is open over a session's foot. */
const open = signal<{ agent: string; menu: 'inbox' | 'model' | 'effort' } | null>(null);
const toggle = (agent: string, menu: 'inbox' | 'model' | 'effort') => (open.value = open.value?.agent === agent && open.value.menu === menu ? null : { agent, menu });

/** A list over the foot goes on Esc, and on a press elsewhere. */
function useShut(on: boolean, inside: string) {
  useLayoutEffect(() => {
    if (!on) return;
    const press = (e: Event) => !(e.target as Element).closest?.(inside) && (open.value = null);
    // Esc closes the confirmation over it first.
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.sure-backdrop') && (open.value = null);
    addEventListener('pointerdown', press);
    addEventListener('keydown', esc);
    return () => (removeEventListener('pointerdown', press), removeEventListener('keydown', esc));
  }, [on, inside]);
}

/** The message as its inbox lists it: its state, why, and what to do with it. Weft never sends one twice by itself.
 * Delete asks first; why it failed is said under the conversation, as for Send. */
export function Letter({ agent, s, mail }: { agent: string; s: AgentSession; mail: Mail }) {
  const unsure = mail.state === 'unconfirmed';
  const connected = m.link.value === 'connected';
  const [sure, setSure] = useState(false);
  const does_ = (what: 'send' | 'delete') => does(agent, { verb: 'inbox', id: mail.id, act: what });
  return (
    <div class="mail">
      <span class="mail-mark needs" aria-hidden="true">{unsure ? '?' : '■'}</span>
      <div class="mail-text">
        <b>{mail.text}</b>
        <span><em class="needs">{w(unsure ? 'inbox.unconfirmed' : 'inbox.not_sent')}</em> {fill(unsure ? 'inbox.unconfirmed_why' : 'inbox.not_sent_why', { harness: s.harness })}</span>
      </div>
      <span class="mail-when">{clockHere(mail.at)}</span>
      <span class="mail-acts">
        <Sign icon="play" label={w(unsure ? 'inbox.send_again' : 'inbox.send_now')} disabled={!connected || s.runs !== 'headless'} onClick={() => void does_('send')} />
        <Sign icon="edit" label={w('inbox.edit')} disabled={!connected} onClick={() => void edit(agent, mail.id)} />
        <Sign icon="bin" label={w('inbox.delete')} disabled={!connected} onClick={() => setSure(true)} />
      </span>
      {sure && <Confirm question={w('confirm.delete_message')} what={w('confirm.delete_message_what')} cost="danger" act={w('act.delete')} onProceed={async () => void (await does_('delete'), setSure(false))} onClose={() => setSure(false)} />}
    </div>
  );
}

function InboxButton({ agent, n, wide }: { agent: string; n: number; wide: boolean }) {
  const on = open.value?.agent === agent && open.value.menu === 'inbox';
  const said = n ? `${w('inbox.title')} ${n}` : w('inbox.title');
  const click = () => {
    const machine = m.current.value;
    if (wide) toggle(agent, 'inbox');
    else if (machine) go({ name: 'inbox', machine: machine.id, agent });
  };
  return (
    <div class="bell-at">
      <button class={n ? 'bell inbox bell--on' : 'bell inbox'} type="button" aria-label={said} title={w('inbox.title')} aria-expanded={on} onClick={click}>
        <Icon name="inbox" />
        {n > 0 && <span class="bell-n" aria-hidden="true">{n}</span>}
      </button>
    </div>
  );
}

/** The line of a session's Eval; `on` is the Eval whose own page it stands on. */
export function EvalLineRow({ agent, s, wide, on }: { agent: string; s: AgentSession; wide: boolean; on?: string }) {
  const connected = m.link.value === 'connected';
  const line = connected ? s.eval : null;
  const now = useNow(line?.is === 'reading');
  const of = m.agents.value.find((a) => a.agent === agent);
  const project = of?.project ?? '';
  // Asked for, here or anywhere, until it reads.
  const starts = s.unit !== null && byOn(project, { work: s.unit }, ['eval_open']) !== null;
  const said = <><b>{w('evline.eval')}</b><span>{starts ? w('wait.opening_eval') : lineSaid(line, s.harness, now, -new Date(now).getTimezoneOffset() * 60_000, on)}</span></>;
  const eval_ = evalOf(line);
  const opens = !starts && eval_ !== null && eval_ !== on;
  const openIt = () => {
    const machine = m.current.value;
    if (machine && eval_) go({ name: 'eval', machine: machine.id, project, eval: eval_ });
  };
  return (
    <div class="evline">
      <InboxButton agent={agent} n={s.inbox.length} wide={wide} />
      {opens ? <button class="evline-said" type="button" onClick={openIt}>{said}<i aria-hidden="true">›</i></button> : <div class="evline-said">{said}</div>}
      {line?.is === 'reading' ? (
        <Running label={w('evline.stop')} stop={() => void act({ act: 'stop', project, eval: line.eval })} />
      ) : (
        <Sign class="send-key send-key--quiet" icon="play" label={w('evline.eval')} disabled={starts || !ready(line) || !s.unit} onClick={() => s.unit && askEval(project, s.unit, s.harness, of ? paneName(of) : s.harness)} />
      )}
    </div>
  );
}

/** The project's files the `@` word at the caret names, over the field: the keys move, Enter picks. */
function Files({ found, chosen, pick }: { found: string[]; chosen: number; pick: (file: string) => void }) {
  return (
    <ul class="ask-to ask-to--open msg-menu file-menu" role="listbox" aria-label={w('composer.add')}>
      {found.map((file, i) => {
        const cut = file.lastIndexOf('/');
        return (
          <li key={file} role="option" aria-label={file} aria-selected={i === chosen} class={i === chosen ? 'ask-to-option ask-to-option--active' : 'ask-to-option'}
            onMouseDown={(e) => e.preventDefault()} onClick={() => pick(file)}>
            <span class="file-name">{file.slice(cut + 1)}</span><small class="file-in">{file.slice(0, Math.max(cut, 0))}</small>
          </li>
        );
      })}
    </ul>
  );
}

/** The app's own list of models, or of the model's efforts, over the field. */
function Pick({ agent, menu, head, list, now }: { agent: string; menu: 'model' | 'effort'; head: string; list: Named[]; now: string | null }) {
  useShut(true, '.composer');
  const pick = (id: string) => {
    open.value = null;
    void does(agent, menu === 'model' ? { verb: 'pick', model: id, effort: null } : { verb: 'pick', model: null, effort: id });
  };
  return (
    <ul class={`ask-to ask-to--open msg-menu pick-menu pick-menu--${menu}`} role="listbox" aria-label={head}>
      <li class="ask-to-heading" style={{ borderTop: 0 }} role="presentation">{head.toUpperCase()}</li>
      {list.map((x) => (
        <li key={x.id} role="option" tabIndex={0} aria-selected={x.id === now} class={x.id === now ? 'ask-to-option ask-to-option--active' : 'ask-to-option'}
          onClick={() => pick(x.id)} onKeyDown={(e) => e.key === 'Enter' && pick(x.id)}>
          <span class="ask-to-name">{x.name}</span>
        </li>
      ))}
    </ul>
  );
}

const called = (all: Named[], id: string) => all.find((x) => x.id === id)?.name ?? id;

/**
 * The message field: the words, the model with its effort, and one button:
 * Send, or the running sign while a turn runs and nothing is written. An
 * agent with no session of its own has the words and Send. `to` names who it
 * goes to when that is not its project and its app.
 */
export function Composer({ agent, wide, to }: { agent: string; wide: boolean; to?: string }) {
  const a = m.agents.value.find((x) => x.agent === agent);
  const s = m.sessions.value[agent]?.session ?? null;
  const connected = m.link.value === 'connected';
  const draft = talkOf(agent).draft;
  const field = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const harness = s?.harness ?? a?.harness ?? '';
  const works = s?.turn === true && m.sessions.value[agent]?.stands.mark === 'works';
  const stops = works && !draft.trim() && connected;
  const menu = open.value?.agent === agent ? open.value.menu : null;
  const send = (e: Event) => {
    e.preventDefault();
    const text = talkOf(agent).draft;
    if (!text.trim() || !connected) return;
    setDraft(agent, '');
    void say(agent, text);
  };
  // The files the `@` word at the caret names, as the machine finds them;
  // `moved`, the one the keys went to since the last letter, the first until then.
  const [files, setFiles] = useState<{ found: string[]; moved: string | null } | null>(null);
  const sought = useRef('');
  const shut = () => ((sought.current = ''), setFiles(null));
  const look = () => {
    const el = field.current;
    const at = el && el.selectionStart === el.selectionEnd ? mentionAt(el.value, el.selectionStart) : null;
    if (!at) return shut();
    const asked = sought.current = `@${at.sought}`;
    setFiles((now) => now && { ...now, moved: null });
    void m.request({ type: 'read', what: 'files', agent, q: at.sought })?.then((r) => {
      if (sought.current === asked) {
        const found = r.type === 'ok' ? (r.files as string[]) : [];
        setFiles((now) => (found.length ? { found, moved: now?.moved ?? null } : null));
      }
    });
  };
  const write = ({ text, caret }: { text: string; caret: number }) => {
    const el = field.current!;
    el.value = text;
    setDraft(agent, text);
    el.focus();
    el.setSelectionRange(caret, caret);
    look();
  };
  const choose = (file: string) => {
    const el = field.current!;
    const at = mentionAt(el.value, el.selectionStart);
    if (at) write(put(el.value, at, file));
  };
  const chosen = Math.max(0, files?.found.indexOf(files.moved ?? '') ?? 0);
  const onKey = (e: KeyboardEvent) => {
    if (!files || e.isComposing) return enter(e);
    const move = (by: number) => setFiles({ ...files, moved: files.found[(chosen + by + files.found.length) % files.found.length] });
    if (e.key === 'ArrowDown') move(1);
    else if (e.key === 'ArrowUp') move(-1);
    else if (e.key === 'Enter' || e.key === 'Tab') choose(files.found[chosen]);
    else if (e.key === 'Escape') shut();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  // Enter sends where a keyboard is attached and adds a line on a touch
  // screen; Shift+Enter adds a line everywhere. Composing, Enter is the input
  // method's.
  const enter = (e: KeyboardEvent) => {
    if (e.isComposing || own(e) !== 'send' || matchMedia('(pointer: coarse)').matches) return;
    send(e);
  };
  // One line at rest; the words have the width once they need it, and always
  // on a phone and in a narrow column. The box grows to five lines, then
  // scrolls inside.
  useLayoutEffect(() => {
    const [el, f] = [field.current, form.current];
    if (!el || !f) return;
    const fit = () => {
      const tall = !wide || f.clientWidth < 520;
      f.classList.toggle('composer--tall', tall);
      el.style.height = '20px';
      if (!tall && el.scrollHeight > 22) f.classList.add('composer--tall');
      el.style.height = `${Math.min(el.scrollHeight - (f.classList.contains('composer--tall') ? 15 : 0), 100)}px`;
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(f);
    return () => seen.disconnect();
  }, [draft, wide, s?.model, s?.effort]);
  const name = to ?? (wide ? `${a?.project.split('/').pop() ?? ''} · ${harness}` : harness);
  const picks = s && (
    <span class="msg-set">
      {s.model && <button class="msg-pick msg-pick--model" type="button" aria-label={w('composer.model')} aria-haspopup="listbox" aria-expanded={menu === 'model'} disabled={!connected || s.models.length === 0} onClick={() => toggle(agent, 'model')}>{called(s.models, s.model)}</button>}
      {s.effort && s.efforts.length > 0 && <button class="msg-pick msg-pick--effort" type="button" aria-label={w('composer.effort')} aria-haspopup="listbox" aria-expanded={menu === 'effort'} disabled={!connected} onClick={() => toggle(agent, 'effort')}>{called(s.efforts, s.effort)}</button>}
    </span>
  );
  return (
    <div class={wide ? 'message-foot message-foot--wide' : 'message-foot'}>
      <form class="composer" ref={form} onSubmit={send}>
        {s && menu === 'model' && <Pick agent={agent} menu="model" head={fill('composer.models', { harness })} list={s.models} now={s.model} />}
        {s && menu === 'effort' && <Pick agent={agent} menu="effort" head={fill('composer.efforts', { model: called(s.models, s.model) })} list={s.efforts} now={s.effort} />}
        {files && <Files found={files.found} chosen={chosen} pick={choose} />}
        <Sign icon="add" label={w('composer.add')} class="msg-add" disabled={!connected} onMouseDown={(e) => e.preventDefault()} onClick={() => field.current && write(adding(field.current.value, field.current.selectionStart))} />
        <textarea ref={field} rows={1} class="message-input" aria-label={fill('composer.placeholder', { to: name })} placeholder={fill('composer.placeholder', { to: name })} value={draft}
          onInput={(e) => (setDraft(agent, (e.target as HTMLTextAreaElement).value), look())} onKeyDown={onKey} onBlur={shut} />
        {picks}
        {stops ? <Running label={w('session.stop_turn')} stop={() => void does(agent, { verb: 'cancel' })} />
          : <button class="send-key" type="submit" aria-label={w('composer.send')} title={w('composer.send')} disabled={!connected} onMouseDown={(e) => e.preventDefault()}><Icon name="play" /></button>}
      </form>
    </div>
  );
}

/** A session that does not run: Resume, and nothing else. */
export const ResumeFoot = ({ resume }: { resume: () => void }) => (
  <div class="resume-foot"><button class="tree-act tree-act--go" type="button" disabled={m.link.value !== 'connected'} onClick={resume}>{w('session.resume')}</button></div>
);

/** What is shown is of before, while the machine is not heard from. */
function Heard() {
  if (m.link.value === 'connected' || !m.heardAt.value) return null;
  return <div class="held"><div>{fill('session.heard', { at: clockHere(m.heardAt.value) })}<small>{w('session.heard_what')}</small></div></div>;
}

/**
 * The foot of an agent's session. `on` is the Eval whose page it stands
 * under; `coachOf` the team whose coach it is, which has no Eval of its own.
 */
export function Foot({ agent, wide, on, coachOf }: { agent: string; wide: boolean; on?: string; coachOf?: string }) {
  const a = [...m.agents.value, ...m.judges.value].find((x) => x.agent === agent);
  const s = m.sessions.value[agent]?.session ?? null;
  const inbox = open.value?.agent === agent && open.value.menu === 'inbox' && s !== null;
  // A press in the confirmation a message's Delete opens leaves the inbox open.
  useShut(inbox, '.mails-at, .inbox, .sure-backdrop');
  const body = () => {
    // A judge is read, never written to.
    if (!a || a.judge || s?.judge) return null;
    if (!s) return a.running ? <Composer agent={agent} wide={wide} /> : null;
    if (s.runs === 'ended' || s.runs === 'closed') return <ResumeFoot resume={() => void does(agent, { verb: 'resume' })} />;
    if (!takes(s)) return null;
    const asks = talkOf(agent).answering;
    const reviews = !!asks && !asks.closed && (asks.need.is === 'hooks' || asks.need.is === 'servers');
    return (
      <>
        {!coachOf && !reviews && !makingOfAgent(agent) && <EvalLineRow agent={agent} s={s} wide={wide} on={on} />}
        <Composer agent={agent} wide={wide} to={coachOf && (wide ? `${titleOf(coachOf)} · ${w('team.coach_name')}` : w('team.coach_name'))} />
      </>
    );
  };
  return (
    <div class={wide ? 'agent--wide foot' : 'foot'}>
      <FailedLine />
      {inbox && (
        <div class="mails-at">
          <div class="mails" role="dialog" aria-label={w('inbox.title')}>
            <div class="mails-head"><b>{w('inbox.title')}</b><span>{s.inbox.length}</span><span class="spacer" /><Sign icon="close" label={w('act.close')} class="icon-act bare" onClick={() => (open.value = null)} /></div>
            {s.inbox.map((x) => <Letter key={x.id} agent={agent} s={s} mail={x} />)}
          </div>
        </div>
      )}
      <Heard />
      {body()}
    </div>
  );
}
