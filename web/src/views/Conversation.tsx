// An agent's conversation: the person's messages and its replies, read from
// its app's own transcript while shown and kept nowhere, with what else
// happened in it: requests answered, Evals done, messages on their way, what
// stopped, and what it asks now.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as m from '../machine';
import { clockHere } from '../bar';
import { Markdown } from './Markdown';
import { Held, type Item, type Laid, type Place, type Row, type Step, amid, gone, placeOf, rows, scrollFor, spans } from '../conversation';
import { type AgentSession, lasted, nowOf } from '../session';
import { comingOf, talkOf } from '../talks';
import { type Stepped, stepClass, stepName, whole } from '../steps';
import { fill, w } from '../words';
import { readOf } from '../waits';
import { type FileOf, go } from '../nav';
import { GLYPH, nameOf, sizeWord, type Ref } from '../viewer/kinds';
import { Request } from './Request';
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

/** The steps between two messages: one line, opened in place to one line each. */
function Steps({ id, steps, wide }: { id: string; steps: Step[]; wide: boolean }) {
  const [open, setOpen] = useState(false);
  const count = steps.length === 1 ? w('web.steps.one') : fill('web.steps.many', { n: String(steps.length) });
  if (!open) {
    const first = steps.map((s) => `${s.tool} ${s.arg}`.trim()).join(', ');
    return (
      <button type="button" data-row={id} class={wide ? 'convo-steps convo-steps--wide' : 'convo-steps'} aria-expanded="false" onClick={() => setOpen(true)}>
        <span class="convo-steps-line">{`▸ ${count} · ${first}`}</span>
      </button>
    );
  }
  return (
    <div data-row={id} class={wide ? 'convo-steps convo-steps--open convo-steps--wide' : 'convo-steps convo-steps--open'}>
      <button type="button" class="convo-steps-head" aria-expanded="true" onClick={() => setOpen(false)}>{`▾ ${count}`}</button>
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

/** What went with a step's message: how many rules, and opened, all that was sent. */
function Sent({ text, sent }: { text: string; sent: Stepped }) {
  const [open, setOpen] = useState(false);
  const n = sent.rules.length;
  const said = n === 0 ? w('steps.no_rules') : n === 1 ? w('steps.one_rule') : fill('steps.rules', { n: String(n) });
  return (
    <div class="step-sent">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{`${open ? '▾' : '▸'} ${said}`}</button>
      {open && <pre>{whole(text, sent)}</pre>}
    </div>
  );
}

/** A message of the person's; `beside`, its time, or that it is on its way. */
function Yours({ id, text, beside, sent }: { id?: string; text: string; beside: string | null; sent?: Stepped }) {
  return (
    <div class={sent ? `convo-you convo-you--step ${stepClass(sent.step)}` : 'convo-you'} data-row={id}>
      <div class="convo-who">
        <span class="convo-you-name">{w('word.you')}</span>
        {sent && <span class="step-name">{stepName(sent.step)}</span>}
        {beside && <span class="convo-time">{beside}</span>}
      </div>
      <div class="convo-text"><Said text={text} /></div>
      {sent && <Sent text={text} sent={sent} />}
    </div>
  );
}

/** The last thing an agent that works said leads with the circle that says so. */
function Theirs({ row, of, harness, works }: { row: Extract<Row, { kind: 'agent' }>; of: FileOf; harness: string; works: boolean }) {
  return (
    <div class="convo-agent" data-row={row.id}>
      <div class="convo-who">
        <span class={works ? 'convo-name good' : 'convo-name'}>{works ? `● ${harness}` : harness}</span>
        {row.at !== null && <span class="convo-time">{clockHere(row.at)}</span>}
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
        <small>{s.stopped !== null ? fill('session.stopped_what', { at: clockHere(s.stopped) }) : s.error}</small>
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

/** What is kept of a conversation besides what was said in it. */
type Kept = { at: number; kept: 'note'; text: string } | { at: number; kept: 'eval'; n: number; id: string; found: string };

function KeptRow({ k, agent }: { k: Kept; agent: string }) {
  if (k.kept === 'note') return <p class="convo-note">{k.text}</p>;
  const open = () => {
    const [machine, project] = [m.current.value, m.agents.value.find((a) => a.agent === agent)?.project];
    if (machine && project) go({ name: 'eval', machine: machine.id, project, eval: k.id });
  };
  return <button class="evrec" type="button" onClick={open}>{`${w('evline.eval')} ${k.n} · ${clockHere(k.at)} · ${k.found} ›`}</button>;
}

/** How far down the chat is, for a phone's scroll bar: the thumb's top and height, in parts of the bar. */
type Thumb = { top: number; size: number };

/**
 * The conversation, opened at its end. Older pages come as the person
 * scrolls up; what the file adds comes while it is shown. Unread, or
 * unreadable, it says so in one line. An ended session's is read by its
 * project and its `harness/id`, which is then its `agent`.
 */
export function Conversation({ agent, wide, past, name }: { agent: string; wide: boolean; past?: string; name?: string }) {
  const a = [...m.agents.value, ...m.judges.value].find((x) => x.agent === agent);
  const told = m.sessions.value[agent];
  const s = told?.session ?? null;
  const talk = talkOf(agent);
  const harness = s?.harness ?? a?.harness ?? (past ? agent.split('/')[0] : '');
  const read = (more: Record<string, unknown> = {}) => m.request({ type: 'read', what: 'conversation', ...(past ? { project: past, session: agent } : { agent }), ...more });
  const works = m.link.value === 'connected' && (told ? told.stands.mark === 'works' : a?.running === true && a.turn === 'working');
  const held = useMemo(() => new Held(), [agent]);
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
  const wanted = useRef<Place>(places.get(agent) ?? null);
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
        m.unfollow(agent);
        return;
      }
      held.clear();
      held.after((page.items as Item[]) ?? []);
      before.current = typeof page.before === 'string' ? page.before : null;
      atEnd.current = wanted.current === null;
      setItems(held.all());
      setReadable(true);
      setFailed(null);
      if (!past && typeof page.after === 'string') m.follow(agent, page.after);
    };
    const stop = m.hear((msg) => {
      if (msg.agent !== agent) return;
      if (msg.reset === true) return void newest();
      if (msg.readable === false) return setReadable(false);
      held.after((msg.items as Item[]) ?? []);
      setItems(held.all());
    });
    void newest();
    return () => {
      gone = true;
      stop();
      m.unfollow(agent);
    };
  }, [agent, connected, tries, s?.session]);

  // Its app writes nothing of a session until something is said in it: read again as the session moves.
  useEffect(() => {
    if (readable === false && s) setTries((n) => n + 1);
  }, [s]);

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
    if (wanted.current === null && readable) places.set(agent, placeOf(laid(el), el.scrollTop, atEnd.current, items.at(-1)?.id));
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
  // What the conversation does not have yet, and what stands at its end: the fourth of its column in each of the three
  // below, so that a request being answered keeps the keyboard as the conversation is read.
  const tail = s && (
    <>
      {comingOf(talk.landed, s.sending, items, before.current !== null).map(({ message: x, sending }) => <Yours key={x.id} text={x.text} sent={x.sent} beside={sending ? w('session.sending') : clockHere(x.at)} />)}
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
          <div class="convo-column">{null}{null}{null}{s ? tail : <p class="convo-unreadable">{fill('web.conversation.unreadable', { harness })}</p>}</div>
        </div>
      </div>
    );
  }
  const kept: Kept[] = [
    ...talk.answered.map((x) => ({ at: x.at, kept: 'note' as const, text: x.text })),
    ...(told?.evals ?? []).map((e, i) => ({ at: e.at, kept: 'eval' as const, n: i + 1, id: e.id, found: e.found })),
  ];
  const drawn = rows(items);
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
            : row.kind === 'person' ? <Yours key={row.id} id={row.id} text={row.text} sent={row.sent} beside={row.at === null ? null : clockHere(row.at)} />
            : <Theirs key={row.id} row={row} of={past ? { project: past, session: agent } : { agent }} harness={name ?? harness} works={works && row.id === lastAgent} />,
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
