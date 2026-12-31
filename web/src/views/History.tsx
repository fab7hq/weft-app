// History in the list's place: a project's ended sessions, and its Evals
// with how each came out. Beside it, or over it on a phone, what a row opens:
// a session's conversation with Resume, an Eval, or the record of one an
// earlier Weft made, which is only read.
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { Machine } from '../api';
import { dayOf, dayTime, stamp } from '../bar';
import * as m from '../machine';
import { go, here, leaveHistory } from '../nav';
import { type Ended, type Past, count, endedIn, foundIn, idOf, left, spanOf } from '../past';
import { why } from '../waits';
import { calledOf, decision, fill, reportTone, reportWord, statusTone, statusWord, w } from '../words';
import { mayResume, resume, shortId } from './Asked';
import { Conversation } from './Conversation';
import { teamOfSession, titleOf } from '../weave';
import { ResumeFoot } from './Foot';
import { Page, Step, Still, useRead } from './Page';
import { Coming, ReadFailed } from './Wait';

/** What is looked for, and the earlier sessions read for it; one project's at a time. */
interface Looked {
  project: string;
  q: string;
  /** Of what search these pages are. */
  of: string;
  rows: Ended[];
  next: string | null;
  total: number | null;
  asking: boolean;
  failed: string | null;
}
const fresh = (project: string): Looked => ({ project, q: '', of: '', rows: [], next: null, total: null, asking: false, failed: null });
const looked = signal<Looked>(fresh(''));
const set = (to: Partial<Looked>) => (looked.value = { ...looked.value, ...to });

/** The next page of the earlier sessions `q` finds. */
async function more(project: string, q: string): Promise<void> {
  const l = looked.value;
  const after = l.of === q && l.total !== null ? l.next : null;
  set({ of: q, rows: after ? l.rows : [], total: after ? l.total : null, next: null, asking: true, failed: null });
  const answer = await m.request({ type: 'read', what: 'sessions', project, q, ...(after && { after }) });
  // Another search, or another project, since.
  if (looked.value.project !== project || looked.value.of !== q) return;
  if (answer?.type !== 'ok') return void set({ asking: false, next: after, failed: answer ? why(answer) : w('web.why.not_connected') });
  const page = answer.sessions as { rows: Ended[]; next: string | null; total: number };
  set({ asking: false, rows: [...(after ? looked.value.rows : []), ...page.rows], next: page.next, total: page.total });
}

const projectOf = (name: string) => m.tree.value.find((p) => p.project === name);
/** The ended sessions the tree's message carries. */
const carried = (name: string) => (projectOf(name)?.agents.rows ?? []).filter((r) => r.state === 'ended');
const offsetOf = (now: number) => -new Date(now).getTimezoneOffset() * 60_000;

const Section = ({ name }: { name: string }) => <div class="tree-section" role="none"><span class="tree-section-name">{name}</span></div>;

function Row({ title, by, at, said, on, wide, open }: { title: string; by: string; at: number; said: preact.ComponentChildren; on: boolean; wide: boolean; open: () => void }) {
  const now = Date.now();
  return (
    <div class="tree-row done-row" role="treeitem" tabIndex={0} aria-label={`${title} · ${by}`} aria-selected={on} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()}>
      <span class="done-lines">
        <span class="work-line"><span class="work-title">{title}</span><span class="agent-sep">·</span><span class="work-harness">{by}</span></span>
        <span class="done-said">{said}</span>
      </span>
      <span class="agent-at">{at > 0 ? dayOf(at, now, offsetOf(now)) : ''}</span>
      {!wide && <span class="tree-more" aria-hidden="true">›</span>}
    </div>
  );
}

