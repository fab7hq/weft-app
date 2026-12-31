// What the bell lists, by type: each agent that waits for its person, what a
// team puts in front of them or ended, and each Eval that ended. What asks
// stays until it is answered; the rest goes once it is opened, cleared or no
// longer true. What only the machine's own screen can settle is not here.
import { shortTime } from './bar';
import type { Away, EndedEval } from './said';
import type { Message } from './session';
import { teamOfAgent, teamPaneName } from './teampanes';
import { type View, titleOf } from './teamread';
import type { Work } from './teamwork';
import { teamOf } from './weave';
import { calledOf, w } from './words';

/** An agent, as the bell needs it. */
export interface Waiting {
  agent: string;
  project: string;
  harness: string;
  called?: string;
  turn: string;
  running: boolean;
  since: number;
}

export type Type = 'agent' | 'team' | 'eval';
export type State = 'asks' | 'done' | 'failed';

/** What a notification opens. */
export type About =
  | { is: 'agent'; agent: string }
  | { is: 'team'; project: string; weave: string; id: string; coach: boolean }
  | { is: 'work'; project: string; weave: string; item: string }
  | { is: 'eval'; project: string; eval: string };

export interface Notice {
  /** What it is put away by, the same on every device. */
  id: string;
  type: Type;
  state: State;
  /** Where it is: `weft · claude · fix login`, `delivery · builder`, `game research · Round · Nov 29`. */
  where: string;
  title: string;
  at: number;
  /** As the list says it: `12:44` today, else `Yesterday 18:02`, `Nov 28 17:40`. */
  when: string;
  about: About;
}

/** The order the types are listed in. */
const TYPES: Type[] = ['agent', 'team', 'eval'];

const place = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ');

/** A work that ended by itself with nothing decided on its result. */
const ended = (x: Work) => !x.test && !x.resumes && (x.done || x.over) && x.readyAt !== null && !x.now?.seal;

/** The bell's list. `title` names an agent's session; `asks`, what an agent asks: `Run git push?`; `messages`,
 * those it does not have. */
export function noticesOf(
  agents: Waiting[],
  weaves: Record<string, View[]>,
  evals: Record<string, EndedEval[]>,
  away: Away | null,
  title: (agent: string) => string | null,
  asks: (agent: string) => string | null,
  messages: (agent: string) => Message[],
  now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000,
): Notice[] {
  const out: Omit<Notice, 'when'>[] = [];
  for (const a of agents) {
    const team = teamOfAgent(weaves, a.project, a.agent);
    const where = team ? teamPaneName(team) : place(a.project.split('/').pop(), calledOf(a), title(a.agent));
    const type = team ? 'team' as const : 'agent' as const;
    const about = { is: 'agent' as const, agent: a.agent };
    // One that waits goes by itself, and a team's own is told by the team.
    for (const x of messages(a.agent)) {
      if (x.team || x.state === 'waiting') continue;
      const may = x.state === 'unconfirmed';
      out.push({ id: `message ${x.id}`, type, state: may ? 'asks' : 'failed', where, title: w(may ? 'notice.send_again' : 'notice.not_sent'), at: x.at, about });
    }
    if (a.turn !== 'waiting' || !a.running) continue;
    out.push({ id: `agent ${a.agent}`, type, state: 'asks', where, title: asks(a.agent) ?? w('notice.waits'), at: a.since, about });
  }
  // Each team's work, by its item: whose result an Eval read.
  const works = new Map<string, string>();
  for (const [project, views] of Object.entries(weaves)) {
    for (const view of views) {
      const t = teamOf(view, () => null, now, offset);
      const name = titleOf(t.name);
      for (const n of t.asks) {
        // An agent app that asks is its agent's.
        if (n.type === 'asks_you' || n.read) continue;
        const coach = n.act === 'coach';
        out.push({
          id: `card ${n.id} ${n.at}`, type: 'team', state: n.act && !coach ? 'asks' : 'failed',
          // Its agent's, else its work's.
          where: place(name, n.who ?? (n.under === null ? null : t.work[n.under].title)), title: n.bell, at: n.at,
          about: { is: 'team', project, weave: t.name, id: n.id, coach },
        });
      }
      for (const x of t.work) {
        if (!t.trial) works.set(`${project} ${x.item}`, place(name, x.title));
        if (t.trial || !ended(x)) continue;
        out.push({
          id: `work ${x.item} ${x.readyAt}`, type: 'team', state: x.done ? 'done' : 'failed', where: place(name, x.title),
          title: w(x.done ? 'notice.work_done' : 'notice.work_not_done'), at: x.readyAt!, about: { is: 'work', project, weave: t.name, item: x.item },
        });
      }
    }
  }
  for (const [project, all] of Object.entries(evals)) {
    for (const e of all) {
      const work = e.unit.startsWith('item:') ? works.get(`${project} ${e.unit.slice(5)}`) : null;
      out.push({ id: `eval ${e.eval}`, type: 'eval', state: e.state, where: work ?? place(project.split('/').pop(), e.called ?? e.harness, e.session), title: e.title, at: e.at, about: { is: 'eval', project, eval: e.eval } });
    }
  }
  const gone = (n: { id: string; at: number }) => !away || n.at <= away.before || n.id in away.ids;
  return out
    .filter((n) => n.state === 'asks' || !gone(n))
    .sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || b.at - a.at)
    .map((n) => ({ ...n, when: n.at > 0 ? shortTime(n.at, now, offset) : '' }));
}
