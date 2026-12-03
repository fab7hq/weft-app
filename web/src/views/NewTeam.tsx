// New team and Change (cards 20.4–20.6): pick the agent that makes the team,
// or changes it, with the person; it opens in its own pane with the weave
// skill, as Start an agent opens one. Beside that pane (a desktop) or under
// it (a phone): the team's rows as its folder now reads, or its test round
// live, the files changed, and Test and Save once the team reads.
import { effect, signal, untracked } from '@preact/signals';
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { back, here, swap } from '../nav';
import { type Made, type Making, agentOfPane, makeVerb, makingOf, paneOfAgent, roundOf, summaryOf, teamOf, titleOf } from '../weave';
import { fill, w } from '../words';
import { during, failed, working } from '../waits';
import { TeamRows, itemTitle, openerOf, toneClass, viewOf } from './Weave';

/** The panes this device made to make or change a team: each shows its panel before a view names it. */
export const made = signal<Made[]>([]);

/** Once the machine lists the new pane's agent, open it as Start an agent does; not when the person went elsewhere. */
function openWhenListed(machine: string, project: string, pane: number): void {
  const from = here();
  let stop: (() => void) | null = null;
  let done = false;
  stop = effect(() => {
    const agent = agentOfPane(m.agents.value, project, pane);
    if (!agent || done) return;
    done = true;
    untracked(() => here() === from && swap({ name: 'agent', machine, agent }));
    queueMicrotask(() => stop?.());
  });
  if (done) stop();
}

