// One piece of a team's work: what came of it, who it was given to, each once
// with its tries, and how its Eval and the person's decision stand.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { go } from '../nav';
import { type Said, type Team, type Work, stepsDone, titleOf, unitOf } from '../weave';
import { fill, w } from '../words';
import { failed } from '../waits';
import { askEval } from './EvalAsk';
import { Facts, Page, Row, Step } from './Page';
import { openerOf, toneClass, useTeam } from './Weave';

export function TeamWork({ machine, project, weave, item, wide }: { machine: Machine; project: string; weave: string; item: string; wide: boolean }) {
  const team = useTeam(project, weave);
  const work = team?.work.find((x) => x.item === item);
  if (!team || !work) return <Page title={titleOf(weave)} from={titleOf(weave)} wide={wide} close><p class="dim">{w('team.done')}</p></Page>;
  const openPane = openerOf(machine.id, project, wide);
  const openEval = (id: string) => () => go({ name: 'eval', machine: machine.id, project, eval: id });
  const { now, before, said } = work;
  const waits = team.standing === 'held' && !work.over;
  const facts: [string, ComponentChildren][] = [['team.team_label', stepsDone(work)]];
  if (now) facts.push(['eval.eval', now.found === null ? <span class="good">{`● ${w('eval.reading')}`}</span> : <button class="ev-link" type="button" onClick={openEval(now.eval)}>{`${now.found} ›`}</button>]);
  else if (work.done) facts.push(['eval.eval', w(work.files === 0 ? 'eval.no_file' : 'eval.no_seal')]);
  if (now?.seal) facts.push(['eval.seal', now.seal]);
  return (
    <Page title={work.title} status={work.held ? `■ ${w('team.held')}` : work.status} tone={toneClass(work.tone)} aside={fill('team.work_of', { team: team.title, at: work.when })} from={team.title} wide={wide} close
      acts={(waits || work.done) && <Acts team={team} work={work} project={project} waits={waits} />}
      facts={<Facts rows={facts} />}>
      {(said || before.length > 0) && (
        <>
          <span class="detail-label unit-label">{w(work.over && !work.done ? 'team.why_not_done' : 'team.result_label')}</span>
          <div class="workflow">
            {said && <Row kind={saidBy(said)}>{said.text}</Row>}
            {before.map((e) => (
              <Row key={e.eval} kind={fill('team.earlier_result', { at: e.when })} go={openEval(e.eval)}>
                {e.seal && `${e.seal} · `}<span class={e.clear ? '' : 'needs'}>{e.found}</span>
              </Row>
            ))}
          </div>
        </>
      )}
      {work.given.length > 0 && (
        <>
          <span class="detail-label unit-label">{w('team.steps_label')}</span>
          <div class="workflow">
            {work.given.map((g, i) => {
              const past = g.session;
              const to = (g.pane !== null && openPane(g.pane)) || (past ? () => go({ name: 'past_session', machine: machine.id, project, session: past }) : null);
              return <Step key={i} n={i + 1} kind={g.agent} tone={toneClass(g.tone)} text={g.text} asides={g.asides} go={to} />;
            })}
          </div>
        </>
      )}
    </Page>
  );
}

/** Who said it, and when. */
export const saidBy = (x: Said) => [x.by, x.when].filter(Boolean).join(' · ');

/** What the person may do: a held team goes on first; what it made of the work may be read, until they decided on it. */
function Acts({ team, work, project, waits }: { team: Team; work: Work; project: string; waits: boolean }) {
  const [busy, setBusy] = useState(false);
  const resume = async () => {
    setBusy(true);
    failed.value = await m.weaveAct(project, 'resume', team.name);
    setBusy(false);
  };
  if (waits) return <button class="tree-act tree-act--go" type="button" aria-busy={busy || undefined} onClick={() => void resume()}>{w('team.resume')}</button>;
  // Eval reads changed files: with none, it has nothing to read.
  const settled = work.now !== null ? work.now.found === null || work.now.seal !== null : work.files === 0;
  return <button class={settled ? 'tree-act' : 'tree-act tree-act--go'} type="button" disabled={settled} onClick={() => askEval(project, unitOf(work.item))}>{w('act.eval')}</button>;
}
