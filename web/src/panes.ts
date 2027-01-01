// This browser's panes: a tree of
// them, each with its own tab bar, as many as the machine shows a device at
// once, four at most. The open agent is the one the pane you are in shows.
// The layout and the tab order are this browser's, kept in localStorage by
// machine; another device lays out the same agents its own way.
import { batch, computed, effect, signal, untracked } from '@preact/signals';
import * as L from './layout';
import { current, welcomed } from './machine';
import { back, here, ofTeam, stack, swap } from './nav';
import { failed } from './waits';
import * as m from './said';
import { type TeamPane, teamOfAgent } from './teampanes';
import { w } from './words';

const KEPT = 'weft.layout';

function kept(machine: string): L.Layout | null {
  try {
    return L.readLayout(JSON.parse(localStorage.getItem(KEPT) ?? '{}')[machine]) ?? null;
  } catch {
    return null;
  }
}

function keep(machine: string, layout: L.Layout): void {
  try {
    const all = JSON.parse(localStorage.getItem(KEPT) ?? '{}');
    localStorage.setItem(KEPT, JSON.stringify({ ...all, [machine]: layout }));
  } catch {
    // Storage refused: the layout lasts as long as the page.
  }
}

export const layout = signal<L.Layout>(L.fresh());
/** Whether this browser kept the machine's layout from an earlier visit: its tab in front opens again. */
export const keptBefore = signal(false);
/** Where the panes are drawn: what a split must leave room in. */
export const room = signal<L.Room>({ width: 0, height: 0 });
/** The most panes: what the machine shows a device, four at most. */
export const most = computed(() => Math.min(4, m.panes.value));

/** The agents in the tree's order: its projects in turn, each one's in the order the machine lists them. One that ended is among them while the machine has its session. */
const inTree = computed(() => {
  const order = m.tree.value.map((p) => p.project);
  const at = (project: string) => (order.includes(project) ? order.indexOf(project) : order.length);
  return m.agents.value.filter((a) => a.running || a.agent in m.sessions.value).sort((a, b) => at(a.project) - at(b.project));
});

/** The agents in this device's tab order: pane by pane, each pane's tabs in the person's order, then those running in none. */
export const tabbed = computed(() => {
  const order = L.order(layout.value);
  const known = order.flatMap((id) => inTree.value.filter((a) => a.agent === id));
  return [...known, ...inTree.value.filter((a) => a.running && !order.includes(a.agent))];
});

const same = (a: L.Layout, b: L.Layout) => JSON.stringify(a) === JSON.stringify(b);
let of: string | null = null;

// The machine's layout, as this browser kept it.
effect(() => {
  const machine = current.value?.id ?? null;
  if (machine === of) return;
  of = machine;
  const k = machine ? kept(machine) : null;
  batch(() => {
    keptBefore.value = k !== null;
    layout.value = k ?? L.fresh();
  });
});

// Its tabs, the agents the machine has; known only once it has said.
effect(() => {
  const held = inTree.value.map((a) => a.agent);
  const running = inTree.value.filter((a) => a.running).map((a) => a.agent);
  if (!welcomed.value) return;
  const next = L.sync(layout.peek(), running, held);
  if (!same(next, layout.peek())) layout.value = next;
});

// The open agent, shown in the pane that holds it, which gets the keys; one
// whose tab was hidden, or that ended before, gets a tab as it is picked.
effect(() => {
  const v = here();
  const l = layout.value;
  if (v?.name !== 'agent' || L.showing(L.active(l)) === v.agent) return;
  const next = L.show(l, v.agent, inTree.value.some((a) => a.agent === v.agent));
  if (next !== l) layout.value = next;
});

effect(() => {
  const l = layout.value;
  if (of) keep(of, l);
});

