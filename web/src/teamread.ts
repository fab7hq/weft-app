// Reading a team's view as the machine says it: any part of it may be
// missing. What every part of a team's screens reads of it is here.
import type { Agent, TeamView } from './teamview';
import type { ItemEval } from './teamwork';
import { fill } from './words';

/** A team's view as the machine says it, with how each of its results was read, where the machine tells it. */
export interface View extends TeamView {
  evals?: Record<string, { now?: ItemEval | null; before?: ItemEval[] | null }> | null;
}

export type Tone = 'plain' | 'muted' | 'faint' | 'teal' | 'amber' | 'accent' | 'orange' | 'red';

export const s = (v: unknown) => (typeof v === 'string' ? v : '');
export const list = <T>(v: readonly T[] | null | undefined): readonly T[] => (Array.isArray(v) ? v : []);
export const num = (v: unknown) => (typeof v === 'number' ? v : null);

/** The first line of a text that says something. */
export const firstLine = (v: unknown) => s(v).split('\n').map((l) => l.trim()).find((l) => l !== '');

/** Words that follow a name, as they stand on their own. */
export const capital = (said: string) => said.charAt(0).toUpperCase() + said.slice(1);

/** A team's name as the screens say it: `release-notes` is "release notes". */
export const titleOf = (name: string) => name.replaceAll('-', ' ');

/** A project's teams once the machine said one's view: put in its place, added, or taken out when it is gone. */
export function withWeave(views: View[], view: View): View[] {
  if (view.gone === true) return views.filter((x) => x.weave !== view.weave);
  const at = views.findIndex((x) => x.weave === view.weave);
  return at < 0 ? [...views, view] : views.map((x, i) => (i === at ? view : x));
}

/** The agents of a team in its order: the lead first, then the others as the team lists them. */
export const inOrder = (view: View): Agent[] => {
  const all = list(view.agents);
  return [...all.filter((a) => a.role === 'lead'), ...all.filter((a) => a.role !== 'lead')];
};

/** An agent's app with its effort, when one is set: `Claude Code · effort high`. */
export function withEffort(view: View, name: string, app: string): string {
  const effort = s(list(view.agents).find((a) => a.name === name)?.execution?.effort);
  return effort ? fill('team.effort', { app, effort }) : app;
}

/** What the coach is doing now: proposing while its change waits for Save, coaching while its round runs. */
export function coachState(view: View): 'proposing' | 'coaching' | null {
  if (list(view.cards).some((c) => c?.kind === 'proposal' && c.read !== true)) return 'proposing';
  return view.coach?.round === true ? 'coaching' : null;
}
