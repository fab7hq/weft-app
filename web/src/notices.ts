// What the bell lists: each agent that waits for its person, and each staged
// step and card a team puts in front of them and they have not closed (an
// agent app that asks left out: its agent is listed), newest first. Each
// goes when what it is about is over.
import { shortTime } from './bar';
import { type View, capital, teamOf, teamOfAgent, teamPaneName, titleOf } from './weave';
import { w } from './words';

/** An agent, as the bell needs it. */
export interface Waiting {
  agent: string;
  project: string;
  harness: string;
  turn: string;
  running: boolean;
  since: number;
}

interface Base {
  /** Unique in the list. */
  key: string;
  project: string;
  /** Where it is: `weft · claude · fix login`, `delivery · builder`, `game research · Round · Nov 29`. */
  where: string;
  title: string;
  at: number;
  /** As the list says it: `12:44` today, else `Yesterday 18:02`, `Nov 28 17:40`. */
  when: string;
}

/** An agent's wait, or a team's staged step or card, by its id. */
export type Notice = (Base & { kind: 'agent'; agent: string }) | (Base & { kind: 'team'; weave: string; id: string; coach: boolean });

/** The bell's list. `title` names an agent's session; `asks`, what an agent asks: `asks to run git push`. */
export function noticesOf(
  agents: Waiting[],
  weaves: Record<string, View[]>,
  title: (agent: string) => string | null,
  asks: (agent: string) => string | null,
  now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000,
): Notice[] {
  const when = (at: number) => (at > 0 ? shortTime(at, now, offset) : '');
  const out: Notice[] = [];
  for (const a of agents) {
    if (a.turn !== 'waiting' || !a.running) continue;
    const team = teamOfAgent(weaves, a.project, a.agent);
    const where = team ? teamPaneName(team) : [a.project.split('/').pop(), a.harness, title(a.agent)].filter(Boolean).join(' · ');
    const said = asks(a.agent);
    out.push({ kind: 'agent', key: `agent ${a.agent}`, agent: a.agent, project: a.project, where, title: said ? capital(said) : w('notice.waits'), at: a.since, when: when(a.since) });
  }
  for (const [project, views] of Object.entries(weaves)) {
    for (const view of views) {
      if (view.trial === true) continue;
      const t = teamOf(view, () => null, now, offset);
      for (const n of t.asks) {
        if (n.type === 'asks_you' || n.read) continue;
        out.push({
          kind: 'team', key: `team ${project} ${n.id}`, project, weave: t.name, id: n.id, coach: n.act === 'coach',
          // Its agent's, else its work's.
          where: [titleOf(t.name), n.who ?? (n.under === null ? null : t.work[n.under].title)].filter(Boolean).join(' · '),
          title: n.bell,
          at: n.at, when: when(n.at),
        });
      }
    }
  }
  return out.sort((a, b) => b.at - a.at);
}