export function HistoryList({ machine, project, wide }: { machine: Machine; project: string; wide: boolean }) {
  if (looked.value.project !== project) looked.value = fresh(project);
  const l = looked.value;
  const q = l.q.trim();
  const p = projectOf(project);
  // Read again as a session's Eval, or the decision on it, moves on.
  const moved = Object.values(m.sessions.value).map((t) => [t.session.eval, t.evals.length]);
  const read = useRead<{ evals: Past[] }>({ project }, 'past', [JSON.stringify(moved), p?.agents.ended]);
  useEffect(() => {
    if (!q) return void (l.of && set({ of: '', rows: [], total: null, next: null, failed: null }));
    if (l.of === q) return;
    const t = setTimeout(() => void more(project, q), 200);
    return () => clearTimeout(t);
  }, [project, q]);
  const v = here();
  const at = v?.name === 'past_session' ? v.session : v?.name === 'eval' ? v.eval : v?.name === 'work' ? v.unit : null;
  const earlier = p?.agents.earlier ?? 0;
  const past = read.got?.evals ?? [];
  const own = endedIn(carried(project), q);
  const pages = l.of === q ? l.rows : [];
  const ended = [...own, ...pages];
  const rest = left(pages.length, l.of === q && l.total !== null ? l.total : q ? 0 : earlier);
  const evals = foundIn(past, q);
  const total = carried(project).length + earlier + past.length;
  const reading = !read.got && !read.failed;
  const any = ended.length > 0 || rest || l.asking || l.failed || evals.length > 0;
  const to = { machine: machine.id, project };
  const decided = (r: Past) => <>{r.decided}{r.found && <>{' · '}<span class={r.clean ? 'good' : 'needs'}>{r.found}</span></>}</>;
  return (
    <div class="tree done" role="tree" aria-label={w('past.title')}>
      <div class="done-head">
        <button class="done-back" type="button" onClick={leaveHistory}>{`‹ ${project.split('/').pop()}`}</button>
        <span class="done-title">{w('past.title')}</span>
        <span class="spacer" />
        {!reading && <span class="done-count">{count(total)}</span>}
      </div>
      <div class={l.q ? 'tree-search tree-search--on' : 'tree-search'}>
        <span class="tree-glass" aria-hidden="true">⌕</span>
        <input class="tree-field" type="search" aria-label={w('past.search')} placeholder={w('past.search')} autocomplete="off" value={l.q} onInput={(e) => set({ q: (e.target as HTMLInputElement).value })} />
        {l.q && <button class="tree-clear" type="button" aria-label={w('web.search.clear')} onClick={() => set({ q: '' })}>✕</button>}
      </div>
      {(ended.length > 0 || rest || l.asking || l.failed) && <Section name={w('past.sessions')} />}
      {ended.map((r) => {
        const key = `${r.harness}/${r.session}`;
        return <Row key={key} title={r.title || shortId(r.session)} by={calledOf(r)} at={r.at} said={w('state.ended')} on={wide && at === key} wide={wide} open={() => go({ name: 'past_session', ...to, session: key })} />;
      })}
      {l.asking ? <div class="tree-row"><Coming lines={[70]} /></div>
        : l.failed ? <ReadFailed text={fill('wait.could_not_read', { why: l.failed })} again={() => void more(project, q)} />
        : rest && (
          <div class="tree-row tree-row--earlier" role="treeitem" tabIndex={0} aria-label={rest.more} onClick={() => void more(project, q)} onKeyDown={(e) => e.key === 'Enter' && void more(project, q)}>
            <span class="tree-name">{rest.more}</span><span class="tree-aside">{rest.shown}</span>
          </div>
        )}
      {evals.length > 0 && <Section name={w('past.evals')} />}
      {evals.map((r) => <Row key={r.id} title={r.title} by={r.by} at={r.at} said={decided(r)} on={wide && at === r.id} wide={wide} open={() => go(r.earlier ? { name: 'work', ...to, unit: r.id } : { name: 'eval', ...to, eval: r.id })} />)}
      {reading && <div class="tree-row"><Coming lines={[70]} /></div>}
      {read.failed && <ReadFailed text={fill('wait.could_not_read', { why: read.failed })} again={read.again} />}
      {!any && !reading && !read.failed && <p class="tree-next">{q ? fill('past.none', { q }) : w('past.empty')}</p>}
    </div>
  );
}

