// What sits under a session's conversation, and under its Eval's page: its
// Eval's line, then the message field; or, when the
// session does not run, Resume and nothing else.
import { signal } from '@preact/signals';
import { Fragment } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type Added, add, addedTo, filesOf, remove, took } from '../added';
import { clockHere } from '../bar';
import { evalOf, lineSaid, ready } from '../evalline';
import { useLayer } from '../layers';
import { current, heardAt, link } from '../machine';
import * as m from '../said';
import { mentionAt, put } from '../mention';
import { mentioning } from '../mentioning';
import { go } from '../nav';
import { type AgentSession, type Named, asks as isAsking, takes } from '../session';
import { does, lookAtLimits, say } from '../speak';
import { stepClass } from '../steps';
import { setDraft, talkOf } from '../talks';
import { own } from '../textkeys';
import { conversation, filled, limitsOf, offsetAt } from '../uses';
import { caret, speak, speaking, stop, unheard } from '../speech';
import { hasMic, waits } from '../voice';
import { titleOf } from '../teamread';
import { paneName } from './Agents';
import { calledOf, fill, w } from '../words';
import { act } from '../pending';
import { askEval, evalOpens } from '../evalasking';
import { Icon, Running, Sign } from './Icon';
import { makingOfAgent } from '../teams';
import { Ring, RingKey } from './Ring';
import { Used } from './Used';
import { FailedLine, useNow } from './Wait';

/** What is open over a session's foot. */
type Menu = 'model' | 'steps';
const open = signal<{ agent: string; menu: Menu } | null>(null);
const toggle = (agent: string, menu: Menu) => (open.value = open.value?.agent === agent && open.value.menu === menu ? null : { agent, menu });

/** A list over the foot, open. */
const useShut = (on: boolean, inside: string) => useLayer(on, 'menu', () => (open.value = null), inside);

