// History in the list's place: a project's ended sessions, and its Evals
// with how each came out. Beside it, or over it on a phone, what a row opens:
// a session's conversation with Resume, an Eval, or the record of one an
// earlier Weft made, which is only read.
import { useEffect, useState } from 'preact/hooks';
import type { Machine } from '../api';
import { dayOf, dayTime, stamp } from '../bar';
import { link } from '../machine';
import * as m from '../said';
import { go, here, leaveHistory } from '../nav';
import { type Sealed, type Was, carried, find, listed, lookIn, more, moreAsks, projectOf, search, typed, useAsk, usePast, useReceipt, useSeal, useWork } from '../history';
import { type Ended, type Past, count, endedIn, foundIn, idOf, left, mayResume, shortId, spanOf } from '../past';
import { resume } from '../starting';
import { calledOf, decision, fill, reportTone, reportWord, statusTone, statusWord, w } from '../words';
import { Conversation } from './Conversation';
import { teamOfSession } from '../teampanes';
import { titleOf } from '../teamread';
import { ResumeFoot } from './Foot';
import { Page, Step, Still } from './Page';
import { Coming, ReadFailed } from './Wait';

const offsetOf = (now: number) => -new Date(now).getTimezoneOffset() * 60_000;

const Section = ({ name }: { name: string }) => <div class="tree-section" role="none"><span class="tree-section-name">{name}</span></div>;

function Row({ title, whole = title, by, at, said, on, wide, open }: { title: string; whole?: string; by: string; at: number; said: preact.ComponentChildren; on: boolean; wide: boolean; open: () => void }) {
  const now = Date.now();
  return (
    <div class="tree-row done-row" role="treeitem" tabIndex={0} aria-label={`${title} · ${by}`} aria-selected={on} onClick={open}>
      <span class="done-lines">
        <span class="work-line"><span class="work-title" title={whole}>{title}</span><span class="agent-sep">·</span><span class="work-harness">{by}</span></span>
        <span class="done-said">{said}</span>
      </span>
      <span class="agent-at">{at > 0 ? dayOf(at, now, offsetOf(now)) : ''}</span>
      {!wide && <span class="tree-more" aria-hidden="true">›</span>}
    </div>
  );
}

export function HistoryList({ machine, project, wide }: { machine: Machine; project: string; wide: boolean }) {
  const l = lookIn(project);
  const q = l.q.trim();
  const p = projectOf(project);
  const read = usePast(project);
  useEffect(() => search(project, q), [project, q]);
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
        <input class="tree-field" type="search" aria-label={w('past.search')} placeholder={w('past.search')} autocomplete="off" value={l.q} onInput={(e) => typed((e.target as HTMLInputElement).value)} />
        {l.q && <button class="tree-clear" type="button" aria-label={w('web.search.clear')} onClick={() => typed('')}>✕</button>}
      </div>
      {(ended.length > 0 || rest || l.asking || l.failed) && <Section name={w('past.sessions')} />}
      {ended.map((r) => {
        const key = `${r.harness}/${r.session}`;
        return <Row key={key} title={r.title || shortId(r.session)} whole={r.whole || undefined} by={calledOf(r)} at={r.at} said={w('state.ended')} on={wide && at === key} wide={wide} open={() => go({ name: 'past_session', ...to, session: key })} />;
      })}
      {l.asking ? <div class="tree-row"><Coming lines={[70]} /></div>
        : l.failed ? <ReadFailed text={fill('wait.could_not_read', { why: l.failed })} again={() => void more(project, q)} />
        : rest && (
          <div class="tree-row tree-row--earlier" role="treeitem" tabIndex={0} aria-label={rest.more} onClick={() => void more(project, q)}>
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
  const held = listed(project, harness, session);
  // Come to from a team's work, it may stand in no list yet.
  const [found, setFound] = useState<Ended | null>(null);
  const connected = link.value === 'connected';
  useEffect(() => {
    if (!held && connected) find(project, session, setFound);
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

/** Work an earlier Weft had read: what was asked, found and decided, in order. */
export function PastWork({ machine, project, unit, wide }: { machine: Machine; project: string; unit: string; wide: boolean }) {
  const r = useWork(project, unit);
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
  const r = useAsk(unit);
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

/** A Seal of earlier work: the decision, the Eval and the Asks it covered, and whether its receipt still holds. */
export function PastSeal({ machine, project, seal, wide }: { machine: Machine; project: string; seal: string; wide: boolean }) {
  const r = useSeal(project, seal);
  // RingFrame checks the receipt against the work as it is now, which takes a while: nothing else waits for it.
  const c = useReceipt(project, seal);
  const [more, setMore] = useState<{ asks: Sealed['asks']; next: string | null } | null>(null);
  const d = r.failed ? null : r.got;
  if (!d) return <Page title="" from={w('past.title')} wide={wide}><Still r={r} /></Page>;
  const asks = [...d.asks, ...(more?.asks ?? [])];
  const next = more ? more.next : d.next;
  const to = { machine: machine.id, project };
  const page = async () => {
    const got = await moreAsks(project, seal, next);
    if (got) setMore({ asks: [...(more?.asks ?? []), ...got.asks], next: got.next });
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