/** An ended session: what was said in it, and Resume. */
export function PastSession({ machine, project, session: key, wide }: { machine: Machine; project: string; session: string; wide: boolean }) {
  const { harness, session } = idOf(key);
  const held = [...(projectOf(project)?.agents.rows ?? []), ...looked.value.rows].find((r) => r.harness === harness && r.session === session);
  // Come to from a team's work, it may stand in no list yet.
  const [found, setFound] = useState<Ended | null>(null);
  const connected = m.link.value === 'connected';
  useEffect(() => {
    if (held || !connected) return;
    void m.request({ type: 'read', what: 'sessions', project, q: session })?.then((a) => a.type === 'ok' && setFound((a.sessions as { rows: Ended[] }).rows.find((r) => r.session === session) ?? null));
  }, [key, connected, !held]);
  const r: Ended | null = held ?? found;
  const now = Date.now();
  const stops = r && mayResume(r);
  const team = r ? null : teamOfSession(m.weaves.value[project] ?? [], harness, session);
  return (
    <Page title={r?.title || shortId(session)} status={w(r?.state === 'running' ? 'state.running' : 'state.ended')} from={w('past.title')} wide={wide} plain
      aside={r ? `${harness} · ${r.started === undefined ? dayTime(r.at, now, offsetOf(now)) : spanOf(r.started, r.at, now, offsetOf(now))}` : harness}>
      <div class={wide ? 'agent--wide past-talk' : 'past-talk'}>
        <Conversation key={key} agent={key} past={project} wide={wide} />
      </div>
      {r && (stops === null ? <ResumeFoot resume={() => void resume(machine.id, project, harness, session)} /> : <div class="detail-acts"><p class="ask-hint">{stops}</p></div>)}
      {team !== null && <div class="detail-acts team-step-foot"><p class="ask-hint">{fill('session.team_step', { team: titleOf(team) })}</p></div>}
    </Page>
  );
}

/** One step of earlier work, as the machine recorded it. */
type Was =
  | { step: 'ask'; unit: string; title: string; follow_up: boolean; aside: string }
  | { step: 'eval'; eval: string; n: number; report: m.Report | null; aside: string }
  | { step: 'seal'; seal: string; n: number; decision: string; reason?: string | null; aside: string }
  | { step: 'not_sealed' };
interface Work { unit: string; title: string; harness: string; status: m.Status; aside: string; steps: Was[] }

/** Work an earlier Weft had read: what was asked, found and decided, in order. */
export function PastWork({ machine, project, unit, wide }: { machine: Machine; project: string; unit: string; wide: boolean }) {
  const r = useRead<Work>({ project, unit }, 'work');
  const d = r.failed ? null : r.got;
  const from = w('past.title');
  if (!d) return <Page title="" from={from} wide={wide}><Still r={r} /></Page>;
  const to = { machine: machine.id, project };
  const step = (s: Was, i: number) => {
    const n = i + 1;
    if (s.step === 'ask') return <Step key={n} n={n} kind={w(s.follow_up ? 'act.follow_up' : 'act.ask')} text={s.title} asides={[s.aside]} go={() => go({ name: 'detail', ...to, unit: s.unit })} />;
    if (s.step === 'eval') {
      return (
        <Step key={n} n={n} kind={fill('tree.eval', { n: String(s.n) })} tone={s.report ? reportTone(s.report) : 'needs'} text={s.report ? reportWord(s.report) : w('tree.judging')} asides={[s.aside]} go={() => go({ name: 'eval', ...to, eval: s.eval })}>
          <span class="step-view">{`${w('act.eval_view')} ›`}</span>
        </Step>
      );
    }
    if (s.step === 'seal') return <Step key={n} n={n} kind={w('act.seal')} text={[s.decision, s.reason].filter(Boolean).join(' · ')} asides={[s.aside]} go={() => go({ name: 'seal', ...to, seal: s.seal })} />;
    return <Step key={n} n={n} kind={w('act.seal')} tone="faint" text={w('unit.not_sealed')} />;
  };
  return (
    <Page title={d.title} status={!wide && d.status.state === 'sealed' ? decision(d.status.decision) : statusWord(d.status)} tone={statusTone(d.status)} aside={d.aside} from={from} wide={wide}>
      <p class="set-save set-save--no unit-earlier" role="note"><span aria-hidden="true">■</span><span>{w('unit.earlier')}</span></p>
      <div class="workflow">{d.steps.map(step)}</div>
    </Page>
  );
}

