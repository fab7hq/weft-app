// What the bell lists: each agent that waits for its person, and each staged
// step and card a team puts in front of them (a proposal and an agent app
// that asks left out: that app's agent is listed where it waits), the unread
// first, each newest first. Read or not is the machine's word.
import { clock, dayTime } from './bar';
import { type View, teamOf, teamOfAgent, teamPaneName, titleOf } from './weave';
import { fill, w } from './words';

/** An agent, as the bell needs it. */
export interface Waiting {
  agent: string;
  project: string;
  harness: string;
  turn: string;
  running: boolean;
  since: number;
  read?: boolean;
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
  read: boolean;
}

/** An agent's wait, or a team's staged step or card, by its id. */
export type Notice = (Base & { kind: 'agent'; agent: string }) | (Base & { kind: 'team'; weave: string; id: string });

/** A time as the list says it: the time alone today. `offset` is the distance from UTC. */
export function noticeTime(at: number, now: number, offset: number): string {
  if (at <= 0) return '';
  const said = dayTime(at, now, offset);
  const time = clock(at + offset);
  return said === fill('time.today', { time }) ? time : said;
}

/** The bell's list. `title` names an agent's session by its latest Ask; `item` a project's work by its root Ask. */
export function noticesOf(
  agents: Waiting[],
  weaves: Record<string, View[]>,
  title: (agent: string) => string | null,
  item: (project: string) => (item: string) => string | null,
  now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000,
): Notice[] {
  const out: Notice[] = [];
  for (const a of agents) {
    if (a.turn !== 'waiting' || !a.running) continue;
    const team = teamOfAgent(weaves, a.project, a.agent);
    const where = team ? teamPaneName(team) : [a.project.split('/').pop(), a.harness, title(a.agent)].filter(Boolean).join(' · ');
    out.push({ kind: 'agent', key: `agent ${a.agent}`, agent: a.agent, project: a.project, where, title: w('notice.waits'), at: a.since, when: noticeTime(a.since, now, offset), read: a.read === true });
  }
  for (const [project, views] of Object.entries(weaves)) {
    for (const view of views) {
      if (view.trial === true) continue;
      const t = teamOf(view, item(project), now, offset);
      for (const n of t.asks) {
        if (n.type === 'proposal' || n.type === 'asks_you') continue;
        out.push({
          kind: 'team', key: `team ${project} ${n.id}`, project, weave: t.name, id: n.id,
          where: [t.title, n.who].filter(Boolean).join(' · '),
          title: n.kind === 'staged' ? w('team.staged_title_short') : n.title,
          at: n.at, when: noticeTime(n.at, now, offset), read: n.read,
        });
      }
    }
  }
  return out.sort((a, b) => Number(a.read) - Number(b.read) || b.at - a.at);
}
