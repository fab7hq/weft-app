// An Eval's page: what it covers and its three facts, then one line per
// item, what to look at first, what could not be checked, then what is
// settled. On a desktop the list beside the chosen item's detail; on a phone
// the list, then each item on its own page. An item opens to the lines that
// show it, and its words may be quoted in the next message: its session's own
// Eval line and message field stand under the page. While the Eval runs, its
// ring of reads, and the list fills in as the reads come back.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Machine } from '../api';
import { type Head, type Item, MARK, type Payload, aside, chosen, pageOf, place, quoteInto, ruleOf, sections, tint, toItem, toLines, windowsOf } from '../evalview';
import { byOn, evalLines, stepLine } from '../jobs';
import { RuleBlock } from './Rule';
import * as m from '../machine';
import { back, go, leave, swap } from '../nav';
import { decidedAt, noteNotAdded } from '../seal';
import type { NotRead } from '../skip';
import { setDraft, talkOf } from '../talks';
import { fill, w } from '../words';
import { readOf } from '../waits';
import { Foot } from './Foot';
import { Sign } from './Icon';
import { Facts } from './Page';
import { Reading, Ring, Running, StopEval } from './Running';
import { sealing } from './Seal';
import { undo } from './Undo';
import { NotReadSection } from './Skip';
import { Coming, ReadFailed, Steps, useNow } from './Wait';
import { NotKnown, Note } from './Note';

/** The item last opened on a phone, by Eval: its line stays chosen in the list. */
const opened = signal<Record<string, string>>({});

/** One dot per read, in the kind's colour: filled when that read agrees. */
export function Dots({ dots }: { dots: boolean[] }) {
  return (
    <span class="ev-dots" aria-hidden="true">
      {dots.map((on, i) => (
        <svg key={i} class={on ? 'ev-dot on' : 'ev-dot'} width="7" height="7" viewBox="0 0 7 7">
          <circle cx="3.5" cy="3.5" r="2.75" fill={on ? 'var(--c)' : 'none'} stroke="var(--c)" stroke-width="1.5" />
        </svg>
      ))}
    </span>
  );
}

/** One line: its mark, its text, then its dots or that it is being read again. */
function Row({ item, on, chevron, open }: { item: Item; on: boolean; chevron: boolean; open: () => void }) {
  const end = aside(item);
  return (
    <button class={on ? 'ev-row ev-row--on' : 'ev-row'} style={tint(item.kind)} type="button" aria-current={on || undefined} aria-label={item.text} data-kind={item.kind} onClick={open}>
      <span class="ev-mark">{MARK[item.kind]}</span>
      <span class="ev-text">{item.text}</span>
      {end && ('again' in end ? <span class="faint ev-again">{w('eval_view.reading_again')}</span> : <Dots dots={end.dots} />)}
      {chevron && <span class="ev-chev" aria-hidden="true">›</span>}
    </button>
  );
}

/** What to look at, what could not be checked, what is settled, a line between; while the first read is out, only what is there. */
function List({ v, notRead, on, chevrons, open }: { v: Payload; notRead: NotRead[]; on: string | null; chevrons: boolean; open: (key: string) => void }) {
  const { look, unchecked, settled } = sections(v.items);
  const row = (i: Item) => <Row key={i.key} item={i} on={i.key === on} chevron={chevrons} open={() => open(i.key)} />;
  return (
    <div class="ev-items" role="list" aria-label={w('eval_view.to_look_at')}>
      {(look.length > 0 || v.waiting) && <div class="ev-sec">{w('eval_view.to_look_at')}</div>}
      {look.map(row)}
      {v.waiting && <p class="faint ev-rest">{w('eval_view.rest_later')}</p>}
      {unchecked.length > 0 && (
        <>
          {look.length > 0 && <div class="ev-div" />}
          <div class="ev-sec">{w('eval_view.not_checked')}</div>
          {unchecked.map(row)}
        </>
      )}
      {settled.length > 0 && (
        <>
          {look.length + unchecked.length > 0 && <div class="ev-div" />}
          <div class="ev-sec">{w('eval_view.settled')}</div>
          {settled.map(row)}
        </>
      )}
      <NotReadSection rows={notRead} />
    </div>
  );
}