/** An Ask of earlier work: its words, and the session it was asked in. */
export function PastAsk({ machine, project, unit, wide }: { machine: Machine; project: string; unit: string; wide: boolean }) {
  const r = useRead<{ title: string; harness: string; ask: { aside: string; lines: string[] }; session: Ended | null }>({ unit }, 'detail');
  const d = r.failed ? null : r.got;
  if (!d) return <Page title="" from={w('past.title')} wide={wide}><Still r={r} /></Page>;
  const s = d.session;
  const lines = d.ask.lines.filter((x) => x.trim() !== '');
  return (
    <Page title={d.title} status={d.harness} aside={d.ask.aside} from={w('past.title')} wide={wide}>
      {lines.map((x, i) => <p key={i} class={x.endsWith(':') ? 'detail-line dim' : 'detail-line'}>{x}</p>)}
      {s?.session && <button class="detail-link" type="button" onClick={() => go({ name: 'past_session', machine: machine.id, project, session: `${s.harness}/${s.session}` })}>{`${w('web.detail.its_session')} ›`}</button>}
    </Page>
  );
}

interface Sealed { seal: string; decision: string; at: number | null; eval: { eval: string; n: number; report: m.Report | null } | null; asks: { unit: string; title: string; harness: string }[]; next: string | null; total: number }

/** A Seal of earlier work: the decision, the Eval and the Asks it covered, and whether its receipt still holds. */
export function PastSeal({ machine, project, seal, wide }: { machine: Machine; project: string; seal: string; wide: boolean }) {
  const r = useRead<Sealed>({ project, seal }, 'seal');
  // RingFrame checks the receipt against the work as it is now, which takes a while: nothing else waits for it.
  const c = useRead<{ receipt: string; holds: boolean | null; broken: string[] }>({ project, seal }, 'receipt');
  const [more, setMore] = useState<{ asks: Sealed['asks']; next: string | null } | null>(null);
  const d = r.failed ? null : r.got;
  if (!d) return <Page title="" from={w('past.title')} wide={wide}><Still r={r} /></Page>;
  const asks = [...d.asks, ...(more?.asks ?? [])];
  const next = more ? more.next : d.next;
  const to = { machine: machine.id, project };
  const page = async () => {
    const a = await m.request({ type: 'read', what: 'seal', project, seal, after: next });
    if (a?.type !== 'ok') return;
    const got = a.seal as Sealed;
    setMore({ asks: [...(more?.asks ?? []), ...got.asks], next: got.next });
  };
  const held = c.failed ? null : c.got;
  return (
    <Page title={`${w('act.seal')} · ${d.decision}`} from={w('past.title')} wide={wide}
      aside={[d.at !== null && fill('web.seal.sealed', { time: stamp(d.at) }), d.total === 1 ? w('web.detail.covers_one') : fill('web.detail.covers', { n: String(d.total) })].filter(Boolean).join(' · ')}>
      <div class="workflow">
        {d.eval && <Step n={1} kind={fill('tree.eval', { n: String(d.eval.n) })} tone={d.eval.report ? reportTone(d.eval.report) : 'needs'} text={d.eval.report ? reportWord(d.eval.report) : w('tree.judging')} go={() => go({ name: 'eval', ...to, eval: d.eval!.eval })} />}
        {asks.map((a, i) => <Step key={a.unit} n={i + (d.eval ? 2 : 1)} kind={w('act.ask')} text={a.title} asides={[a.harness]} go={() => go({ name: 'detail', ...to, unit: a.unit })} />)}
      </div>
      {next && <button class="detail-link" type="button" onClick={() => void page()}>{left(asks.length, d.total)?.more}</button>}
      <div class="detail-note">
        {c.failed ? <ReadFailed text={fill('wait.could_not_check_receipt', { why: c.failed })} again={c.again} />
          : !held ? <p class="detail-line dim">{w('wait.checking_receipt')}</p>
          : held.holds === true ? <p class="detail-line detail-line--good">{w('web.seal.holds')}</p>
          : held.holds === false && <><p class="detail-line detail-line--loud">{w('web.seal.broken')}</p>{held.broken.map((b) => <p key={b} class="detail-line detail-line--needs">{b}</p>)}</>}
        <p class="detail-line dim">{w('web.seal.final')}</p>
      </div>
    </Page>
  );
}
