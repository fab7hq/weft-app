// The agents in panes, and the teams they are of.
import { type View, inOrder, list, num, s, titleOf } from './teamread';
import type { Given } from './teamview';

/** The agent a pane of a project is: its id is the project's key and the pane. */
export function agentOfPane(agents: { agent: string; project: string }[], project: string, pane: number): string | null {
  return agents.find((a) => a.project === project && a.agent.endsWith(`-${pane}`))?.agent ?? null;
}

/** The pane an agent is in, from its id. */
export function paneOfAgent(agent: string): number | null {
  const m = /-(\d+)$/.exec(agent);
  return m ? Number(m[1]) : null;
}

/** A team's agent in a pane: the team, the agent, and its place in the team, the lead first. */
export interface TeamPane {
  weave: string;
  /** One of many by its own name: `analyst.2`. */
  agent: string;
  rank: number;
}

/** The team agent a project's pane is, by any of its agents' panes. */
export function teamOfPane(views: View[], pane: number): TeamPane | null {
  for (const v of views) {
    const at = inOrder(v).findIndex((a) => list(a.panes).includes(pane));
    const named = list(v.rows?.panes).find((p) => num(p.pane) === pane)?.name;
    if (at >= 0) return { weave: s(v.weave), agent: s(named) || s(inOrder(v)[at].name), rank: at };
  }
  return null;
}

/** The team agent an agent of a project is, from its pane; none for a person's own agent. */
export function teamOfAgent(all: Record<string, View[]>, project: string, agent: string | null): TeamPane | null {
  const pane = agent === null ? null : paneOfAgent(agent);
  return pane === null ? null : teamOfPane(all[project] ?? [], pane);
}

/** A team agent's pane as its title names it: `game ideas · scout`. */
export const teamPaneName = (t: TeamPane) => `${titleOf(t.weave)} · ${t.agent}`;

/** The team one of whose steps had this session. */
export function teamOfSession(views: View[], harness: string, session: string): string | null {
  const had = (g: Given) => g.session?.harness === harness && g.session.session === session;
  const v = views.find((v) => list(v.work).some((x) => list(x.assigned).some(had)));
  return v ? s(v.weave) : null;
}

/** Agents in order, with each team's panes moved together where its first one is, the lead first. */
export function byTeam<T extends { agent: string; project: string }>(agents: T[], all: Record<string, View[]>): T[] {
  const of = new Map(agents.map((a) => [a, teamOfAgent(all, a.project, a.agent)]));
  const key = (a: T) => {
    const t = of.get(a);
    return t ? `${a.project}\n${t.weave}` : null;
  };
  const out: T[] = [];
  const done = new Set<string>();
  for (const a of agents) {
    const k = key(a);
    if (k === null) out.push(a);
    else if (!done.has(k)) {
      done.add(k);
      out.push(...agents.filter((b) => key(b) === k).sort((x, y) => of.get(x)!.rank - of.get(y)!.rank));
    }
  }
  return out;
}