/** An item: what it is, the sentence, why, how sure, what the agent said, what would settle it, and where to read more. */
function Detail({ item, lines, quote }: { item: Item; lines: () => void; quote: (() => void) | null }) {
  const [reads, setReads] = useState(false);
  const rule = ruleOf(item);
  return (
    <div class="ev-detail" style={tint(item.kind)}>
      <div class="ev-head">{`${MARK[item.kind]} ${item.head}`}</div>
      <div class="ev-big">{item.big}</div>
      {item.gone && item.gone.length > 0 && <pre class="ev-code ev-gone">{item.gone.map((l) => `- ${l}`).join('\n')}</pre>}
      {item.why.map((p, i) => <p key={i} class="ev-why">{p}</p>)}
      {rule && <RuleBlock label={rule.label} quote={rule.quote} />}
      {item.again ? (
        <p class="faint ev-sure">{w('eval_view.reading_again')}</p>
      ) : (item.dots.length > 0 || item.sure) && (
        <div class="ev-sure"><Dots dots={item.dots} /><span class="faint">{item.sure}</span></div>
      )}
      {item.said && <p class="ev-why ev-said">{fill('eval_view.agent_said', { quote: item.said })}</p>}
      {item.check && <p class="ev-why">{item.check}</p>}
      {(quote || item.windows.length > 0 || item.reads.length > 0) && (
        <div class="ev-links">
          {quote && <button class="ev-link" type="button" onClick={quote}>{w('eval.quote')}</button>}
          {item.windows.length > 0 && <button class="ev-link" type="button" onClick={lines}>{`${w('eval_view.lines')} ›`}</button>}
          {item.reads.length > 0 && (
            <button class="ev-link" type="button" aria-expanded={reads} onClick={() => setReads(!reads)}>{`${w('eval_view.reads')} ${reads ? '⌄' : '›'}`}</button>
          )}
        </div>
      )}
      {reads && (
        <div class="ev-reads">
          {item.reads.map((r) => <p key={r.who} class="ev-read"><span class="faint">{`${r.who} · `}</span>{r.said}</p>)}
        </div>
      )}
    </div>
  );
}

/** It ended with nothing read: why, in the place of what it found. */
function FailedEval({ said }: { said: string[] }) {
  return (
    <div class="ev-detail">
      <div class="ev-head bad">{`■ ${w('eval_view.kind.failed')}`}</div>
      <div class="ev-big">{w('eval_view.failed')}</div>
      {said.map((l) => <p key={l} class="ev-why">{l}</p>)}
    </div>
  );
}

/** The lines that show an item: each change's file, then its numbered lines, those the reads quoted brighter. */
function LinesOf({ v, item, wide, backTo }: { v: Payload; item: Item; wide: boolean; backTo?: () => void }) {
  return (
    <div class="ev-detail ev-lines" style={tint(item.kind)}>
      <div class="ev-head">{`${MARK[item.kind]} ${fill('eval_view.lines_of', { kind: w(`eval_view.kind.${item.kind}`) })}`}</div>
      {backTo && <button class="ev-link ev-link--back" type="button" onClick={backTo}>{`‹ ${item.text}`}</button>}
      {windowsOf(v, item).map((l) => (
        <div key={l.path} class="ev-window">
          {!wide && <div class="faint">{l.path}</div>}
          <pre class="ev-code">
            {wide && <span class="faint">{l.path}{'\n'}</span>}
            {l.lines.map((line, i) => (
              <span key={i} class="ev-line">
                <span class="ev-n">{line.n ?? ''}</span>
                {/* The diff's mark stays as it is; the quoted words are brighter. */}
                {line.lit ? <>{line.text.slice(0, 1)}<b>{line.text.slice(1)}</b></> : line.text}
                {'\n'}
              </span>
            ))}
          </pre>
        </div>
      ))}
      <p class="faint ev-quoted">{w('eval_view.quoted')}</p>
    </div>
  );
}

