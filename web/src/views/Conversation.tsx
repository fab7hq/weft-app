// An agent's conversation: the person's messages and its replies, read from
// its app's own transcript while shown and kept nowhere, with what else
// happened in it: requests answered, Evals done, messages on their way, what
// stopped, and what it asks now.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as m from '../machine';
import { whenHere } from '../bar';
import { Markdown } from './Markdown';
import { Held, type Item, type Laid, type Place, type Row, type Step, amid, gone, placeOf, rows, scrollFor, spans } from '../conversation';
import { type AgentSession, type Child, lasted, type Message, nowOf, whyOf, wokeOf, type Woken } from '../session';
import { goingFiles, theirsOf } from '../sent';
import { does, edit } from '../speak';
import { comingOf, talkOf } from '../talks';
import { type Stepped, stepClass, stepName, whole } from '../steps';
import { fill, w } from '../words';
import { readOf } from '../waits';
import { type FileOf, go } from '../nav';
import { GLYPH, nameOf, sizeWord, type Ref, type SentFile } from '../viewer/kinds';
import { Confirm } from './Confirm';
import { Sign } from './Icon';
import { Request } from './Request';
import { SentFiles } from './SentFiles';
import { Coming, ReadFailed } from './Wait';

/** Where each agent's conversation was left on this device, while the page is open. */
const places = new Map<string, Place>();

/** A message's words, its code spans in mono. */
function Said({ text }: { text: string }) {
  return (
    <>
      {spans(text).map((s, n) => (s.code ? <code key={n} class="convo-code">{s.text}</code> : s.text))}
    </>
  );
}

/** How many of a message's chips show before the rest are offered. */
export const SHOWN = 4;

/** The files an agent's message named: one chip each, wrapping; a chip opens its file. Past the first few, one chip shows the rest, and folds them again. */
function Files({ of, refs }: { of: FileOf; refs: Ref[] }) {
  const [all, setAll] = useState(false);
  const open = (ref: Ref) => {
    const machine = m.current.value;
    if (machine) go({ name: 'file', machine: machine.id, of, ref });
  };
  const many = refs.length > SHOWN;
  const shown = many && !all ? refs.slice(0, SHOWN) : refs;
  return (
    <div class="convo-files">
      {shown.map((r) => (
        <button key={r.path} type="button" class="convo-file" title={r.path} onClick={() => open(r)}>
          <span class="convo-file-glyph" aria-hidden="true">{GLYPH[r.kind] ?? GLYPH.other}</span>
          <span class="convo-file-name">{nameOf(r.path)}</span>
          <span class="convo-file-size">{sizeWord(r.size)}</span>
        </button>
      ))}
      {many && (
        <button type="button" class="convo-file convo-file--more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? w('file.less') : fill('file.more', { n: String(refs.length - SHOWN) })}
        </button>
      )}
    </div>
  );
}

const MARK: Record<Step['state'], string> = { done: '✓', failed: '✗', running: '', untold: '·' };

/** A line that opens what is under it, and folds it again. Not a `button`: Safari picks no words from inside one, and
 * these can be dragged over like a message's. A drag that picked some is no click. */
function Fold({ open, act, ...rest }: { open: boolean; act: () => void; class?: string; 'data-row'?: string; children: ComponentChildren }) {
  const click = (e: MouseEvent) => {
    const picked = getSelection();
    if (picked && !picked.isCollapsed && picked.containsNode(e.currentTarget as Node, true)) return;
    act();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    act();
  };
  return <div role="button" tabIndex={0} aria-expanded={open} onClick={click} onKeyDown={key} {...rest} />;
}

