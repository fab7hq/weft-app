// New team and Change of a draft: pick the agent that makes the team, or
// changes it, with the person; it opens in its own pane with the weave skill,
// as Start an agent opens one. Beside that pane (a desktop) or under it (a
// phone): the team's rows as its folder now reads, or its test round live,
// its files and what the pane did to each, each opened in the viewer, and
// Test and Save once the team reads.
import { effect, signal, untracked } from '@preact/signals';
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { go, still, swap } from '../nav';
import { refused, saidHere } from '../refused';
import { type Made, type Making, agentOfPane, makeVerb, makingOf, paneOfAgent, roundOf, summaryOf, teamOf, titleOf } from '../weave';
import { fill, w } from '../words';
import { during, isWorking } from '../waits';
import { useBusy } from './Busy';
import { PickApp, StartFrame, usePick } from './Start';
import { TeamRows, openFile, openerOf, toneClass, viewOf } from './Weave';

/** The panes this device made to make or change a team: each shows its panel before a view names it. */
export const made = signal<Made[]>([]);

/** Once the machine lists the new pane's agent, open it as Start an agent does, in place of the view shown or over
 * it (`over`); not when the person went elsewhere. */
function openWhenListed(machine: string, project: string, pane: number, over: boolean, here: () => boolean): void {
  let stop: (() => void) | null = null;
  let done = false;
  stop = effect(() => {
    const agent = agentOfPane(m.agents.value, project, pane);
    if (!agent || done) return;
    done = true;
    untracked(() => here() && (over ? go : swap)({ name: 'agent', machine, agent }));
    queueMicrotask(() => stop?.());
  });
  if (done) stop();
}

/** Why an answer that is `ok` did not do it, short: its `refused` code, or its `why`; null when it says neither. */
const refusedIn = (a: Record<string, any>) => (a.why ?? a.refused ? refused({ code: a.refused, message: a.why }) : null);

/** Start the agent that makes a new team, or changes `weave` (a draft goes on in the session that made it, where the
 * machine can), then open its pane: in place of the view shown, or over it (`over`). */
export async function startMaking(machine: string, project: string, harness: string, weave?: string, over = false): Promise<string | null> {
  const of = `make ${project} ${harness} ${weave ?? ''}`;
  if (isWorking(of)) return null;
  const here = still();
  const answer = await during({ of, words: fill('wait.starting', { harness }), about: project }, () => m.request({ type: 'weave', project, verb: makeVerb(harness, weave) }));
  const said = m.answered(answer ?? null);
  if ('why' in said) return refused(answer);
  const pane = said.answer.pane;
  if (typeof pane !== 'number') return refusedIn(said.answer);
  made.value = [...made.value.filter((x) => !(x.project === project && x.pane === pane)), { project, pane, kind: weave ? 'change' : 'new', name: weave ?? null }];
  openWhenListed(machine, project, pane, over, here);
  return null;
}