export function EvalView({ machine, project, eval: id, at, wide = false }: { machine: Machine; project: string; eval: string; at?: string; wide?: boolean }) {
  const [read, setRead] = useState<{ v: Payload; head: Head | null; agent: string | null } | null>(null);
  const v = read?.v ?? null;
  const head = read?.head ?? null;
  const agent = read?.agent ?? null;
  // Its facts move on as its session does, and as the person decides.
  const told = agent ? m.sessions.value[agent] : undefined;
  // Why it could not be read: said where it would be, until Try again.
  const [failed, setFailed] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const connected = m.link.value === 'connected';
  useEffect(() => {
    if (!connected) return;
    let gone = false;
    void m.request({ type: 'read', what: 'eval_view', project, eval: id })?.then((a) => {
      const r = readOf<Payload>(a, 'eval_view');
      if (gone) return;
      if (r.got) (setRead({ v: r.got, head: (a.head as Head | undefined) ?? null, agent: (a.agent as string | null | undefined) ?? null }), setFailed(null));
      else if (r.failed) setFailed(r.failed);
    });
    return () => {
      gone = true;
    };
  }, [id, tick, connected, told, decidedAt.value]);
  // While the Eval runs, read it again as the reads come back.
  useEffect(() => {
    if (!v || v.closed || failed) return;
    const t = setTimeout(() => setTick((n) => n + 1), 2000);
    return () => clearTimeout(t);
  }, [read]);
  const again = () => (setFailed(null), setTick((n) => n + 1));
  // Until it is read, lines breathe where it will be; a read that failed says why.
  const still = failed ? <ReadFailed text={fill('wait.could_not_read', { why: failed })} again={again} /> : !v && <Coming />;
  const page = pageOf(at);
  const running = !!v && !v.closed && !!v.progress;
  const to = (where: string, push: boolean) => (push ? go : swap)({ name: 'eval', machine: machine.id, project, eval: id, at: where });
  const leaveView = () => leave(['eval']);
  const name = head && fill('tree.eval', { n: String(head.n) });
  const quote = agent && told ? (words: string) => {
    setDraft(agent, quoteInto(talkOf(agent).draft, words));
    document.querySelector<HTMLTextAreaElement>('.message-input')?.focus();
  } : null;
  const top = head && (
    <div class="ev-title">
      <b>{v?.title}<small>{head.scope}</small></b>
      <Facts rows={[
        ...(head.agent ? [['eval.agent', head.agent] as [string, string]] : []),
        ['eval.eval', head.reading ? <span class="good">{`● ${head.eval}`}</span> : head.failed ? <span class="bad">{head.eval}</span> : head.eval],
        ['eval.seal', head.seal],
      ]} />
      {head.may_seal && <button class="small-act" type="button" onClick={() => (sealing.value = { project, eval: id, title: v?.title ?? '', scope: head.scope, agent: told?.session.harness })}>{w('act.seal')}</button>}
      {head.may_undo && <Sign icon="undo" class="small-act is-icon" label={w('offer.undo')} onClick={() => void undo(project, id)} />}
    </div>
  );
  const lost = noteNotAdded.value;
  const note = lost?.eval === id && (
    <Note sign={<span class="needs">■</span>} why={fill('seal.note_why', { why: lost.why })} close={() => (noteNotAdded.value = null)}>
      {lost.on ? fill('seal.note_failed', lost.on) : w('seal.note_nowhere')}
    </Note>
  );
  // Its session's own line and field; where none is known, only Stop while it reads.
  const foot = agent ? <Foot key={agent} agent={agent} wide={wide} on={id} /> : running && <div class={wide ? 'detail-acts detail-acts--wide' : 'detail-acts'}><span class="spacer" /><StopEval project={project} eval={id} /></div>;
  const crumb = (
    <>
      <button class="back ev-back" type="button" onClick={leaveView}>{`‹ ${v?.title ?? ''}`}</button>
      <span class="spacer" />
      {name && <span class="faint ev-n-of">{name}</span>}
    </>
  );

  if (wide) {
    const key = page.name === 'list' ? (running ? null : chosen(v?.items ?? [])?.key ?? null) : page.key;
    const item = v && key ? v.items.find((i) => i.key === key) ?? null : null;
    let right: ComponentChildren = null;
    if (v && page.name === 'lines' && item) right = <LinesOf v={v} item={item} wide backTo={() => to(toItem(item.key), false)} />;
    else if (v && item) right = <Detail key={item.key} item={item} lines={() => to(toLines(item.key), false)} quote={quote && (() => quote(item.big))} />;
    else if (v?.failed) right = <FailedEval said={v.failed.said} />;
    else if (v?.progress && running) right = <Running machine={machine} project={project} eval={id} progress={v.progress} wide />;
    return (
      <>
      <div class="detail-pane ev ev--wide" role="region" aria-label={w('act.eval_view')}>
        {top}
        {note}
        <div class="ev-body">
          <div class="ev-side">
            <div class="ev-crumb">{crumb}</div>
            {v && !failed && <List v={v} notRead={head?.not_read ?? []} on={key} chevrons={false} open={(k) => to(toItem(k), false)} />}
            {still}
          </div>
          <div class="ev-pane">{failed ? null : right}</div>
        </div>
      </div>
      {foot}
      </>
    );
  }

  // A phone: the list, then each item on its own page, then its lines.
  let bar: ComponentChildren = crumb;
  let body: ComponentChildren = still;
  const item = !failed && v && page.name !== 'list' ? v.items.find((i) => i.key === page.key) ?? null : null;
  if (v && item && page.name === 'item') {
    const { k, n } = place(v.items, item);
    bar = (
      <>
        <button class="back ev-back" type="button" onClick={back}>{`‹ ${name ?? w('eval_view.items')}`}</button>
        <span class="spacer" />
        <span class="faint ev-n-of">{fill('eval_view.place', { k: String(k), n: String(n) })}</span>
      </>
    );
    body = <Detail key={item.key} item={item} lines={() => to(toLines(item.key), true)} quote={quote && (() => quote(item.big))} />;
  } else if (v && item && page.name === 'lines') {
    bar = <button class="back ev-back ev-back--long" type="button" onClick={back}>{`‹ ${item.text}`}</button>;
    body = <LinesOf v={v} item={item} wide={false} />;
  } else if (v?.failed && !failed) {
    body = <FailedEval said={v.failed.said} />;
  } else if (v && !failed) {
    const open = (k: string) => {
      opened.value = { ...opened.value, [id]: k };
      to(toItem(k), true);
    };
    const small = running && !v.waiting;
    body = (
      <>
        {running && v.progress && <Running machine={machine} project={project} eval={id} progress={v.progress} wide={false} small={small} />}
        <div class={running && v.waiting ? 'ev-under' : undefined}>
          <List v={v} notRead={head?.not_read ?? []} on={running ? null : opened.value[id] ?? null} chevrons={!running} open={open} />
        </div>
        {small && v.progress && <Reading machine={machine} eval={id} progress={v.progress} />}
      </>
    );
  }
  return (
    <div class="app">
      <div class="appbar ev-bar">{bar}</div>
      <NotKnown />
      {page.name === 'list' && top}
      {note}
      <div class="page ev-page" role="region" aria-label={w('act.eval_view')}>
        <div class={running && !v?.waiting ? 'ev ev--running' : 'ev'}>{body}</div>
      </div>
      {page.name !== 'lines' && foot}
    </div>
  );
}