/** The steps between two messages: one line, opened in place to one line each. */
function Steps({ id, steps, wide }: { id: string; steps: Step[]; wide: boolean }) {
  const [open, setOpen] = useState(false);
  const count = steps.length === 1 ? w('web.steps.one') : fill('web.steps.many', { n: String(steps.length) });
  if (!open) {
    const first = steps.map((s) => `${s.tool} ${s.arg}`.trim()).join(', ');
    return (
      <Fold data-row={id} class={wide ? 'convo-steps convo-steps--wide' : 'convo-steps'} open={false} act={() => setOpen(true)}>
        <span class="convo-steps-line">{`▸ ${count} · ${first}`}</span>
      </Fold>
    );
  }
  return (
    <div data-row={id} class={wide ? 'convo-steps convo-steps--open convo-steps--wide' : 'convo-steps convo-steps--open'}>
      <Fold class="convo-steps-head" open act={() => setOpen(false)}>{`▾ ${count}`}</Fold>
      {steps.map((s, n) => (
        <div key={n} class="convo-step" data-state={s.state}>
          {s.state === 'running' ? <span class="convo-running">{w('web.step.running')}</span> : <span class="convo-mark">{MARK[s.state]}</span>}
          <span class="convo-step-tool">{s.tool}</span>
          <span class="convo-step-arg">{s.arg}</span>
        </div>
      ))}
    </div>
  );
}

/** The whole message as its app wrote it, to the clipboard. On a wide screen it shows on the message pointed at. */
function Copy({ text }: { text: string }) {
  // Counts what was copied: its sign is a check for a moment, from the last time.
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const back = setTimeout(() => setCopied(0), 1500);
    return () => clearTimeout(back);
  }, [copied]);
  if (!text) return null;
  const copy = () => navigator.clipboard.writeText(text).then(() => setCopied((n) => n + 1), () => {});
  return <Sign icon={copied ? 'check' : 'copy'} class={copied ? 'copy-key copy-key--done' : 'copy-key'} label={w(copied ? 'copied' : 'copy')} onClick={() => void copy()} />;
}

/** What went with a step's message: how many rules, and opened, all that was sent. */
function Sent({ text, sent }: { text: string; sent: Stepped }) {
  const [open, setOpen] = useState(false);
  const n = sent.rules.length;
  const said = n === 0 ? w('steps.no_rules') : n === 1 ? w('steps.one_rule') : fill('steps.rules', { n: String(n) });
  return (
    <div class="step-sent">
      <Fold class="step-sent-line" open={open} act={() => setOpen(!open)}>{`${open ? '▾' : '▸'} ${said}`}</Fold>
      {open && <pre>{whole(text, sent)}</pre>}
    </div>
  );
}

/** A message of the person's; `beside`, its time, or that it is on its way. `by`: who asked, when it is not the person. */
function Yours({ id, text, beside, sent, by, of, files, state, children }: { id?: string; text: string; beside: string | null; sent?: Stepped; by?: string; of: FileOf; files?: SentFile[]; state?: Message['state']; children?: ComponentChildren }) {
  return (
    <div class={sent ? `convo-you convo-you--step ${stepClass(sent.step)}` : 'convo-you'} data-row={id} data-state={state}>
      <div class="convo-who">
        <span class="convo-you-name">{by ?? w('word.you')}</span>
        {sent && <span class="step-name">{stepName(sent.step)}</span>}
        {beside && <span class="convo-time">{beside}</span>}
        <Copy text={text} />
      </div>
      {text && <div class="convo-text"><Said text={text} /></div>}
      {files && files.length > 0 && <SentFiles of={of} files={files} />}
      {sent && <Sent text={text} sent={sent} />}
      {children}
    </div>
  );
}

const STATE = {
  unconfirmed: { mark: '?', said: 'message.unconfirmed' },
  not_sent: { mark: '!', said: 'message.not_sent' },
  waiting: { mark: '○', said: 'message.waiting' },
  handed: { mark: '○', said: 'message.waiting' },
};

/** What became of a message that is not with its agent, why, and what can be done with it. Weft never sends one twice
 * by itself; Delete asks first, and why an act failed is said under the conversation, as for Send. */