/** Pick the agent (20.4): New team in a project, or Change a team (`weave`). */
export function NewTeamScreen({ machine, project, weave, wide }: { machine: Machine; project: string; weave?: string; wide: boolean }) {
  const starts = m.harnesses.value.filter((s) => s.project === project);
  // A change starts with the agent app its lead runs, when the project has it.
  const view = weave ? viewOf(project, weave) : undefined;
  const lead = (view?.agents ?? []).find((a: Record<string, any>) => a.role === 'lead') ?? view?.agents?.[0];
  const [pick, setPick] = useState(Math.max(0, starts.findIndex((s) => s.harness === lead?.execution?.harness)));
  const title = weave ? fill('team.change_in', { team: titleOf(weave) }) : fill('team.new_in', { project });
  const start = async () => {
    const s = starts[pick];
    if (!s || working.value) return;
    const answer = await during({ words: fill('wait.starting', { harness: s.harness }), about: project }, () => m.request({ type: 'weave', project, verb: makeVerb(s.harness, weave) }));
    const pane = (answer?.answer as Record<string, unknown> | undefined)?.pane;
    if (answer?.type !== 'ok' || typeof pane !== 'number') return;
    made.value = [...made.value.filter((x) => !(x.project === project && x.pane === pane)), { project, pane, kind: weave ? 'change' : 'new', name: weave ?? null }];
    openWhenListed(machine.id, project, pane);
  };
  const said = failed.value;
  const acts = (
    <>
      <button class="tree-act" type="button" onClick={back}>{w('act.cancel')}</button>
      <button class="tree-act tree-act--go" type="button" onClick={() => void start()}>{w('act.start')}</button>
    </>
  );
  const body = (
    <div class={wide ? 'start start--wide start--team' : 'start start--team'}>
      <p class="start-lede">{w(weave ? 'team.pick_agent_change' : 'team.pick_agent')}</p>
      {starts.length === 0 ? (
        <p class="start-said" role="status">{fill('web.start.none', { machine: machine.name })}</p>
      ) : (
        <>
          {!wide && <div class="fab7-group settings-group start-pick">{w('web.start.pick_one')}</div>}
          <div class="start-list" role="radiogroup" aria-label={title}>
            {starts.map((s, i) => (
              <button key={s.harness} type="button" role="radio" aria-checked={i === pick} class="start-option" onClick={() => setPick(i)}>
                <span class="start-radio" aria-hidden="true" />
                {s.harness}
              </button>
            ))}
          </div>
        </>
      )}
      {said && <p class="start-said ask-hint" role="alert">{said}</p>}
    </div>
  );
  if (wide) {
    return (
      <>
        <h2 class="start-head">{title}</h2>
        {body}
        <div class="start-bar">{acts}</div>
      </>
    );
  }
  return (
    <div class="app">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${project}`}</button>
        <h1>{title}</h1>
      </div>
      {body}
      <div class="tree-bar">
        <div class="tree-acts">{acts}</div>
      </div>
    </div>
  );
}

/** The panel of an agent's pane, when that pane makes or changes a team. */
export function makingOfAgent(agent: string): { project: string; making: Making } | null {
  const a = m.agents.value.find((x) => x.agent === agent);
  const pane = paneOfAgent(agent);
  if (!a || pane === null) return null;
  const making = makingOf(m.weaves.value[a.project] ?? [], made.value, a.project, pane);
  return making && { project: a.project, making };
}

/** Test (one round of the team) and Save (a new team or a draft starts, a change goes into the team): both off until the team reads. */
function MakingActs({ machine, project, making, phone = false }: { machine: string; project: string; making: Making; phone?: boolean }) {
  const [busy, setBusy] = useState<'test' | 'apply' | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const name = making.name;
  const run = async (verb: 'test' | 'apply') => {
    setBusy(verb);
    setSaid(null);
    const r = await m.weaveVerb(project, verb === 'test' ? { verb, name } : { verb, making: making.pane });
    setBusy(null);
    if ('why' in r) return setSaid(r.why);
    const done = verb === 'test' ? r.answer.test : r.answer.applied;
    if (done !== true) return setSaid(String(r.answer.why ?? r.answer.refused ?? ''));
    if (verb === 'test') return;
    // Saved: the making ends, the pane stays the person's.
    made.value = made.value.filter((x) => !(x.project === project && x.pane === making.pane));
    if (name) swap({ name: 'team', machine, project, weave: name });
  };
  const btn = (go: boolean) => `team-btn${go ? ' team-btn--go' : ''}${phone ? ' team-btn--foot' : ''}`;
  // Drawn off until the team reads, and Test while its round is at work, as the cards draw them; a press then does nothing.
  const canTest = making.ready && !making.testing && name !== null;
  return (
    <>
      {said && <p class="team-said" role="alert">{said}</p>}
      <div class={phone ? 'team-foot making-foot' : 'making-acts'}>
        <button type="button" class={`${btn(false)}${canTest ? '' : ' team-btn--off'}`} aria-busy={busy === 'test' || undefined} onClick={() => canTest && void run('test')}>{w(making.testing ? 'team.testing_button' : 'team.test')}</button>
        <button type="button" class={`${btn(true)}${making.ready ? '' : ' team-btn--off'}`} aria-busy={busy === 'apply' || undefined} onClick={() => making.ready && void run('apply')}>{w('team.save')}</button>
      </div>
    </>
  );
}

/** TEAM, its rows as its folder now reads, and FILES, what the pane changed. A row with a pane opens it. */
function MakingTeam({ machine, project, making, wide }: { machine: string; project: string; making: Making; wide: boolean }) {
  const team = making.view ? teamOf(making.view, itemTitle(project), Date.now()) : null;
  return (
    <>
      <div class="team-sec">{w(team?.trial ? 'team.test_round_label' : 'team.team_label')}</div>
      {/* A new team, until a test round runs it, is drawn as a sketch: its lines dashed. */}
      {team && <TeamRows team={team} layout={wide ? 'panel' : 'phone'} opener={openerOf(machine, project, wide)} sketch={making.kind === 'new' && !making.testing} />}
      <div class="team-sec making-files-label">{w('team.files_label')}</div>
      {making.files.length > 0 && (
        <div class="making-files">
          {making.files.map((f) => (
            <div key={f.file} class="making-file">
              <span>{f.file}</span>
              <span class={`making-file-said ${toneClass(f.tone)}`}>{f.word}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** Beside the pane, on a desktop (20.5, 20.6, 20.9). */
export function MakingSide({ machine, project, making }: { machine: string; project: string; making: Making }) {
  return (
    <aside class="making-side team-page--wide" aria-label={w('team.team_label')}>
      <MakingTeam machine={machine} project={project} making={making} wide />
      <MakingActs machine={machine} project={project} making={making} />
    </aside>
  );
}

/** Under the pane, on a phone (20.5, 20.6, 20.9): the team in one line, or its test round, opened by a tap; then Test and Save. */
export function MakingUnder({ machine, project, making }: { machine: string; project: string; making: Making }) {
  const [open, setOpen] = useState(false);
  const team = making.view ? teamOf(making.view, itemTitle(project), Date.now()) : null;
  const summary = team ? summaryOf(team, making.kind) : { line: '', changed: false };
  const round = team?.trial ? roundOf(team) : null;
  return (
    <>
      <button type="button" class={summary.changed && !round ? 'making-row making-row--changed' : 'making-row'} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="making-row-label">{w(round ? 'team.test_short' : 'team.team_label')}</span>
        {round?.working && <span class="team-dot good" aria-hidden="true">●</span>}
        <span class="making-row-line">{round ? round.line : summary.line}</span>
        <span class="making-row-more" aria-hidden="true">{open ? '⌄' : '›'}</span>
      </button>
      {open && (
        <div class="making-sheet">
          <MakingTeam machine={machine} project={project} making={making} wide={false} />
        </div>
      )}
      <MakingActs machine={machine} project={project} making={making} phone />
    </>
  );
}