/** Nothing found yet: the list as it stands before the first read. */
const NOTHING: Payload = { eval_id: '', title: '', closed: false, headline: '', waiting: true, items: [], lines: {}, progress: null };

/** An Eval opening: the page it will be, with nothing found yet and the steps the machine says, until it has an id. */
export function EvalOpening({ project, unit, from, wide }: { project: string; unit: string; from: string; wide: boolean }) {
  const now = useNow(true);
  const job = byOn(project, { work: unit }, ['eval_open']);
  const label = w('eval_view.opening');
  const lines = job ? job.steps.map((s) => stepLine(s, job.heard, now)) : evalLines([{ name: w('wait.opening_eval_line'), light: 'now' }], null, now);
  const top = (
    <div class="ev-title">
      <b>{from}</b>
      <Facts rows={[['eval.eval', <span class="good">{`● ${label}`}</span>], ['eval.seal', w('eval.no_seal')]]} />
    </div>
  );
  const crumb = <button class="back ev-back" type="button" onClick={() => leave(['eval_opening', 'eval'])}>{`‹ ${from}`}</button>;
  const list = <List v={NOTHING} notRead={[]} on={null} chevrons={false} open={() => {}} />;
  const run = (
    <div class={wide ? 'ev-run ev-run--wide' : 'ev-run'}>
      <Ring progress={{ arcs: ['now', 'next', 'next'], label, note: '', steps: [], tests: [] }} small={false} />
      <div class="ev-steps"><Steps lines={lines} /></div>
    </div>
  );
  // The session's own line and field, as on the Eval's page.
  const agent = Object.entries(m.sessions.value).find(([, t]) => t.session.unit === unit)?.[0];
  const foot = agent && <Foot key={agent} agent={agent} wide={wide} />;
  if (wide) {
    return (
      <>
        <div class="detail-pane ev ev--wide" role="region" aria-label={w('act.eval_view')}>
          {top}
          <div class="ev-body">
            <div class="ev-side"><div class="ev-crumb">{crumb}</div>{list}</div>
            <div class="ev-pane">{run}</div>
          </div>
        </div>
        {foot}
      </>
    );
  }
  return (
    <div class="app">
      <div class="appbar ev-bar">{crumb}</div>
      <NotKnown />
      {top}
      <div class="page ev-page" role="region" aria-label={w('act.eval_view')}><div class="ev">{run}<div class="ev-under">{list}</div></div></div>
      {foot}
    </div>
  );
}