function NotThere({ agent, s, message: x }: { agent: string; s: AgentSession; message: Message }) {
  const connected = m.link.value === 'connected';
  const [sure, setSure] = useState(false);
  const act = (what: 'send' | 'delete') => does(agent, { verb: 'inbox', id: x.id, act: what });
  const { mark, said } = STATE[x.state];
  const again = x.state === 'unconfirmed' || (x.state === 'not_sent' && x.team);
  return (
    <div class="msg-state">
      <span><b>{`${mark} ${w(said)}`}</b>{` · ${whyOf(s, x)}`}</span>
      {again && <Sign icon="play" label={w('message.send_again')} disabled={!connected || s.runs !== 'headless'} onClick={() => void act('send')} />}
      {!again && !x.team && <Sign icon="edit" label={w('message.edit')} disabled={!connected} onClick={() => void edit(agent, x.id)} />}
      <Sign icon="bin" label={w('message.delete')} disabled={!connected} onClick={() => setSure(true)} />
      {sure && <Confirm act="delete_message" onProceed={async () => void (await act('delete'), setSure(false))} onClose={() => setSure(false)} />}
    </div>
  );
}

/** The last thing an agent that works said leads with the circle that says so. */
function Theirs({ row, of, harness, works }: { row: Extract<Row, { kind: 'agent' }>; of: FileOf; harness: string; works: boolean }) {
  return (
    <div class="convo-agent" data-row={row.id}>
      <div class="convo-who">
        <span class={works ? 'convo-name good' : 'convo-name'}>{works ? `● ${harness}` : harness}</span>
        {row.at !== null && <span class="convo-time">{whenHere(row.at)}</span>}
        <Copy text={row.text} />
      </div>
      <div class="convo-text convo-md"><Markdown text={row.text} /></div>
      {row.refs && <Files of={of} refs={row.refs} />}
    </div>
  );
}

/** What ended before the turn did, or a turn that ended on an error. */
function Stopped({ s }: { s: AgentSession }) {
  const harness = s.harness;
  if (s.stopped === null && !s.error) return null;
  return (
    <div class="convo-stopped" role="status">
      <div>
        <span class="bad">{fill(s.stopped !== null ? 'session.stopped_turn' : 'session.failed_turn', { harness })}</span>
        <small>{s.stopped !== null ? fill('session.stopped_what', { at: whenHere(s.stopped) }) : s.error}</small>
      </div>
    </div>
  );
}

/** What its turn does now, under its last message: ticking seconds while a tool runs or it thinks; amber, with what it
 * would run, while a request waits under it. */
function Now({ s }: { s: AgentSession }) {
  const n = nowOf(s, s.harness);
  const since = n?.since ?? null;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (since === null) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [since]);
  if (!n) return null;
  const at = n.tool ? n.said.lastIndexOf(n.tool) : -1;
  const said = at < 0 ? n.said : <>{n.said.slice(0, at)}<b>{n.tool}</b>{n.said.slice(at + n.tool!.length)}</>;
  const time = lasted(since, now);
  return (
    <div class={n.mark === 'needs' ? 'convo-now needs' : 'convo-now'} role="status" aria-live="polite">
      <span class={n.mark === 'needs' ? '' : 'good'}>{n.mark === 'needs' ? '■' : '●'}</span>
      <span class="convo-now-said">{said}</span>
      {n.code && <code class="convo-code">{n.code}</code>}
      {time && <span class="convo-time">{time}</span>}
    </div>
  );
}

/** Over a turn that nobody prompted: what began it. */
function Woke({ woken }: { woken: Woken }) {
  const { mark, tone, name, code, said } = wokeOf(woken);
  const what = code ? <span class="mono">{name}</span> : name;
  return (
    <div class="convo-woke">
      <span class={`side-mark ${tone}`} aria-hidden="true">{mark}</span>
      <span class="convo-woke-text">{woken.kind === 'wake' ? [said, name].filter(Boolean).join(' · ') : <>{what} {said}</>}</span>
      <span class="convo-time">{whenHere(woken.at)}</span>
    </div>
  );
}

