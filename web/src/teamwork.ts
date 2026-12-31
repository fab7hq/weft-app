// One run of a team, its work: the stage it is at, whom it was given to with
// their tries, and how its result was read and decided on.
import { shortTime } from './bar';
import { type Tone, firstLine, list, num, s } from './teamread';
import type { Given as GivenTo, Item, Next, Sent } from './teamview';
import { fill, w } from './words';

/** A part of a work's stage line, in its tone. */
export interface Seg {
  text: string;
  tone: Tone;
}

/** What a work row says of a run. */
export interface Work {
  item: string;
  title: string;
  /** Its state, with its mark: `● working`, `● 4 at work`, `◆ pending · 15:00`, `✓ done`. */
  status: string;
  tone: Tone;
  /** Its steps in the order sent, then what comes next, or why it is not done: groups one after another (`›`), each its steps side by side
   * (`·`). `phone`: the steps done counted in one `✓ n`, once there are two. */
  stage: Seg[][];
  phone: Seg[][];
  /** When it started, as its page says it. */
  when: string;
  /** When the person stopped it, or else when it started, as its row says it. */
  at: string;
  /** A test round of the team, not its own work. */
  test: boolean;
  /** The person stopped it, and may resume it. */
  resumes: boolean;
  /** Its team waits for the person before it goes on with it. */
  held: boolean;
  /** Its team has nothing more to do on it. */
  over: boolean;
  /** It is what its team made of it: an Eval can read it. */
  done: boolean;
  /** How many files it changed, as its Eval would read them; null until known. */
  files: number | null;
  given: Given[];
  /** What its team said of it at its end: its result, or why it has none. */
  said: Said | null;
  /** When it said so, in milliseconds. */
  readyAt: number | null;
  /** The Eval of the result it has now, and of each it had before, newest first. */
  now: ItemEval | null;
  before: (ItemEval & { when: string })[];
}

/** What an agent said, and when, as a row says it. */
export interface Said {
  by: string;
  when: string;
  text: string;
}

/** An agent a work was given to, or will be: what it was asked or said, and how that went, its tries in it. */
export interface Given {
  agent: string;
  text: string;
  tone: Tone;
  asides: string[];
  /** Its pane, or the session it had, as `harness/id`. */
  pane: number | null;
  session: string | null;
  done: boolean;
}

/** How a result of a work was read, in the machine's words, and what the person decided on it. */
export interface ItemEval {
  eval: string;
  /** When its Eval was asked for. */
  at: number;
  /** What it found; null while it reads. */
  found: string | null;
  /** It found nothing, and could check everything. */
  clear: boolean;
  /** It ended with nothing read: another may be started. */
  failed?: boolean;
  /** `rejected · broke something`, and the decision alone. */
  seal: string | null;
  decision: string | null;
}

/** The unit an Eval of a work reads. */
export const unitOf = (item: string) => `item:${item}`;

/** `2 of 5 steps done`. */
export const stepsDone = (x: Work) => fill('team.steps_done', { n: String(x.given.filter((g) => g.done).length), of: String(x.given.length) });

/** What a work's row says at its end: what the person decided on its result, what its Eval found, and its time. */
export function endedOf(x: Work): Seg[] {
  const parts: Seg[] = [];
  if (x.now?.decision) parts.push({ text: x.now.decision, tone: 'faint' });
  if (x.now?.found) parts.push({ text: x.now.found, tone: x.now.clear ? 'faint' : 'amber' });
  if (x.at) parts.push({ text: x.at, tone: 'faint' });
  return parts;
}

/** When the oldest step still at work was sent, of these items' steps (of `agent`'s alone, if named). */
export function atWorkSince(items: (Item | null | undefined)[], agent?: string): number | null {
  const sent = items.flatMap((i) => list(i?.steps))
    .filter((st) => (agent === undefined || st.agent === agent) && (st.state === 'sending' || st.state === 'delivered' || st.state === 'unproven'))
    .map((st) => num(st.sent_at)).filter((n): n is number => n !== null);
  return sent.length ? Math.min(...sent) : null;
}