/** The line of a session's Eval; `on` is the Eval whose own page it stands on. */
export function EvalLineRow({ agent, s, wide, on }: { agent: string; s: AgentSession; wide: boolean; on?: string }) {
  const connected = link.value === 'connected';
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
    const machine = current.value;
    if (machine && eval_) go({ name: 'eval', machine: machine.id, project, eval: eval_ });
  };
  return (
    <div class="evline">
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
  useEffect(() => lookAtLimits(agent), [agent]);
  const full = conversation(s);
  const groups = limitsOf(s.limits, now, offsetAt(now));
  return (
    <div class="ask-to ask-to--open msg-menu model-panel" role="dialog" aria-label={w('composer.panel')}>
      {s.models.length > 0 && (
        <section>
          <h4 class="ask-to-heading">{fill('composer.models', { harness: s.harness }).toUpperCase()}</h4>
          <ul role="listbox" aria-label={fill('composer.models', { harness: s.harness })}>
            {s.models.map((x) => (
              <li key={x.id} role="option" tabIndex={0} aria-selected={x.id === s.model} class={x.id === s.model ? 'ask-to-option ask-to-option--active' : 'ask-to-option'}
                onClick={() => pick(x.id)}>
                <span class="ask-to-name">{x.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {slides(s) && <Efforts agent={agent} s={s} />}
      {full && (
        <section>
          <h4 class="ask-to-heading">{w('composer.context').toUpperCase()}</h4>
          <Used {...full} />
        </section>
      )}
      {groups.length > 0 && (
        <section class="limits">
          <h4 class="ask-to-heading">{w('composer.limits').toUpperCase()}</h4>
          {groups.map((g) => (
            <Fragment key={g.name}>
              {g.name && <h5 class="use-of">{g.name}</h5>}
              {g.limits.map((u) => <Used key={u.name} {...u} />)}
            </Fragment>
          ))}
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

/** How far into its rise and fall each bar of the wave starts, in seconds. */
const BARS = [0.9, 0.3, 1.3, 0.6, 1.8, 1.1, 0.1, 1.5, 0.7, 2, 0.4];

/** Speak the message; while it listens, the wave, and a press stops it. */
function Microphone({ spoken, off, press }: { spoken: { ending: boolean } | null; off: boolean; press: () => void }) {
  const label = w(spoken ? 'voice.stop' : 'voice.speak');
  return (
    <button class={spoken ? (spoken.ending ? 'wave wave--still' : 'wave') : 'msg-add'} type="button" aria-label={label} title={label} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={press}>
      {spoken ? BARS.map((at) => <i key={at} style={{ animationDelay: `-${at}s` }} />) : <Icon name="mic" />}
    </button>
  );
}

/** Why the microphone hears nothing, over the field. */
function NoMic({ why }: { why: 'not_allowed' | 'none' }) {
  const shut = () => (unheard.value = null);
  useLayer(true, 'menu', shut, '.composer');
  return (
    <div class="no-mic" role="alert">
      <span>{w(why === 'not_allowed' ? 'web.voice.not_allowed' : 'voice.none')}</span>
      <Sign icon="close" label={w('act.close')} class="icon-act bare" onClick={shut} />
    </div>
  );
}

/** The field while it is spoken into: the words that may still change are dim, and it takes no keys. */
function Spoken({ draft, end, open, label, first }: { draft: string; end: number; open: number; label: string; first: string }) {
  const field = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLSpanElement>(null);
  // Its newest words are in sight.
  useLayoutEffect(() => {
    const [el, at] = [field.current!, last.current!];
    el.scrollTop = at.offsetTop + at.offsetHeight - el.clientHeight + 8;
  }, [draft]);
  return (
    <div class="message-input message-input--spoken" ref={field} role="textbox" aria-readonly="true" aria-multiline="true" aria-label={label}>
      {draft.slice(0, end - open)}<span class="msg-open" ref={last}>{draft.slice(end - open, end)}</span>{draft.slice(end)}
      {!draft && <span class="msg-none">{first}</span>}
    </div>
  );
}

const called = (all: Named[], id: string) => all.find((x) => x.id === id)?.name ?? id;

/**
 * The message field: the words, the model with its effort, and one button:
 * Send, or the running sign while a turn runs and nothing is written. An
 * agent with no session of its own has the words and Send. `to` names who it
 * goes to when that is not its own name.
 */
export function Composer({ agent, wide, to }: { agent: string; wide: boolean; to?: string }) {
  const a = m.agents.value.find((x) => x.agent === agent);
  const s = m.sessions.value[agent]?.session ?? null;
  const connected = link.value === 'connected';
  const { draft, step } = talkOf(agent);
  const field = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const added = addedTo(agent);
  // It goes once all that was added to it has arrived.
  const arrives = added.some((a) => !a.file);
  const harness = s?.harness ?? a?.harness ?? '';
  const app = a ? calledOf(a) : harness;
  const works = s?.turn === true && m.sessions.value[agent]?.stands.mark === 'works';
  // Nothing to send: neither words nor a file.
  const empty = !draft.trim() && added.length === 0;
  // Its question is answered first: until then its field takes nothing, and its turn can be stopped.
  const asks = isAsking(s);
  // What is said is read before it goes.
  const spoken = speaking.value?.agent === agent ? speaking.value : null;
  const stops = (asks || (works && empty && !spoken)) && connected;
  // An agent that asks, or is no longer in front, is not spoken to.
  useEffect(() => (asks ? stop(agent) : undefined), [asks, agent]);
  useEffect(() => () => stop(agent), [agent]);
  const menu = !asks && open.value?.agent === agent ? open.value.menu : null;
  const send = (e: Event) => {
    e.preventDefault();
    if (asks || speaking.peek()?.agent === agent) return;
    const { draft: text, step } = talkOf(agent);
    const files = addedTo(agent);
    if ((!text.trim() && files.length === 0) || !connected || files.some((a) => !a.file)) return;
    setDraft(agent, '', null);
    void say(agent, text, step, took(agent));
  };
  // The files the `@` word at the caret names.
  const names = useMemo(mentioning, []);
  const files = names.files.value;
  const look = () => {
    const el = field.current;
    names.look(agent, el && el.selectionStart === el.selectionEnd ? mentionAt(el.value, el.selectionStart) : null);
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
  const chosen = names.chosen();
  const onKey = (e: KeyboardEvent) => {
    if (!files || e.isComposing) return enter(e);
    if (e.key === 'ArrowDown') names.move(1);
    else if (e.key === 'ArrowUp') names.move(-1);
    else if (e.key === 'Enter' || e.key === 'Tab') choose(files.found[chosen]);
    else if (e.key === 'Escape') names.shut();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  // Escape takes the step off, and the words stay.
  // Enter sends where a keyboard is attached and adds a line on a touch
  // screen; Shift+Enter adds a line everywhere. Composing, Enter is the input
  // method's.
  const enter = (e: KeyboardEvent) => {
    if (step && !menu && !e.isComposing && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return setDraft(agent, draft, null);
    }
    if (e.isComposing || own(e) !== 'send' || matchMedia('(pointer: coarse)').matches) return;
    send(e);
  };
  // Files copied go with the message; words copied go in it.
  const paste = (e: ClipboardEvent) => {
    const files = filesOf(e.clipboardData);
    if (files.length === 0) return;
    e.preventDefault();
    if (connected && !asks && m.takes.value.includes('files')) add(agent, files, true);
  };
  // One line at rest; the words have the width once they need it, and always
  // on a phone and in a narrow column. The box grows to five lines, then
  // scrolls inside.
  useLayoutEffect(() => {
    const [el, f] = [field.current, form.current];
    if (!el || !f) return;
    const fit = () => {
      const tall = !wide || f.clientWidth < 520 || !!spoken;
      f.classList.toggle('composer--tall', tall);
      el.style.height = '20px';
      if (!tall && el.scrollHeight > 22) f.classList.add('composer--tall');
      el.style.height = `${Math.min(el.scrollHeight - (f.classList.contains('composer--tall') ? 15 : 0), 100)}px`;
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(f);
    return () => seen.disconnect();
  }, [draft, wide, s?.model, s?.effort, s && filled(s), step, added.length, !!spoken]);
  // Said: the caret stands after the words, with the keyboard where there is one.
  useLayoutEffect(() => {
    const [to, el] = [caret.value, field.current];
    if (to?.agent !== agent || !el || spoken) return;
    caret.value = null;
    if (!matchMedia('(pointer: coarse)').matches) el.focus();
    el.setSelectionRange(to.at, to.at);
  }, [caret.value, !!spoken]);
  const press = () => {
    if (spoken) return stop(agent);
    const el = field.current!;
    open.value = null;
    names.shut();
    speak(agent, el.selectionStart, el.selectionEnd);
  };
  const name = to ?? (wide && a ? paneName(a) : app);
  // A title Weft shortened ends as the words here do: once.
  const placeholder = fill('composer.placeholder', { to: name.replace(/…$/, '') });
  const first = fill('composer.answer_first', { harness });
  const full = s && filled(s);
  const opens = s && (s.models.length > 0 || slides(s) || limitsOf(s.limits, Date.now(), 0).length > 0);
  const picks = s && (s.model || full !== null) && (
    <button class="msg-pick msg-pick--model" type="button" aria-label={w('composer.panel')} aria-haspopup="dialog" aria-expanded={menu === 'model'} disabled={!connected || !opens || asks} onClick={() => toggle(agent, 'model')}>
      <span>{called(s.models, s.model)}</span>
      {s.effort && s.efforts.length > 0 && <i>{called(s.efforts, s.effort)}</i>}
      {full !== null && <i>{fill('uses.percent', { n: String(full) })}</i>}
    </button>
  );
  const v = m.voice.value;
  const mic = (spoken || (connected && v && hasMic(v))) && <Microphone spoken={spoken} off={spoken ? spoken.ending : asks || speaking.value !== null || waits(v!)} press={press} />;
  return (
    <div class={wide ? 'message-foot message-foot--wide' : 'message-foot'}>
      <form class={`composer${step ? ` composer--step ${stepClass(step)}` : ''}${spoken ? ' composer--spoken' : ''}`} ref={form} onSubmit={send}>
        {menu === 'steps' && <Ring pick={(to) => setDraft(agent, draft, to)} shut={() => (open.value = null)} />}
        {s && menu === 'model' && <ModelPanel agent={agent} s={s} />}
        {unheard.value?.agent === agent && !asks && <NoMic why={unheard.value.no} />}
        {files && !asks && <Files found={files.found} chosen={chosen} pick={choose} />}
        {added.length > 0 && <AddedFiles agent={agent} files={added} />}
        <span class="msg-left">
          <RingKey picked={step} open={menu === 'steps'} off={asks} press={() => toggle(agent, 'steps')} drop={() => setDraft(agent, draft, null)} />
          <Sign icon="add" label={w('composer.add')} class="msg-add" disabled={!connected || asks || !m.takes.value.includes('files')} onMouseDown={(e) => e.preventDefault()} onClick={() => picker.current?.click()} />
          <input ref={picker} type="file" multiple hidden onChange={(e) => (add(agent, [...(e.currentTarget.files ?? [])]), (e.currentTarget.value = ''))} />
        </span>
        {spoken && <Spoken draft={draft} end={spoken.end} open={spoken.open} label={placeholder} first={placeholder} />}
        <textarea ref={field} rows={1} class="message-input" hidden={!!spoken} aria-label={placeholder} placeholder={asks ? first : placeholder} disabled={asks} value={draft}
          onInput={(e) => (menu === 'steps' && (open.value = null), setDraft(agent, (e.target as HTMLTextAreaElement).value), look())} onKeyDown={onKey} onBlur={names.shut} onPaste={paste} />
        {/* A draft stays in the field: why it cannot go is said beside the button. */}
        {asks && draft ? <span class="msg-set msg-first">{first}{mic}</span> : (picks || mic) && <span class="msg-set">{picks}{mic}</span>}
        {stops ? <Running label={w('session.stop_turn')} stop={() => void does(agent, { verb: 'cancel' })} />
          : <button class="send-key" type="submit" aria-label={w('composer.send')} title={w('composer.send')} disabled={!connected || arrives || asks || !!spoken} onMouseDown={(e) => e.preventDefault()}><Icon name="play" /></button>}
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
    if (holdsFiles(e) && link.value === 'connected' && m.takes.value.includes('files') && (s ? !s.judge && takes(s) && !isAsking(s) : a?.running)) add(agent, filesOf(e.dataTransfer));
  },
});

/** A session that does not run: Resume, and nothing else. */
export const ResumeFoot = ({ resume }: { resume: () => void }) => (
  <div class="resume-foot"><button class="tree-act tree-act--go" type="button" disabled={link.value !== 'connected'} onClick={resume}>{w('session.resume')}</button></div>
);

/** What is shown is of before, while the machine is not heard from. */
function Heard() {
  if (link.value === 'connected' || !heardAt.value) return null;
  return <div class="held"><div>{fill('session.heard', { at: clockHere(heardAt.value) })}<small>{w('session.heard_what')}</small></div></div>;
}

/**
 * The foot of an agent's session. `on` is the Eval whose page it stands
 * under; `coachOf` the team whose coach it is, which has no Eval of its own.
 */
export function Foot({ agent, wide, on, coachOf }: { agent: string; wide: boolean; on?: string; coachOf?: string }) {
  const a = [...m.agents.value, ...m.judges.value].find((x) => x.agent === agent);
  const s = m.sessions.value[agent]?.session ?? null;
  const body = () => {
    // A judge is read, never written to.
    if (!a || a.judge || s?.judge) return null;
    if (!s) return a.running ? <Composer agent={agent} wide={wide} /> : null;
    if (s.runs === 'ended' || s.runs === 'closed') return <ResumeFoot resume={() => void does(agent, { verb: 'resume' })} />;
    if (!takes(s)) return null;
    return (
      <>
        {!coachOf && !makingOfAgent(agent) && <EvalLineRow agent={agent} s={s} wide={wide} on={on} />}
        <Composer agent={agent} wide={wide} to={coachOf && (wide ? `${titleOf(coachOf)} · ${w('team.coach_name')}` : w('team.coach_name'))} />
      </>
    );
  };
  return (
    <div class={wide ? 'agent--wide foot' : 'foot'} {...drops(agent)}>
      <FailedLine />
      <Heard />
      {body()}
    </div>
  );
}