/** What is kept of a conversation besides what was said in it. */
type Kept = { at: number; kept: 'note'; text: string } | (Woken & { kept: 'woken' }) | { at: number; kept: 'eval'; n: number; id: string; found: string };

function KeptRow({ k, agent }: { k: Kept; agent: string }) {
  if (k.kept === 'note') return <p class="convo-note">{k.text}</p>;
  if (k.kept === 'woken') return <Woke woken={k} />;
  const open = () => {
    const [machine, project] = [m.current.value, m.agents.value.find((a) => a.agent === agent)?.project];
    if (machine && project) go({ name: 'eval', machine: machine.id, project, eval: k.id });
  };
  return <button class="evrec" type="button" onClick={open}>{`${w('evline.eval')} ${k.n} · ${whenHere(k.at)} · ${k.found} ›`}</button>;
}

/** How far down the chat is, for a phone's scroll bar: the thumb's top and height, in parts of the bar. */
type Thumb = { top: number; size: number };

/**
 * The conversation, opened at its end. Older pages come as the person
 * scrolls up; what the file adds comes while it is shown. Unread, or
 * unreadable, it says so in one line. An ended session's is read by its
 * project and its `harness/id`, which is then its `agent`. With `child`, it is
 * that subagent's of the agent, read only.
 */
