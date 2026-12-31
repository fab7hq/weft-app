// How a team stands: at its row in the tree, in its page's head, and for each
// of its agents.
import { clock, nextDayTime } from './bar';
import { type Tone, type View, list } from './teamread';
import { type Team, teamOf, type TeamRow } from './weave';
import { fill, w } from './words';

/** The tree's row of a team: its shape, and what it says at its end. A draft says so, and a test round; a team ready
 * with a schedule, its next run's time, and one with none nothing. */
export function teamRow(view: View, lost = false, now: number = Date.now(), offset: number = -new Date(now).getTimezoneOffset() * 60_000): { shape: string; tone: Tone; said: string; saidTone: Tone } {
  // Not on yet, its test round running.
  if (view.test && view.running !== true) return { shape: '●', tone: 'teal', said: w('team.testing'), saidTone: 'muted' };
  if (view.draft === true) return { shape: '○', tone: 'muted', said: w('team.draft'), saidTone: 'muted' };
  const t = teamOf(view, () => null, now, offset);
  // Nothing is known of a running team while its machine is away.
  if (lost && t.standing !== 'stopped') return { shape: '?', tone: 'muted', said: w('session.unknown'), saidTone: 'muted' };
  const [shape, tone]: [string, Tone] = t.standing === 'working' ? ['●', 'teal'] : t.standing === 'ready' ? ['○', 'teal'] : t.standing === 'waits' || t.standing === 'held' ? ['■', 'amber'] : t.standing === 'stopping' ? ['◌', 'muted'] : ['□', 'muted'];
  // What it asks of the person, and each agent of its that asks.
  const waits = t.needs + list(view.cards).filter((c) => c?.kind === 'asks_you' && c.read !== true).length;
  if (waits > 0) return { shape, tone, said: `■ ${waits}`, saidTone: 'amber' };
  if (t.standing === 'stopping') return { shape, tone, said: w('team.stopping'), saidTone: 'muted' };
  if (view.coach?.round === true) return { shape, tone, said: w('team.coaching'), saidTone: 'muted' };
  if (view.making?.kind === 'change') return { shape, tone, said: w('team.changing'), saidTone: 'muted' };
  if (t.standing === 'ready') return { shape, tone, said: t.next === null ? '' : clock(t.next + offset), saidTone: 'muted' };
  return { shape, tone, said: w(t.running ? 'team.working' : 'team.stopped'), saidTone: 'muted' };
}

/** Whether a team is on: at work, testing, ready or asking; not a draft, nor one that stopped. */
export function isOn(view: View): boolean {
  if (view.test) return true;
  return view.draft !== true && teamOf(view, () => null, Date.now()).standing !== 'stopped';
}

/** A team's head: how it stands, and its one act on its runs. Stop while a run of it is at work, or stopping; Start
 * while nothing is, on or off; neither for a draft, nor while what holds it waits. Ready, it says when it runs next on
 * its own. */
export function headOf(t: Team, now: number, offset: number = -new Date(now).getTimezoneOffset() * 60_000): { said: string; tone: Tone; act: 'run' | 'stop' | null } {
  if (t.draft) return { said: `○ ${w('team.draft')}`, tone: 'muted', act: null };
  const act = t.busy ? 'stop' : t.standing === 'ready' || t.standing === 'stopped' ? 'run' : null;
  switch (t.standing) {
    case 'working':
      return { said: `● ${w('team.working')}`, tone: 'teal', act };
    case 'ready':
      return { said: `○ ${t.next === null ? w('team.ready') : fill('team.ready_next', { when: nextDayTime(t.next, now, offset) })}`, tone: 'teal', act };
    case 'held':
      return { said: `■ ${w('team.held')}`, tone: 'amber', act };
    case 'stopping':
      return { said: `◌ ${w('team.stopping')}`, tone: 'muted', act };
    case 'waits':
      return { said: '', tone: 'plain', act };
    default:
      return { said: `○ ${w('team.stopped')}`, tone: 'muted', act };
  }
}

/** How a team's agent stands: its row's word, and for one the team runs for each of many, one that needs the person
 * before how many are at work. */
export function stateOfAgent(t: Team, agent: string): TeamRow['state'] {
  const mine = t.rows.filter((r) => r.agent === agent);
  const of = (tone: Tone) => mine.find((r) => r.state?.tone === tone);
  const working = mine.filter((r) => r.dot === 'working').length;
  if (!of('amber') && working > 1) return { said: `● ${fill('team.n_working', { n: String(working) })}`, tone: 'teal' };
  return (of('amber') ?? of('teal') ?? mine.at(-1))?.state ?? null;
}
