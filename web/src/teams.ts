// What the person does to a team, and to the pane that makes or changes one:
// each act is the machine's, and says why it was not done.
import { effect, signal, untracked } from '@preact/signals';
import { request } from './machine';
import { type Made, type Making, makeVerb, makingOf } from './making';
import { type FileOf, go, here, still, swap } from './nav';
import { show } from './panes';
import { refused } from './refused';
import { agents, sessions, weaves } from './said';
import { agentOfPane, paneOfAgent } from './teampanes';
import type { View } from './teamread';
import type { Ref } from './viewer/kinds';
import { answered, during, isWorking } from './waits';
import { type Team, teamOf } from './weave';
import { fill } from './words';

/** A team's view, as the machine last said it. */
export const viewOf = (project: string, weave: string): View | undefined => weaves.value[project]?.find((x) => x.weave === weave);

/** A team, as its screens show it, now. */
export function teamNow(project: string, weave: string): Team | null {
  const view = viewOf(project, weave);
  const asks = (pane: number) => sessions.value[agentOfPane(agents.value, project, pane) ?? '']?.asks_for ?? null;
  return view ? teamOf(view, () => null, Date.now(), undefined, asks) : null;
}

/** A team, as the table of acts names what its buttons are on. */
export const teamOn = (project: string, weave: string) => `team ${project}/${weave}`;
/** The act that resumes one stopped work: the same on its row and on its page. */
export const resumeOf = (item: string) => `resume ${item}`;

/** A team's verb, as the person's (start, stop, check, test, new, save, fix): the machine's answer, or why not, short. */
export async function weaveVerb(project: string, verb: Record<string, unknown>): Promise<{ answer: Record<string, any> } | { why: string }> {
  const r = await request({ type: 'weave', project, verb });
  return r?.type === 'ok' ? { answer: (r.answer as Record<string, any>) ?? {} } : { why: refused(r) };
}

/** The person's answer to a team's card or staged step: null once taken, else why not, short. */
export async function weaveAct(project: string, act: string, id: string, text?: string): Promise<string | null> {
  const r = await request({ type: 'act', act: `weave.${act}`, project, id, ...(text !== undefined ? { text } : {}) });
  return r?.type === 'ok' ? null : refused(r);
}

/** Open an agent's pane: beside the tree on a desktop, its own page on a phone. */
export function openAgent(machine: string, project: string, pane: number | null, wide: boolean): void {
  const agent = pane === null ? null : agentOfPane(agents.value, project, pane);
  if (!agent) return;
  if (wide && here()?.name === 'agent') show(machine, agent);
  else go({ name: 'agent', machine, agent });
}

/** What opens a team agent's pane, while an agent runs in it; none otherwise. */
export const openerOf = (machine: string, project: string, wide: boolean) => (pane: number) =>
  agentOfPane(agents.value, project, pane) ? () => openAgent(machine, project, pane, wide) : null;

/** Open a file of a team in the viewer, over the view shown: as a file the pane's agent named, or as the project's. */
export function openFile(machine: string, of: FileOf, path: string): void {
  const ref: Ref = { path, kind: path.endsWith('.md') ? 'markdown' : 'other', size: 0, modified: 0 };
  go({ name: 'file', machine, of, ref });
}

/** The panes this device made to make or change a team: each shows its panel before a view names it. */
const made = signal<Made[]>([]);
const without = (project: string, pane: number) => made.value.filter((x) => !(x.project === project && x.pane === pane));

/** Once the machine lists the new pane's agent, open it as Start an agent does, in place of the view shown or over
 * it (`over`); not when the person went elsewhere. */
function openWhenListed(machine: string, project: string, pane: number, over: boolean, here: () => boolean): void {
  let stop: (() => void) | null = null;
  let done = false;
  stop = effect(() => {
    const agent = agentOfPane(agents.value, project, pane);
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
  const answer = await during({ of, words: fill('wait.starting', { harness }), about: project }, () => request({ type: 'weave', project, verb: makeVerb(harness, weave) }));
  const said = answered(answer);
  if ('why' in said) return refused(answer);
  const pane = said.answer.pane;
  if (typeof pane !== 'number') return refusedIn(said.answer);
  made.value = [...without(project, pane), { project, pane, kind: weave ? 'change' : 'new', name: weave ?? null }];
  openWhenListed(machine, project, pane, over, here);
  return null;
}

/** The panel of an agent's pane, when that pane makes or changes a team. */
export function makingOfAgent(agent: string): { project: string; making: Making } | null {
  const a = agents.value.find((x) => x.agent === agent);
  const pane = paneOfAgent(agent);
  if (!a || pane === null) return null;
  const making = makingOf(weaves.value[a.project] ?? [], made.value, a.project, pane);
  return making && { project: a.project, making };
}

/** Test: one round of the team a pane makes. Null once it runs, else why not. */
export async function testMaking(project: string, name: string | null): Promise<string | null> {
  const r = await weaveVerb(project, { verb: 'test', name });
  if ('why' in r) return r.why;
  return r.answer.test === true ? null : refusedIn(r.answer);
}

/** Save: a new team or a draft starts, a change goes into the team. The making ends, the pane stays the person's, and
 * the team's page opens in its place, if they are still there. Null once saved, else why not. */
export async function saveMaking(machine: string, project: string, { pane, name }: Making): Promise<string | null> {
  const here = still();
  const r = await weaveVerb(project, { verb: 'apply', making: pane });
  if ('why' in r) return r.why;
  if (r.answer.applied !== true) return refusedIn(r.answer);
  made.value = without(project, pane);
  if (name && here()) swap({ name: 'team', machine, project, weave: name });
  return null;
}