export function Conversation({ agent, wide, past, name, child }: { agent: string; wide: boolean; past?: string; name?: string; child?: Child }) {
  const sub = child?.id;
  const own = sub === undefined ? agent : `${agent} ${sub}`;
  const a = [...m.agents.value, ...m.judges.value].find((x) => x.agent === agent);
  const told = m.sessions.value[agent];
  const lead = told?.session ?? null;
  const s = child ? null : lead;
  const talk = talkOf(agent);
  const harness = lead?.harness ?? a?.harness ?? (past ? agent.split('/')[0] : '');
  const read = (more: Record<string, unknown> = {}) => m.request({ type: 'read', what: 'conversation', ...(past ? { project: past, session: agent } : { agent, child: sub }), ...more });
  const works = m.link.value === 'connected' && (child ? child.works : told ? told.stands.mark === 'works' : a?.running === true && a.turn === 'working');
  const held = useMemo(() => new Held(), [own]);
  const [items, setItems] = useState<Item[]>([]);
  const [readable, setReadable] = useState<boolean | null>(null);
  // Why the first page, or an older one, could not be read; Try again reads it again.
  const [failed, setFailed] = useState<{ why: string; older: boolean } | null>(null);
  const [tries, setTries] = useState(0);
  // An older page is being read: lines breathe above the chat.
  const [paging, setPaging] = useState(false);
  const before = useRef<string | null>(null);
  const reading = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  // At the end: what comes keeps it there.
  const atEnd = useRef(true);
  // Where the chat was before an older page went in above it.
  const from = useRef<number | null>(null);
  const [thumb, setThumb] = useState<Thumb | null>(null);
  // Away from its end: the button that takes it back there.
  const [away, setAway] = useState(false);
  // Where the person left this conversation, until it is shown there again.
  const wanted = useRef<Place>(places.get(own) ?? null);
  const connected = m.link.value === 'connected';

  useEffect(() => {
    if (!connected) return;
    let gone = false;
    const newest = async () => {
      const answer = await read();
      if (gone) return;
      // A read that failed is not a conversation that cannot be shown: it says why.
      const r = readOf<Record<string, unknown>>(answer, 'conversation');
      if (r.failed) return setFailed({ why: r.failed, older: false });
      if (!r.got) return;
      const page = r.got;
      if (page.readable !== true) {
        setReadable(false);
        m.unfollow(agent, sub);
        return;
      }
      held.clear();
      held.after((page.items as Item[]) ?? []);
      before.current = typeof page.before === 'string' ? page.before : null;
      atEnd.current = wanted.current === null;
      setItems(held.all());
      setReadable(true);
      setFailed(null);
      if (!past && typeof page.after === 'string') m.follow(agent, page.after, sub);
    };
    const stop = m.hear((msg) => {
      if (msg.agent !== agent || msg.child !== sub) return;
      if (msg.reset === true) return void newest();
      if (msg.readable === false) return setReadable(false);
      held.after((msg.items as Item[]) ?? []);
      setItems(held.all());
    });
    void newest();
    return () => {
      gone = true;
      stop();
      m.unfollow(agent, sub);
    };
  }, [own, connected, tries, lead?.session]);

  // Its app writes nothing of a session until something is said in it: read again as the session moves.
  useEffect(() => {
    if (readable === false && lead) setTries((n) => n + 1);
  }, [lead]);

  // A page that failed is read again only on Try again (`retry`).
  const older = async (retry = false) => {
    if (reading.current || !before.current || (failed && !retry)) return;
    reading.current = true;
    setPaging(true);
    const answer = await read({ before: before.current });
    reading.current = false;
    setPaging(false);
    const r = readOf<Record<string, unknown>>(answer, 'conversation');
    if (r.failed) return setFailed({ why: r.failed, older: true });
    const page = r.got;
    if (!page || page.readable !== true) return;
    from.current = box.current ? box.current.scrollHeight - box.current.scrollTop : null;
    held.before((page.items as Item[]) ?? []);
    before.current = typeof page.before === 'string' ? page.before : null;
    setItems(held.all());
  };

  /** The rows as drawn, in the scroll's content. */
  const laid = (el: HTMLElement): Laid[] => {
    const at = el.getBoundingClientRect().top - el.scrollTop;
    return [...el.querySelectorAll<HTMLElement>('[data-row]')].map((r) => {
      const b = r.getBoundingClientRect();
      return { id: r.dataset.row ?? '', top: b.top - at, bottom: b.bottom - at };
    });
  };

  const measure = () => {
    const el = box.current;
    if (!el) return;
    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    setAway(!atEnd.current);
    if (wanted.current === null && readable) places.set(own, placeOf(laid(el), el.scrollTop, atEnd.current, items.at(-1)?.id));
    setThumb(el.scrollHeight > el.clientHeight ? { top: el.scrollTop / el.scrollHeight, size: el.clientHeight / el.scrollHeight } : null);
    if (el.scrollTop < 40) void older();
  };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const back = wanted.current && readable ? scrollFor(wanted.current, laid(el)) : undefined;
    if (back !== undefined) {
      // Back where the person left it.
      el.scrollTop = back;
      wanted.current = null;
      from.current = null;
    } else if (wanted.current && readable) {
      // Not read yet: an older page, or its end once there is none or it is gone.
      if (before.current && !gone(wanted.current, items.map((i) => i.id))) void older();
      else (wanted.current = null), (atEnd.current = true), (el.scrollTop = el.scrollHeight);
    } else if (from.current !== null) {
      el.scrollTop = el.scrollHeight - from.current;
      from.current = null;
    } else if (atEnd.current) {
      el.scrollTop = el.scrollHeight;
    }
    measure();
  }, [items, readable, s, talk]);

  // Its end stays in sight as what is under it grows: the words typed, a request, an Eval to start.
  const room = useRef(0);
  const scrolled = () => {
    // Its room has just changed: that is no scroll of the person's, and its end is kept next.
    if (atEnd.current && box.current?.clientHeight !== room.current) return;
    measure();
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new ResizeObserver(() => {
      room.current = el.clientHeight;
      if (atEnd.current) el.scrollTop = el.scrollHeight;
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [readable]);

  const again = () => {
    const was = failed;
    setFailed(null);
    if (was?.older) void older(true);
    else setTries((n) => n + 1);
  };
  // What the conversation does not have yet, what its agent does not have, and what stands at its end: the fourth of its column in each of the three
  // below, so that a request being answered keeps the keyboard as the conversation is read.
  const tail = s && (
    <>
      {comingOf(talk.landed, s.sending, items, before.current !== null).map(({ message: x, sending }) => <Yours key={x.id} text={theirsOf(x)} sent={x.sent} of={{ agent }} files={goingFiles(x)} beside={sending ? w('session.sending') : whenHere(x.at)} />)}
      {s.inbox.map((x) => <Yours key={x.id} text={theirsOf(x)} sent={x.sent} of={{ agent }} files={goingFiles(x)} beside={whenHere(x.at)} state={x.state}><NotThere agent={agent} s={s} message={x} /></Yours>)}
      <Now s={s} />
      <Stopped s={s} />
      <Request agent={agent} />
    </>
  );
  const failure = failed && <ReadFailed text={fill('wait.could_not_read', { why: failed.why })} again={again} />;
  // The first page still coming, or failed: said where the chat will be.
  if (readable === null) {
    return (
      <div class={wide ? 'convo convo--wide' : 'convo'}>
        <div class="convo-scroll">
          <div class="convo-column">{failure || (s && !s.session ? null : <Coming />)}{null}{null}{tail}</div>
        </div>
      </div>
    );
  }
  if (readable === false) {
    return (
      <div class={wide ? 'convo convo--wide' : 'convo'}>
        <div class="convo-scroll">
          <div class="convo-column">{null}{null}{null}{s ? tail : child ? null : <p class="convo-unreadable">{fill('web.conversation.unreadable', { harness })}</p>}</div>
        </div>
      </div>
    );
  }
  const kept: Kept[] = child ? [] : [
    ...(lead?.woken ?? []).map((x) => ({ ...x, kept: 'woken' as const })),
    ...talk.answered.map((x) => ({ at: x.at, kept: 'note' as const, text: x.text })),
    ...(told?.evals ?? []).map((e, i) => ({ at: e.at, kept: 'eval' as const, n: i + 1, id: e.id, found: e.found })),
  ];
  const drawn = rows(items);
  const of: FileOf = past ? { project: past, session: agent } : { agent };
  const lastAgent = drawn.filter((r) => r.kind === 'agent').at(-1)?.id;
  return (
    <div class={wide ? 'convo convo--wide' : 'convo'}>
      <div class="convo-scroll" ref={box} onScroll={scrolled}>
        <div class="convo-column">
          {paging && <Coming lines={[60, 40]} />}
          {failed?.older && failure}
          {amid(drawn, kept).map((row) =>
            'kept' in row ? <KeptRow key={`${row.kept} ${row.at}`} k={row} agent={agent} />
            : row.kind === 'steps' ? <Steps key={row.id} id={row.id} steps={row.steps} wide={wide} />
            : row.kind === 'person' ? <Yours key={row.id} id={row.id} text={row.text} sent={row.sent} of={of} files={row.files} by={child && fill('side.asked', { harness })} beside={row.at === null ? null : whenHere(row.at)} />
            : <Theirs key={row.id} row={row} of={of} harness={child?.name.toLowerCase() ?? name ?? harness} works={works && row.id === lastAgent} />,
          )}
          {tail}
        </div>
      </div>
      {away && (
        <button type="button" class={wide ? 'to-end to-end--wide' : 'to-end'} aria-label={w('panes.to_end')} onClick={() => box.current && (box.current.scrollTop = box.current.scrollHeight)}>
          ↓
        </button>
      )}
      {!wide && (
        // Every phone agent screen has its scroll bar; its thumb shows where the chat is.
        <div class="convo-bar" aria-hidden="true">
          {thumb && <span style={{ top: `${thumb.top * 100}%`, height: `${thumb.size * 100}%` }} />}
        </div>
      )}
    </div>
  );
}