/** Pick the agent: New team in a project, or Change a team (`weave`). */
export function NewTeamScreen({ machine, project, weave, wide }: { machine: Machine; project: string; weave?: string; wide: boolean }) {
  // A change starts with the agent app its lead runs, when the project has it.
  const view = weave ? viewOf(project, weave) : undefined;
  const lead = (view?.agents ?? []).find((a) => a.role === 'lead') ?? view?.agents?.[0];
  const of = usePick(project, lead?.execution?.harness ?? undefined);
  const title = weave ? fill('team.change_in', { team: titleOf(weave) }) : fill('team.new_in', { project });
  const start = () => of.pick && void startMaking(machine.id, project, of.pick.harness, weave);
  return (
    <StartFrame title={title} from={project} phone={!wide} can={!!of.pick} start={start}>
      <p class="start-lede">{w(weave ? 'team.pick_agent_change' : 'team.pick_agent')}</p>
      <PickApp machine={machine} phone={!wide} label={title} of={of} />
    </StartFrame>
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
  const [said, setSaid] = useState<string | null>(null);
  // Test and Save wait for Weft's answer; Save says why it failed beside it.
  const b = useBusy(`making ${project} ${making.pane}`);
  const name = making.name;
  const ask = async (verb: 'test' | 'apply'): Promise<string | null> => {
    const here = still();
    const r = await m.weaveVerb(project, verb === 'test' ? { verb, name } : { verb, making: making.pane });
    if ('why' in r) return r.why;
    const done = verb === 'test' ? r.answer.test : r.answer.applied;
    if (done !== true) return refusedIn(r.answer);
    if (verb === 'test') return null;
    // Saved: the making ends, the pane stays the person's.
    made.value = made.value.filter((x) => !(x.project === project && x.pane === making.pane));
    if (name && here()) swap({ name: 'team', machine, project, weave: name });
    return null;
  };
  const test = async () => {
    setSaid(null);
    const why = await b.press('test', () => ask('test'));
    if (why) setSaid(saidHere(why));
  };
  const btn = (go: boolean) => `team-btn${go ? ' team-btn--go' : ''}${phone ? ' team-btn--foot' : ''}`;
  // Drawn off until the team reads, and Test while its round is at work, as the cards draw them; a press then does nothing.
  const canTest = making.ready && !making.testing && name !== null;
  return (
    <>
      {said && <p class="team-said" role="alert">{said}</p>}
      <div class={phone ? 'team-foot making-foot' : 'making-acts'}>
        <button type="button" class={`${btn(false)}${canTest ? '' : ' team-btn--off'}`} aria-busy={b.shows('test') || undefined} onClick={() => canTest && void test()}>{w(making.testing ? 'team.testing_button' : 'team.test')}</button>
        <button type="button" {...b.on('apply', `${btn(true)}${making.ready ? '' : ' team-btn--off'}`)} onClick={() => making.ready && void b.press('apply', () => ask('apply'))}>{w('team.save')}</button>
        {b.why('apply')}
      </div>
    </>
  );
}

/** TEAM, its rows as its folder now reads, and FILES, each file of it with what the pane did to it. A row with a pane
 * opens it; a file opens in the viewer, as a file the pane's agent named. */
function MakingTeam({ machine, project, making, wide }: { machine: string; project: string; making: Making; wide: boolean }) {
  const team = making.view ? teamOf(making.view, () => null, Date.now()) : null;
  const agent = agentOfPane(m.agents.value, project, making.pane);
  return (
    <>
      <div class="team-sec">{w(team?.trial ? 'team.test_round_label' : 'team.team_label')}</div>
      {/* A new team, until a test round runs it, is drawn as a sketch: its lines dashed. */}
      {team && <TeamRows team={team} layout={wide ? 'panel' : 'phone'} opener={openerOf(machine, project, wide)} sketch={making.kind === 'new' && !making.testing} />}
      <div class="team-sec making-files-label">{w('team.files_label')}</div>
      {making.files.length > 0 && (
        <div class="making-files">
          {making.files.map((f) => {
            const said = <span class={`making-file-said ${toneClass(f.tone)}`}>{f.word}</span>;
            const path = f.path;
            if (!path) return <div key={f.file} class="making-file"><span>{f.file}</span>{said}</div>;
            return (
              <button key={f.file} type="button" class="making-file" onClick={() => openFile(machine, agent ? { agent } : { project }, path)}>
                <span>{f.file}</span>
                {said}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Beside the pane, on a desktop. */
export function MakingSide({ machine, project, making }: { machine: string; project: string; making: Making }) {
  return (
    <aside class="making-side team-page--wide" aria-label={w('team.team_label')}>
      <MakingTeam machine={machine} project={project} making={making} wide />
      <MakingActs machine={machine} project={project} making={making} />
    </aside>
  );
}

/** Under the pane, on a phone: the team in one line, or its test round, opened by a tap; then Test and Save. */
export function MakingUnder({ machine, project, making }: { machine: string; project: string; making: Making }) {
  const [open, setOpen] = useState(false);
  const team = making.view ? teamOf(making.view, () => null, Date.now()) : null;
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
