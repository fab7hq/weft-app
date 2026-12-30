// What sits under a session's conversation, and under its Eval's page: its
// inbox and its Eval on one line, then the message field; or, when the
// session does not run, Resume and nothing else.
import { signal } from '@preact/signals';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type Added, add, addedTo, filesOf, remove, took } from '../added';
import { clockHere } from '../bar';
import { evalOf, lineSaid, ready } from '../evalline';
import { useLayer } from '../layers';
import * as m from '../machine';
import { mentionAt, put } from '../mention';
import { go } from '../nav';
import { type AgentSession, type Message as Mail, type Named, takes } from '../session';
import { does, edit, say } from '../speak';
import { stepClass } from '../steps';
import { setDraft, talkOf } from '../talks';
import { own } from '../textkeys';
import { filled, usesOf } from '../uses';
import { titleOf } from '../weave';
import { paneName } from './Agents';
import { fill, w } from '../words';
import { act } from './Asked';
import { askEval, evalOpens } from './EvalAsk';
import { Confirm } from './Confirm';
import { Icon, Running, Sign } from './Icon';
import { makingOfAgent } from './NewTeam';
import { Ring, RingKey } from './Ring';
import { FailedLine, useNow } from './Wait';

/** What is open over a session's foot. */
type Menu = 'inbox' | 'model' | 'steps';
const open = signal<{ agent: string; menu: Menu } | null>(null);
const toggle = (agent: string, menu: Menu) => (open.value = open.value?.agent === agent && open.value.menu === menu ? null : { agent, menu });

/** A list over the foot, open. A press in the confirmation over it is not elsewhere. */
const useShut = (on: boolean, inside: string) => useLayer(on, 'menu', () => (open.value = null), `${inside}, .sure-backdrop`);

/** The message as its inbox lists it: its state, why, and what to do with it. Weft never sends one twice by itself.
 * Delete asks first; why it failed is said under the conversation, as for Send. */
export function Letter({ agent, s, mail }: { agent: string; s: AgentSession; mail: Mail }) {
  const unsure = mail.state === 'unconfirmed';
  const held = mail.state === 'held';
  const connected = m.link.value === 'connected';
  const [sure, setSure] = useState(false);
  const does_ = (what: 'send' | 'delete') => does(agent, { verb: 'inbox', id: mail.id, act: what });
  return (
    <div class="mail">
      <span class={held ? 'mail-mark good' : 'mail-mark needs'} aria-hidden="true">{held ? '●' : unsure ? '?' : '■'}</span>
      <div class="mail-text">
        <b>{mail.text}</b>
        {held ? <span>{fill('inbox.held', { harness: s.harness })}</span>
          : <span><em class="needs">{w(unsure ? 'inbox.unconfirmed' : 'inbox.not_sent')}</em> {fill(unsure ? 'inbox.unconfirmed_why' : 'inbox.not_sent_why', { harness: s.harness })}</span>}
      </div>
      <span class="mail-when">{clockHere(mail.at)}</span>
      <span class="mail-acts">
        <Sign icon="play" label={w(unsure ? 'inbox.send_again' : 'inbox.send_now')} disabled={!connected || s.runs !== 'headless'} onClick={() => void does_('send')} />
        <Sign icon="edit" label={w('inbox.edit')} disabled={!connected} onClick={() => void edit(agent, mail.id)} />
        <Sign icon="bin" label={w('inbox.delete')} disabled={!connected} onClick={() => setSure(true)} />
      </span>
      {sure && <Confirm act="delete_message" onProceed={async () => void (await does_('delete'), setSure(false))} onClose={() => setSure(false)} />}
    </div>
  );
}