/** One entry of a run's `assigned`, in words; `stopped`: the person stopped the run, at `stoppedAt`. */
export function givenOf(g: GivenTo, stopped: boolean, stoppedAt: unknown, now: number, offset: number): Given {
  const [said, title] = [firstLine(g.said), firstLine(g.title)];
  const at = (v: unknown) => (num(v) === null ? null : shortTime(num(v)!, now, offset));
  const failed = list(g.failed_at).map(at).filter((x): x is string => x !== null);
  const after = list(g.after).map(s);
  const tries = num(g.try) ?? 1;
  const [text, tone, aside] = ((): [string, Tone, string | null] => {
    switch (g.state) {
      case 'working': {
        const sent = at(g.sent_at);
        return [`● ${title ?? w('team.working')}`, 'teal', sent && (tries > 1 ? fill('team.try_since', { n: String(tries), at: sent }) : fill('team.since', { at: sent }))];
      }
      case 'failed': {
        const cause = firstLine(g.cause);
        return [said ?? title ?? w('team.failed'), 'amber', `${(num(g.of) === 1 ? `${w('team.failed')} ${failed.at(-1) ?? ''}` : fill('team.failed_at', { n: String(num(g.failed) ?? 0), at: failed.at(-1) ?? '' })).trimEnd()}${cause ? `, ${cause}` : ''}`];
      }
      case 'done': {
        const done = at(g.reported_at);
        const times = num(g.times) ?? 1;
        return [said ?? title ?? w('team.done'), 'plain', done && (times > 1 ? fill('team.times_done_at', { n: String(times), at: done }) : fill('team.done_at', { at: done }))];
      }
      case 'stopped':
        return [title ?? w('team.stopped'), 'plain', stopped && at(stoppedAt) ? fill('team.stopped_at', { at: at(stoppedAt)! }) : w('team.stopped')];
      case 'queued':
        if (stopped) return [title ?? w('team.queued'), 'plain', w('unit.not_sent')];
        // falls through
      case 'waits':
        return [after.length === 1 ? fill('team.after_agent', { agent: after[0] })
          : after.length > 1 ? fill('team.waits_for_all', { n: String(after.length) })
          : w(g.state === 'queued' ? 'team.queued' : 'team.not_asked'), 'faint', null];
      default:
        return [w('session.unknown'), 'faint', null];
    }
  })();
  const line = [s(g.app), aside].filter(Boolean).join(' · ');
  const session = s(g.session?.session);
  return {
    agent: s(g.name) || s(g.agent), text, tone,
    // Each try but the last one, which the line over it says.
    asides: [line, ...failed.slice(0, tries - 1).map((x, i) => fill('team.try_failed', { n: String(i + 1), at: x }))].filter(Boolean),
    pane: num(g.pane),
    session: session ? `${s(g.session?.harness)}/${session}` : null,
    done: g.state === 'done',
  };
}

/** A run's stage line, and a phone's, from the machine's groups: each step with its mark and its copies, then what
 * comes next, what it waits on its own for, or, not done, what was last said of it. */
export function stageOf(groups: readonly Sent[][], next: Next | null, wake: string, last: string, held = false): [Seg[][], Seg[][]] {
  const entry = (e: Sent): Seg & { done: number } => {
    const copies = num(e.copies) ?? 1;
    const [mark, tone]: [string, Tone] = e.mark === 'working' ? ['●', 'teal'] : e.mark === 'failed' ? ['■', 'amber'] : e.mark === 'done' ? ['✓', 'muted'] : e.mark === 'stopped' ? [`□ ${w('team.stopped')}`, 'muted'] : ['?', 'muted'];
    const tries = num(e.try) ?? 1;
    return { text: `${s(e.agent)} ${mark}${tries > 1 ? ` ${fill('team.try_n', { n: String(tries) })}` : ''}${copies > 1 ? ` ×${copies}` : ''}`, tone, done: mark === '✓' ? copies : 0 };
  };
  const sent = groups.map((g) => list(g).map(entry));
  const after = next ? list(next.after).map(s) : [];
  const tail = (phone: boolean): Seg[][] =>
    next ? [[{ text: `${s(next.agent)} ◌${held ? ` ${w('team.held')}` : after.length ? (phone ? '' : ` ${fill('team.after_agent', { agent: after.join(', ') })}`) : ` ${w('team.next')}`}`, tone: 'muted' }]]
    : wake || last ? [[{ text: wake || last, tone: 'muted' }]]
    : [];
  const plain = (g: (Seg & { done: number })[]) => g.map(({ text, tone }) => ({ text, tone }));
  const desk = [...sent.map(plain), ...tail(false)];
  // A phone counts the steps done, once there are two, so where it is now always shows.
  const done = sent.flat().reduce((n, e) => n + e.done, 0);
  const left = sent.map((g) => g.filter((e) => e.done === 0)).filter((g) => g.length > 0);
  const phone = done >= 2 ? [[{ text: `✓ ${done}`, tone: 'muted' as Tone }], ...left.map(plain), ...tail(true)] : [...sent.map(plain), ...tail(true)];
  return [desk, phone];
}
