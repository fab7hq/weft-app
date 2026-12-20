// One piece of a team's work: who it was given to, each once with its tries,
// how its Eval and the person's decision stand, and what they may do.
import type { Machine } from '../api';
import * as m from '../machine';
import { go } from '../nav';
import { stepsDone, titleOf, unitOf } from '../weave';
import { fill, w } from '../words';
import { useState } from 'preact/hooks';
import { failed } from '../waits';
import { askEval } from './EvalAsk';
import { Facts, Page, Step } from './Page';
import { sealing } from './Seal';
import { openerOf, toneClass, useTeam } from './Weave';

export function TeamWork({ machine, project, weave, item, wide }: { machine: Machine; project: string; weave: string; item: string; wide: boolean }) {
  const team = useTeam(project, weave);
  const work = team?.work.find((x) => x.item === item);
  const [busy, setBusy] = useState(false);
  // Decided, it is no longer the team's: its Evals are in History.
  if (!team || !work) return <Page title={titleOf(weave)} from={titleOf(weave)} wide={wide}><p class="dim">{w('team.done')}</p></Page>;
  const e = work.eval;
  const openPane = openerOf(machine.id, project, wide);
  const resume = async () => {
    setBusy(true);
    failed.value = await m.weaveAct(project, 'resume', weave);
    setBusy(false);
  };
  const openEval = () => e && go({ name: 'eval', machine: machine.id, project, eval: e.id });
  const none = w('eval.no_seal');
  // A held team goes on first; its agents done, the work may be read, and decided on once it was.
  const acts = team.standing === 'held' ? <button class="tree-act tree-act--go" type="button" aria-busy={busy || undefined} onClick={() => void resume()}>{w('team.resume')}</button>
    : work.over && !e?.reading ? (
      <>
        {e?.may_seal && <button class="tree-act" type="button" onClick={() => (sealing.value = { project, eval: e.id, title: work.title })}>{w('act.seal')}</button>}
        <button class="tree-act tree-act--go" type="button" onClick={() => askEval(project, unitOf(item))}>{w('act.eval')}</button>
      </>
    ) : null;
  return (
    <Page title={work.title} status={work.held ? `■ ${w('team.held')}` : work.status} tone={toneClass(work.tone)} aside={fill('team.work_of', { team: team.title, at: work.since })} from={team.title} wide={wide} acts={acts}
      facts={<Facts rows={[
        ['team.team_label', stepsDone(work)],
        ['eval.eval', !e ? none : e.reading ? <span class="good">{`● ${e.eval}`}</span> : <button class="ev-link" type="button" onClick={openEval}>{`${e.eval} ›`}</button>],
        ['eval.seal', e?.seal || none],
      ]} />}>
      <span class="detail-label unit-label">{w('team.steps_label')}</span>
      <div class="workflow">
        {work.given.map((g, i) => {
          const past = g.session;
          const to = (g.pane !== null && openPane(g.pane)) || (past ? () => go({ name: 'past_session', machine: machine.id, project, session: past }) : null);
          return <Step key={i} n={i + 1} kind={g.agent} tone={toneClass(g.tone)} text={g.text} asides={g.asides} go={to} />;
        })}
      </div>
    </Page>
  );
}
