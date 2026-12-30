// Where the person is. One address, `/`, always: the views
// are the app's own state, and the back gesture moves through them.
import { signal } from '@preact/signals';
import type { Ref } from './viewer/kinds';

export type View =
  | { name: 'signin' }
  | { name: 'add' }
  | { name: 'machines' }
  | { name: 'tree'; machine: string }
  | { name: 'agent'; machine: string; agent: string }
  /** A phone's inbox of an agent's session. */
  | { name: 'inbox'; machine: string; agent: string }
  /** A project's ended sessions, and its Evals with how each came out. */
  | { name: 'history'; machine: string; project: string }
  /** An ended session, as `harness/id`: its conversation, and Resume. */
  | { name: 'past_session'; machine: string; project: string; session: string }
  /** Work an earlier Weft had read: its workflow, one of its Asks, one of its Seals. */
  | { name: 'work'; machine: string; project: string; unit: string }
  | { name: 'detail'; machine: string; project: string; unit: string }
  | { name: 'seal'; machine: string; project: string; seal: string }
  /** An Eval's page, at one of its items. */
  | { name: 'eval'; machine: string; project: string; eval: string; at?: string }
  /** An Eval of `unit` opening: its page until it has an id. */
  | { name: 'eval_opening'; machine: string; project: string; unit: string; from: string }
  | { name: 'start'; machine: string; from: string; harness?: string; project: string }
  /** Settings: the open machine's sections and this device's; a phone's list when no section is named. */
  | { name: 'settings'; machine?: string; section?: Section }
  /** A team: what it asks of you, its rows, its work; `at`, a notice to scroll to. */
  | { name: 'team'; machine: string; project: string; weave: string; at?: string }
  /** One piece of a team's work. */
  | { name: 'team_work'; machine: string; project: string; weave: string; item: string }
  /** A phone's Notifications, the bell's list. */
  | { name: 'notices'; machine: string }
  /** A team's Settings: its Eval on its own, and its coach on its own. */
  | { name: 'team_settings'; machine: string; project: string; weave: string }
  /** A team's coach: its pane, what went wrong, its proposed change, every change. */
  | { name: 'coach'; machine: string; project: string; weave: string }
  /** Each time one kind of thing went wrong for a team, from its coach's page. */
  | { name: 'coach_wrong'; machine: string; project: string; weave: string; kind: string }
  /** One of the coach's changes, by its card or its commit. */
  | { name: 'coach_change'; machine: string; project: string; weave: string; id: string }
  /** One of a team's agents: its file. */
  | { name: 'team_agent'; machine: string; project: string; weave: string; agent: string }
  /** New team in a project, or Change a draft: the agent that makes it with the person. */
  | { name: 'new_team'; machine: string; project: string; weave?: string }
  /** A file over the view it was opened from. */
  | { name: 'file'; machine: string; of: FileOf; ref: Ref };

/** Whose file it is: one an agent pointed at, or an ended session of a project (`harness/id`), or one of a project's teams. */
export type FileOf = { agent: string } | { project: string; session?: string };

/** Settings' sections, by what the person wants to do. */
export type Section = 'general' | 'steps' | 'eval' | 'apps' | 'you' | 'detail';

export const stack = signal<View[]>([]);

export const here = () => stack.value[stack.value.length - 1];

/** The view shown under the sheets on top: a file is opened over the view it came from. */
export function under(): View | undefined {
  for (let i = stack.value.length - 1; i >= 0; i--) if (stack.value[i].name !== 'file') return stack.value[i];
  return undefined;
}

/** What History opens, beside its list or over it. */
const OF_HISTORY: View['name'][] = ['past_session', 'work', 'detail', 'seal', 'eval'];

/** A team's page, and what opens from it. */
const OF_TEAM: View['name'][] = ['team', 'team_work', 'team_settings', 'team_agent', 'coach', 'coach_wrong', 'coach_change', 'new_team'];

/** The team whose page, or one opened from it, `v` is. */
export const teamShown = (v: View | undefined) => (v && OF_TEAM.includes(v.name) && 'weave' in v && v.weave ? { project: v.project, weave: v.weave } : null);

/** The project whose History stands in the list's place: the view is History, or one opened from it. */
export function historyOf(): string | null {
  for (let i = stack.value.length - 1; i >= 0; i--) {
    const v = stack.value[i];
    if (v.name === 'history') return v.project;
    if (v.name !== 'file' && !OF_HISTORY.includes(v.name)) return null;
  }
  return null;
}

/** Out of History, back to where it was opened. */
export const leaveHistory = () => leave(['history', ...OF_HISTORY]);

/** Start over at this view, with nothing to go back to. */
export function reset(view: View): void {
  stack.value = [view];
  history.replaceState({ depth: 0 }, '', '/');
}

export function go(view: View): void {
  stack.value = [...stack.value, view];
  history.pushState({ depth: stack.value.length - 1 }, '', '/');
}

/** Put this view in place of the one shown: no new step for the back gesture. */
export function swap(view: View): void {
  stack.value = [...stack.value.slice(0, -1), view];
}

export function back(): void {
  history.back();
}

/** Go back past every view on top named here. */
export function leave(names: View['name'][]): void {
  let n = 0;
  for (let i = stack.value.length - 1; i > 0 && names.includes(stack.value[i].name); i--) n++;
  if (n) history.go(-n);
}

/** A view as a place: the item picked in it is no other place. */
const placeOf = (v: View | undefined) => JSON.stringify(v && { ...v, at: undefined });

/** Whether the person is still where they are now: asked before a request, so that what its answer opens is opened only
 * there. One who went elsewhere stays there. */
export function still(): () => boolean {
  const place = placeOf(here());
  return () => placeOf(here()) === place;
}

/** Take the places that are gone off the stack, so that Back never leads to one. The first place stays. */
export function forget(gone: (v: View) => boolean): void {
  const kept = stack.value.filter((v, i) => i === 0 || !gone(v));
  const n = stack.value.length - kept.length;
  if (!n) return;
  stack.value = kept;
  history.go(-n);
}

/** `next` in the place of `view`, wherever that stands. */
export const put = (view: View, next: View) => void (stack.value = stack.value.map((v) => (v === view ? next : v)));

/** The places of one team. */
export const ofTeam = (project: string, weave: string) => (v: View) => {
  const t = teamShown(v);
  return t?.project === project && t.weave === weave;
};

addEventListener('popstate', (e) => {
  const depth = (e.state as { depth?: number } | null)?.depth ?? 0;
  stack.value = stack.value.slice(0, depth + 1);
});