/** Its count is of what waits for the person; one they hold goes by itself. */
function InboxButton({ agent, mails }: { agent: string; mails: Mail[] }) {
  const n = mails.filter((x) => x.state !== 'held').length;
  const on = open.value?.agent === agent && open.value.menu === 'inbox';
  const said = mails.length ? `${w('inbox.title')} ${mails.length}` : w('inbox.title');
  return (
    <div class="bell-at">
      <button class={n ? 'bell inbox bell--on' : mails.length ? 'bell inbox inbox--held' : 'bell inbox'} type="button" aria-label={said} title={w('inbox.title')} aria-expanded={on} onClick={() => toggle(agent, 'inbox')}>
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
  const starts = s.unit !== null && evalOpens(project, s.unit);
  const said = <><b>{w('evline.eval')}</b><span>{starts ? w('wait.opening_eval') : lineSaid(line, s.harness, now, -new Date(now).getTimezoneOffset() * 60_000, on)}</span></>;
  const eval_ = evalOf(line);
  const opens = !starts && eval_ !== null && eval_ !== on;
  const openIt = () => {
    const machine = m.current.value;
    if (machine && eval_) go({ name: 'eval', machine: machine.id, project, eval: eval_ });
  };
  return (
    <div class="evline">
      <InboxButton agent={agent} mails={s.inbox} />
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
    <ul class="ask-to ask-to--open msg-menu file-menu" role="listbox" aria-label={w('composer.project_files')}>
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

/** What was added to the message, over its words: dim until the machine has all of it. */
const AddedFiles = ({ agent, files }: { agent: string; files: Added[] }) => (
  <div class="msg-files">
    {files.map((a) => (
      <span key={a.id} class={a.file ? 'msg-file' : 'msg-file msg-file--going'} aria-busy={!a.file}>
        {a.shown ? <img src={a.shown} alt="" /> : <Icon name="file" />}
        <span>{a.name}</span>
        <Sign icon="close" label={fill('composer.remove', { name: a.name })} class="icon-act bare" onMouseDown={(e) => e.preventDefault()} onClick={() => remove(agent, a.id)} />
      </span>
    ))}
  </div>
);

/** Over the field: the app's own models, the model's efforts, and what is used. A part its app does not tell is left out. */
function ModelPanel({ agent, s }: { agent: string; s: AgentSession }) {
  useShut(true, '.composer');
  const now = useNow(true);
  const pick = (id: string) => {
    open.value = null;
    void does(agent, { verb: 'pick', model: id, effort: null });
  };
  const uses = usesOf(s, now, -new Date(now).getTimezoneOffset() * 60_000);
  return (
    <div class="ask-to ask-to--open msg-menu model-panel" role="dialog" aria-label={w('composer.panel')}>
      {s.models.length > 0 && (
        <section>
          <h4 class="ask-to-heading">{fill('composer.models', { harness: s.harness }).toUpperCase()}</h4>
          <ul role="listbox" aria-label={fill('composer.models', { harness: s.harness })}>
            {s.models.map((x) => (
              <li key={x.id} role="option" tabIndex={0} aria-selected={x.id === s.model} class={x.id === s.model ? 'ask-to-option ask-to-option--active' : 'ask-to-option'}
                onClick={() => pick(x.id)} onKeyDown={(e) => e.key === 'Enter' && pick(x.id)}>
                <span class="ask-to-name">{x.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {slides(s) && <Efforts agent={agent} s={s} />}
      {uses.length > 0 && (
        <section>
          <h4 class="ask-to-heading">{w('composer.context').toUpperCase()}</h4>
          {uses.map((u) => <div class="use" key={u.name}><span>{u.name}</span><span>{u.said}</span><i style={{ '--w': `${u.percent}%` }} aria-hidden="true" /></div>)}
        </section>
      )}
    </div>
  );
}

const slides = (s: AgentSession) => s.effort !== null && s.efforts.length > 1;

/** A slider with the model's own levels, as its app lists them: the level is picked as it is let go, and stays there until the machine answers. */
function Efforts({ agent, s }: { agent: string; s: AgentSession }) {
  const [held, setHeld] = useState<number | null>(null);
  const last = s.efforts.length - 1;
  const at = Math.min(held ?? Math.max(0, s.efforts.findIndex((e) => e.id === s.effort)), last);
  const pick = async (level: number) => {
    setHeld(level);
    await does(agent, { verb: 'pick', model: null, effort: s.efforts[level].id });
    setHeld((now) => (now === level ? null : now));
  };
  // Where the names would run into each other, only the ends' and the one picked are said.
  const short = s.efforts.reduce((n, e) => n + e.name.length + 2, 0) <= 44;
  return (
    <section>
      <h4 class="ask-to-heading">{w('composer.effort').toUpperCase()}</h4>
      <div class="effort-line">
        <input type="range" min={0} max={last} step={1} value={at} aria-label={w('composer.effort')} aria-valuetext={s.efforts[at].name}
          onInput={(e) => setHeld(Number(e.currentTarget.value))} onChange={(e) => void pick(Number(e.currentTarget.value))} />
        <div aria-hidden="true">{s.efforts.map((e, i) => (i === at ? <b key={e.id}>{e.name}</b> : (short || i === 0 || i === last) && <span key={e.id}>{e.name}</span>))}</div>
      </div>
    </section>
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
  const { draft, step } = talkOf(agent);
  const field = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const added = addedTo(agent);
  // It goes once all that was added to it has arrived.
  const arrives = added.some((a) => !a.file);
  const harness = s?.harness ?? a?.harness ?? '';
  const works = s?.turn === true && m.sessions.value[agent]?.stands.mark === 'works';
  // Nothing to send: neither words nor a file.
  const empty = !draft.trim() && added.length === 0;
  const stops = works && empty && connected;
  // It works, by itself or through a subagent: a message can wait for its end.
  const holds = s?.runs === 'headless' && (s.turn === true || m.sessions.value[agent]?.stands.mark === 'works') && !empty && m.takes.value.includes('hold');
  const menu = open.value?.agent === agent ? open.value.menu : null;
  const give = (hold: boolean) => {
    const { draft: text, step } = talkOf(agent);
    const files = addedTo(agent);
    if ((!text.trim() && files.length === 0) || !connected || files.some((a) => !a.file)) return;
    setDraft(agent, '', null);
    void say(agent, text, step, took(agent), hold);
  };
  const send = (e: Event) => (e.preventDefault(), give(false));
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
  // Files copied go with the message; words copied go in it.
  const paste = (e: ClipboardEvent) => {
    const files = filesOf(e.clipboardData);
    if (files.length === 0) return;
    e.preventDefault();
    if (connected && m.takes.value.includes('files')) add(agent, files, true);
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
  }, [draft, wide, s?.model, s?.effort, s && filled(s), step, added.length]);
  const name = to ?? (wide ? `${a?.project.split('/').pop() ?? ''} · ${harness}` : harness);
  const full = s && filled(s);
  const opens = s && (s.models.length > 0 || slides(s) || usesOf(s, Date.now(), 0).length > 0);
  const picks = s && (s.model || full !== null) && (
    <span class="msg-set">
      <button class="msg-pick msg-pick--model" type="button" aria-label={w('composer.panel')} aria-haspopup="dialog" aria-expanded={menu === 'model'} disabled={!connected || !opens} onClick={() => toggle(agent, 'model')}>
        <span>{called(s.models, s.model)}</span>
        {s.effort && s.efforts.length > 0 && <i>{called(s.efforts, s.effort)}</i>}
        {full !== null && <i>{fill('uses.percent', { n: String(full) })}</i>}
      </button>
    </span>
  );
  return (
    <div class={wide ? 'message-foot message-foot--wide' : 'message-foot'}>
      <form class={step ? `composer composer--step ${stepClass(step)}` : 'composer'} ref={form} onSubmit={send}>
        {menu === 'steps' && <Ring picked={step} pick={(to) => setDraft(agent, draft, to)} shut={() => (open.value = null)} />}
        {s && menu === 'model' && <ModelPanel agent={agent} s={s} />}
        {files && <Files found={files.found} chosen={chosen} pick={choose} />}
        {added.length > 0 && <AddedFiles agent={agent} files={added} />}
        <span class="msg-left">
          <RingKey picked={step} open={menu === 'steps'} press={() => toggle(agent, 'steps')} />
          <Sign icon="add" label={w('composer.add')} class="msg-add" disabled={!connected || !m.takes.value.includes('files')} onMouseDown={(e) => e.preventDefault()} onClick={() => picker.current?.click()} />
          <input ref={picker} type="file" multiple hidden onChange={(e) => (add(agent, [...(e.currentTarget.files ?? [])]), (e.currentTarget.value = ''))} />
        </span>
        <textarea ref={field} rows={1} class="message-input" aria-label={fill('composer.placeholder', { to: name })} placeholder={fill('composer.placeholder', { to: name })} value={draft}
          onInput={(e) => (menu === 'steps' && (open.value = null), setDraft(agent, (e.target as HTMLTextAreaElement).value), look())} onKeyDown={onKey} onBlur={shut} onPaste={paste} />
        {picks}
        {holds && <button class="msg-pick msg-hold" type="button" disabled={!connected || arrives} onMouseDown={(e) => e.preventDefault()} onClick={() => give(true)}>{w('composer.hold')}</button>}
        {stops ? <Running label={w('session.stop_turn')} stop={() => void does(agent, { verb: 'cancel' })} />
          : <button class="send-key" type="submit" aria-label={w('composer.send')} title={w('composer.send')} disabled={!connected || arrives} onMouseDown={(e) => e.preventDefault()}><Icon name="play" /></button>}
      </form>
    </div>
  );
}

const holdsFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
/** Let go of beside an agent, a file would open in the place of this page. */
export const keepPage = () => (['dragover', 'drop'] as const).forEach((event) => addEventListener(event, (e) => holdsFiles(e) && e.preventDefault()));

/** Files let go of over an agent are added to its message, while it takes one. */
export const drops = (agent: string) => ({
  onDrop: (e: DragEvent) => {
    const s = m.sessions.value[agent]?.session;
    const a = m.agents.value.find((x) => x.agent === agent);
    if (holdsFiles(e) && m.link.value === 'connected' && m.takes.value.includes('files') && (s ? !s.judge && takes(s) : a?.running)) add(agent, filesOf(e.dataTransfer));
  },
});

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
    <div class={wide ? 'agent--wide foot' : 'foot'} {...drops(agent)}>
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
