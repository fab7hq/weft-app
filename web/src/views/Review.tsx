// To review (card 20.14): every run of a team waiting for the person, oldest
// first, each with what its Eval found; the one open with the lead's ready
// note and its Eval, and Seal. Seal the ones with nothing found seals each
// run whose Eval found nothing, one Seal each, all accepted, at one press.
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import { clock } from '../bar';
import type { EvalDetail } from '../evalview';
import * as m from '../machine';
import { back, go, swap } from '../nav';
import { questionsRead, sealMessage } from '../seal';
import { type Review, changesOf, reviewsOf, titleOf } from '../weave';
import { fill, w } from '../words';
import { act } from './Asked';
import { evalWork, sealWork } from './Bar';
import { useRead } from './Details';
import { itemTitle, toneClass, unitOf, viewOf } from './Weave';

/** What a run's Eval found, said: `Eval: nothing found`, its words split around what it found. */
function Found({ r }: { r: Review }) {
  if (!r.found) return <>{w('team.no_eval_yet')}</>;
  const [pre, post] = w('team.eval_of').split('{said}');
  return <>{pre}<span class={toneClass(r.found.tone)}>{r.found.said}</span>{post}</>;
}

/** The run's latest Eval: what it found first, when it was read and how much it settled, and its Eval view. */
function EvalFound({ machine, project, eval: id }: { machine: string; project: string; eval: string }) {
  const d = useRead<EvalDetail>({ project, eval: id }, 'eval').got;
  if (!d) return null;
  const found = d.report?.faults ?? 0;
  const first = d.items.find((i) => i.kind !== 'settled');
  const settled = d.items.filter((i) => i.kind === 'settled').length;
  const at = d.at ? clock(d.at - new Date(d.at).getTimezoneOffset() * 60_000) : '';
  return (
    <div class="review-box review-eval">
      <span class="review-text">
        <span>
          <span class={found ? 'needs' : 'good'}>{found ? fill('team.found', { n: String(found) }) : w('team.nothing_found')}</span>
          {found > 0 && first && ` · ${first.text}`}
        </span>
        <span class="review-by">{fill('team.read_settled', { time: at, n: String(settled) })}</span>
      </span>
      <button type="button" class="review-link" onClick={() => go({ name: 'eval', machine, project, eval: id })}>{w('team.eval_view')}</button>
    </div>
  );
}

/** CHANGES: what the run changed in each repo, the workspace's first; nothing while it is read, nor for a repo with
 * no files. */