/** A change to the layout; one refused says why above the bar, and nothing moves. */
function change(machine: string, how: (l: L.Layout) => L.Layout | L.Refusal): void {
  const next = how(layout.peek());
  if (typeof next === 'string') {
    failed.value = w(next);
    return;
  }
  const agent = L.showing(L.active(next));
  batch(() => {
    layout.value = next;
    if (agent) swap({ name: 'agent', machine, agent });
  });
}

export const splitPane = (machine: string, pane: number, axis: L.Axis) =>
  change(machine, (l) => L.split(L.focus(l, pane), axis, room.value, most.value));
export const nextPane = (machine: string, pane: number) => change(machine, (l) => L.moveNext(L.focus(l, pane)));
export const joinAll = (machine: string) => change(machine, L.join);
export const focusPane = (machine: string, pane: number) => change(machine, (l) => L.focus(l, pane));
export const dropTab = (machine: string, agent: string, to: L.Drop) =>
  change(machine, (l) => L.drop(l, agent, to, room.value, most.value));

type OfTeam = TeamPane & { project: string };

/** The team an agent is of. */
function teamOf(agent: string): OfTeam | null {
  const project = m.agents.value.find((a) => a.agent === agent)?.project;
  const t = project ? teamOfAgent(m.weaves.value, project, agent) : null;
  return t && { ...t, project: project! };
}

/** Off the agent shown: back to its team's page it was opened from, else to its team; an agent of no team, the tree. */
function leaveAgent(machine: string, team: OfTeam | null): void {
  const from = stack.value[stack.value.length - 2];
  if (team && from && ofTeam(team.project, team.weave)(from)) {
    // Gone from view at once: an agent still shown would take its tab back.
    swap(from);
    back();
  } else if (team && m.weaves.value[team.project]?.some((v) => v.weave === team.weave)) swap({ name: 'team', machine, project: team.project, weave: team.weave });
  else swap({ name: 'tree', machine });
}

/** Hide an agent's tab: it runs on, stays in the tree, and picking it there shows it again. A team's gives its place
 * to another of its team, the last one to its team; with no other tab left to show, the tree. */
export function hideTab(machine: string, agent: string): void {
  const v = here();
  const shown = v?.name === 'agent' && v.agent === agent;
  const team = teamOf(agent);
  const mate = (a: string | undefined) => {
    const t = a ? teamOf(a) : null;
    return t !== null && t.project === team?.project && t.weave === team.weave;
  };
  batch(() => {
    change(machine, (l) => L.hide(l, agent));
    if (!shown) return;
    const next = L.showing(L.active(layout.value));
    if (next && (!team || mate(next))) return;
    const other = L.order(layout.value).filter(mate).pop();
    if (other) show(machine, other);
    else leaveAgent(machine, team);
  });
}

/** An agent of a team that is gone from the machine while it is shown leads to its team too. */
let watched: { agent: string; team: OfTeam } | null = null;
effect(() => {
  const v = here();
  const agent = v?.name === 'agent' ? v.agent : null;
  // While the machine is not heard, none of its agents are known to be gone.
  if (!agent || !welcomed.value) return;
  const team = teamOf(agent);
  if (team) watched = { agent, team };
  if (watched?.agent !== agent || inTree.value.some((a) => a.agent === agent)) return;
  const was = watched.team;
  watched = null;
  untracked(() => v?.name === 'agent' && leaveAgent(v.machine, was));
});

/** Hide several tabs at once, as a tab's menu does: each runs on. */
export function hideTabs(machine: string, agents: string[]): void {
  if (agents.length === 0) return;
  change(machine, (l) => agents.reduce(L.hide, l));
  const v = here();
  if (v?.name === 'agent' && agents.includes(v.agent)) swap({ name: 'tree', machine });
}

/** Open an agent, in the pane that holds it. */
export function show(machine: string, agent: string): void {
  const v = here();
  if (v?.name !== 'agent' || v.agent !== agent) swap({ name: 'agent', machine, agent });
}

/** The tab held by the mouse, and where it would land. */
export const held = signal<string | null>(null);
export const over = signal<L.Drop | null>(null);