function ChangesPart({ project, unit }: { project: string; unit: string }) {
  const repos = changesOf(useRead<unknown>({ project, unit }, 'changes').got);
  if (repos.length === 0) return null;
  const lines = (added: string, removed: string) => (
    <>
      {added && <span class="good">{added}</span>}
      {added && removed && ' '}
      {removed && <span class="needs">{removed}</span>}
    </>
  );
  return (
    <>
      <div class="review-label">{w('team.changes')}</div>
      <div class="review-box review-changes">
        {repos.map((r) => (
          <div key={r.repo} class="review-repo">
            <span class="review-file">
              <b>{r.repo}</b>
              <span class="review-lines">{lines(r.added, r.removed)}{` · ${r.files}`}</span>
            </span>
            {r.list.map((f) => (
              <span key={f.path} class="review-file">
                <span class="review-path">{f.path}</span>
                <span class="review-lines">{lines(f.added, f.removed)}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

/** EVAL: the run's latest Eval, else Eval, which stays the person's to start. */
function EvalPart({ machine, project, unit }: { machine: string; project: string; unit: string }) {
  const steps = useRead<{ steps?: { step: string; eval?: string }[] }>({ project, unit }, 'work', [JSON.stringify(unitOf(project, unit)?.status)]).got?.steps ?? [];
  const last = steps.filter((s) => s.step === 'eval').at(-1)?.eval;
  return (
    <>
      <div class="review-label">{w('team.eval_label')}</div>
      {last ? <EvalFound machine={machine} project={project} eval={last} /> : (
        <div class="review-box review-eval">
          <span class="review-text">{w('team.no_eval_yet')}</span>
          <button type="button" class="team-btn" onClick={() => void evalWork(project, unit, unitOf(project, unit)?.eval ?? null)}>{w('act.eval')}</button>
        </div>
      )}
    </>
  );
}

export function ReviewScreen({ machine, project, weave, unit, wide }: { machine: Machine; project: string; weave: string; unit?: string; wide: boolean }) {
  const view = viewOf(project, weave);
  const report = (item: string) => {
    const s = unitOf(project, item)?.status;
    return s?.state === 'evaluated' ? s.report : null;
  };
  const runs = view ? reviewsOf(view, itemTitle(project), report, Date.now()) : [];
  const open = runs.find((r) => r.item === unit) ?? runs[0] ?? null;
  const clean = runs.filter((r) => r.clean);
  const [sealing, setSealing] = useState(false);
  const pick = (item: string) => swap({ name: 'review', machine: machine.id, project, weave, unit: item });
  // One Seal per run whose Eval found nothing, each accepted; a run whose Eval left questions waits for its own Seal.
  const sealClean = async () => {
    if (sealing) return;
    setSealing(true);
    for (const r of clean) {
      const q = await m.request(questionsRead(project, r.item));
      const asked = q?.type === 'ok' ? (q.questions as { questions?: unknown[] } | undefined)?.questions ?? [] : null;
      const eval_ = q?.type === 'ok' ? q.eval : null;
      if (asked === null || asked.length > 0 || typeof eval_ !== 'string') continue;
      await act(sealMessage({ project, unit: r.item, eval: eval_ }, 'accepted', null));
    }
    setSealing(false);
  };
  const title = titleOf(weave);
  const count = runs.length > 0 && <span class="review-n needs">{`■ ${runs.length}`}</span>;
  const row = (r: Review) => (
    <button key={r.item} type="button" class={r === open ? 'review-row review-row--on' : 'review-row'} aria-current={r === open || undefined} onClick={() => pick(r.item)}>
      <span class="review-row-title">{r === open ? <b>{r.title}</b> : r.title}<span class="review-when">{r.when}</span></span>
      <span class="review-row-said">
        {wide && `${w('team.ready')} · `}<Found r={r} />
        {!wide && r === open && <> · <span class="needs">{`■ ${w(r.found ? 'team.waits_seal' : 'team.waits_eval')}`}</span></>}
      </span>
    </button>
  );
  const seal = (r: Review) => <button type="button" class="team-btn team-btn--go review-seal" onClick={() => void sealWork(project, r.item, unitOf(project, r.item)?.seal ?? null)}>{w('team.seal')}</button>;
  const sealAll = clean.length > 0 && (
    <button type="button" class={wide ? 'team-btn' : 'team-btn team-btn--foot'} aria-busy={sealing || undefined} onClick={() => void sealClean()}>{fill('team.seal_clean', { n: String(clean.length) })}</button>
  );
  const parts = (r: Review) => (
    <>
      <div class="review-label">{w('team.ready_label')}</div>
      <div class="review-box">
        <span class="review-text">
          <span>{r.said}</span>
          <span class="review-by">{r.by}</span>
        </span>
      </div>
      <ChangesPart key={`${r.item} changes`} project={project} unit={r.item} />
      <EvalPart key={r.item} machine={machine.id} project={project} unit={r.item} />
    </>
  );
  if (wide) {
    return (
      <div class="review review--wide">
        <nav class="review-list" aria-label={w('team.to_review')}>
          <div class="review-head">
            <button type="button" class="coach-back" onClick={back}>{`‹ ${title}`}</button>
            <b>{w('team.to_review')}</b>
            {count}
          </div>
          {runs.map(row)}
        </nav>
        <main class="review-run">
          {open && (
            <>
              <div class="review-run-head">
                <span class="review-run-title">{open.title}</span>
                <span class="team-standing needs">{`■ ${w(open.found ? 'team.waits_seal' : 'team.waits_eval')}`}</span>
                <span class="review-steps">{open.steps}</span>
              </div>
              <div class="review-parts">{parts(open)}</div>
            </>
          )}
          <div class="review-acts">
            {open && seal(open)}
            <span class="spacer" />
            {sealAll}
            <button type="button" class="team-btn" onClick={back}>{w('team.close')}</button>
          </div>
        </main>
      </div>
    );
  }
  return (
    <div class="app">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${title}`}</button>
        <h1 class="team-title">{w('team.to_review')}</h1>
        {count}
      </div>
      <div class="review">
        {runs.map((r) => (r === open ? (
          <div key={r.item} class="review-open">
            {row(r)}
            <div class="review-parts">
              {parts(r)}
              {seal(r)}
            </div>
          </div>
        ) : row(r)))}
      </div>
      {sealAll && <div class="team-foot">{sealAll}</div>}
    </div>
  );
}
