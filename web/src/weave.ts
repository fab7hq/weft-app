// A team, as its screens show it, from the machine's view of it:
// its head, what it asks of the person, its
// rows (the lead, each step, its coach, and the lines between them, as the
// machine lays them out), what starts it, and its work (WORK).
// Nothing is decided again here: the states and the rows are the machine's.
// And the side panel of the pane that makes or changes a team. As Weft's
// desktop app.
import { clock, dayOf, dayTime, shortTime } from './bar';
import type { Agent, Card, Edit, Given as GivenTo, Item, Mark, Next, Run, Sent, TeamView, Trigger } from './teamview';
import { fill, w } from './words';

/** A team's view as the machine says it, with how each of its results was read, where the machine tells it. */
export interface View extends TeamView {
  evals?: Record<string, { now?: ItemEval | null; before?: ItemEval[] | null }> | null;
}

/** How a team stands: `held` once a step failed, until Resume; `stopping` once Stop was pressed, until its last turns end. */
export type Standing = 'working' | 'ready' | 'waits' | 'held' | 'stopping' | 'stopped';
export type Tone = 'plain' | 'muted' | 'faint' | 'teal' | 'amber' | 'accent' | 'orange' | 'red';

/** The one button of a row that asks the person. */
export type NeedAct = 'send' | 'restart' | 'open' | 'resume' | 'coach';

/** A row that asks the person: a staged step, or a card. */
export interface Need {
  /** The staged step's or the card's id: what an act names. */
  id: string;
  kind: 'staged' | 'card';
  title: string;
  about: string;
  /** A staged step whose earlier step gave no report: `about` names it, on a phone too. */
  lost?: boolean;
  /** A staged step's first line: a phone names it under a shorter title. */
  step: string;
  /** When it was issued, as the screens say it; empty when the view has no time. */
  when: string;
  /** The work it is about, by its root Ask. */
  item: string | null;
  /** The agent's pane it is about. */
  pane: number | null;
  /** The staged step's words. */
  text: string;
  act: NeedAct | null;
  /** Close puts it away. */
  dismiss: boolean;
  /** The person closed it: it no longer counts, and keeps its button. */
  read: boolean;
  /** What the machine calls it: `staged`, or the card's kind. */
  type: string;
  /** When it was issued, in milliseconds; 0 when the view has no time. */
  at: number;
  /** Whom it is about, as the bell says it: the agent, or the work's title; null for a trigger. */
  who: string | null;
  /** The agent it is about, whose TEAM line counts it; null when it is about no agent. */
  agent: string | null;
  /** What the bell calls it. */
  bell: string;
  /** The work it is a leaf of in WORK, by index; null: at the top of WORK, before the first work. */
  under: number | null;
}

/** What starts the team, on the foot line under its rows. */
export interface Start {
  /** What it watches, if it watches. */
  watch: string | null;
  /** Its name: `Watches tools/board`, `Every day`. */
  label: string;
  /** As the foot line says it: `every day · next at 09:00`. */
  text: string;
  failed: boolean;
  /** A pane changing the team changed it. */
  changed: boolean;
}

/** How a team row stands: its dot in the left margin. */
export type Dot = 'working' | 'reported' | 'needs_you' | 'ring' | null;

/** One of the team's rows, as every team screen draws it. */
export interface TeamRow {
  kind: 'lead' | 'step' | 'coach';
  /** What it is called: its agent, or `analyst.2` for one of many. */
  name: string;
  agent: string;
  /** Its app line: its agent app and `↻ for each …`; `brief` leaves that out for one of many, which says its own. */
  app: string;
  brief: string;
  /** What it says of its place: findings going back, waiting for all. */
  note: string;
  /** What it is on now: the titles of the runs it works on or decides, a queued step's run and what it comes after,
   * the coach's last change. */
  on: string;
  /** `phone`: as a phone says it, shorter. */
  state: { said: string; tone: Tone; phone?: string } | null;
  dot: Dot;
  lane: number;
  /** Its live pane. */
  pane: number | null;
  /** A pane changing the team changed its file. */
  changed: boolean;
  /** Its agent's file is still being written: drawn faint. */
  missing: boolean;
}

/** One running pane of a step's agent: two copies of an agent are two. `item` is the work of the newest step typed
 * into it. */
export interface AgentPane {
  agent: string;
  pane: number;
  item: string;
  state: { said: string; tone: Tone };
}

/** A line between two rows, by their index; `back` is findings going back to an earlier one. */
export interface Edge {
  from: number;
  to: number;
  back: boolean;
}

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

export interface Team {
  name: string;
  title: string;
  does: string;
  running: boolean;
  /** Made in a pane and never saved: it never runs. */
  draft: boolean;
  /** A test round runs it. */
  trial: boolean;
  standing: Standing;
  /** What it puts in front of the person, a proposal left out, as the tree counts it. */
  needs: number;
  /** What needs the person, newest first, each with where it sits. */
  asks: Need[];
  starts: Start[];
  rows: TeamRow[];
  edges: Edge[];
  /** How many lanes its steps take side by side. */
  lanes: number;
  /** Each pane the lead's agents work in, under the lead in the tree. */
  panes: AgentPane[];
  work: Work[];
  /** In a test round, what the lead decided last. */
  decided: string | null;
  /** Its settings, as `team.md` says them. */
  settings: { auto_eval: boolean; auto_coach: boolean };
  /** Every file of it, `team.md` first. */
  files: TeamFile[];
  /** When it runs next on its own, while it is on; null without a schedule. */
  next: number | null;
  /** The foot line after what starts it: `or Start` once saved, a draft's first run once saved. */
  then: string | null;
  /** A run of it is at work: Stop stops that run. */
  busy: boolean;
}

const s = (v: unknown) => (typeof v === 'string' ? v : '');
const list = <T>(v: readonly T[] | null | undefined): readonly T[] => (Array.isArray(v) ? v : []);
const num = (v: unknown) => (typeof v === 'number' ? v : null);

/** The first line of a text that says something. */
const firstLine = (v: unknown) => s(v).split('\n').map((l) => l.trim()).find((l) => l !== '');

/** Words that follow a name, as they stand on their own. */
export const capital = (said: string) => said.charAt(0).toUpperCase() + said.slice(1);

/** A team's name as the screens say it: `release-notes` is "release notes". */
export const titleOf = (name: string) => name.replaceAll('-', ' ');

/** The team one of whose steps had this session. */
export function teamOfSession(views: View[], harness: string, session: string): string | null {
  const had = (g: GivenTo) => g.session?.harness === harness && g.session.session === session;
  const v = views.find((v) => list(v.work).some((x) => list(x.assigned).some(had)));
  return v ? s(v.weave) : null;
}

/** A period as the folder writes it (`10m`, `2h`, `1d`), as the screens say it. */
export function when(every: string): string {
  const n = every.slice(0, -1);
  switch (every.slice(-1)) {
    case 'm':
      return fill('team.minutes', { n });
    case 'h':
      return fill('team.hours', { n });
    case 'd':
      return n === '1' ? w('team.day') : fill('team.days', { n });
    default:
      return every;
  }
}

/** How long since `from`, short: `4m`, `3h`, `2d`. */
function lasted(from: number, now: number): string {
  const m = Math.max(0, Math.floor((now - from) / 60_000));
  return m < 60 ? fill('team.short_minutes', { n: String(m) })
    : m < 24 * 60 ? fill('team.short_hours', { n: String(Math.floor(m / 60)) })
    : fill('team.short_days', { n: String(Math.floor(m / (24 * 60))) });
}

/** When the oldest step still at work was sent, of these items' steps (of `agent`'s alone, if named). */
function atWorkSince(items: (Item | null | undefined)[], agent?: string): number | null {
  const sent = items.flatMap((i) => list(i?.steps))
    .filter((st) => (agent === undefined || st.agent === agent) && (st.state === 'sending' || st.state === 'delivered' || st.state === 'unproven'))
    .map((st) => num(st.sent_at)).filter((n): n is number => n !== null);
  return sent.length ? Math.min(...sent) : null;
}

/** An agent's app with its effort, when one is set: `Claude Code · effort high`. */
function withEffort(view: View, name: string, app: string): string {
  const effort = s(list(view.agents).find((a) => a.name === name)?.execution?.effort);
  return effort ? fill('team.effort', { app, effort }) : app;
}

function minutes(every: string): string {
  const n = every.slice(0, -1);
  const k = Number(n);
  switch (every.slice(-1)) {
    case 'h':
      return Number.isNaN(k) ? n : String(k * 60);
    case 'd':
      return Number.isNaN(k) ? n : String(k * 24 * 60);
    default:
      return n;
  }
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

/** The work folded away on the team's page: what is over, but the newest three, any that waits for its Resume, and
 * any with something that needs the person; by item. */
export function earlierOf(t: Team): Set<string> {
  const over = t.work.map((x, i) => ({ x, i })).filter(({ x }) => x.over && !x.resumes).slice(3);
  return new Set(over.filter(({ i }) => !t.asks.some((a) => a.under === i)).map(({ x }) => x.item));
}

/** One of a team's agents, as its page shows it: its file, read only. */
export interface Member {
  name: string;
  app: string;
  file: string;
  body: string;
}

export function memberOf(view: View, name: string): Member | null {
  const a = list(view.agents).find((x) => x.name === name);
  return a ? { name, app: withEffort(view, name, s(a.execution?.title)), file: `agents/${name}.md`, body: s(a.body) } : null;
}

/** One entry of a run's `assigned`, in words; `stopped`: the person stopped the run, at `stoppedAt`. */
function givenOf(g: GivenTo, stopped: boolean, stoppedAt: unknown, now: number, offset: number): Given {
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

/** What a team puts in front of the person and they have not read: each staged step, and each card but a proposal;
 * nothing of a test round. */
// An agent app that asks its person is counted as its agent, where it waits.
export const needsYou = (view: View) =>
  view.trial === true ? 0
  : list(view.staged).filter((st) => st?.read !== true).length
    + list(view.cards).filter((c) => c?.kind !== 'proposal' && c?.kind !== 'asks_you' && c?.read !== true).length;

/** The days of the week, in order, as a trigger names them. */
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** When a trigger set at a time fires, as the foot line says it: `Mon–Fri at 15:00 Paris time`. Three days or more in
 * a row are said as a span; no day is every day. */
function atTime(t: Trigger): string {
  const days = DAYS.filter((d) => list(t.days).includes(d));
  const day = (d: string) => w(`team.day_${d}`);
  const span = days.length >= 3 && DAYS.indexOf(days.at(-1)!) - DAYS.indexOf(days[0]) === days.length - 1;
  const said = days.length === 0 ? w('team.every_day') : span ? `${day(days[0])}–${day(days.at(-1)!)}` : days.map(day).join(', ');
  const at = fill('team.at_days', { days: said, at: s(t.at) });
  const zone = s(t.zone);
  return zone ? fill('team.at_zone', { said: at, city: (zone.split('/').at(-1) ?? '').replaceAll('_', ' ') }) : at;
}

/** When a trigger comes next: in minutes within the hour, its time of day
 * within a day, else in days. `offset` is the distance from UTC. */
export function nextTime(next: number, now: number, offset: number = -new Date(now).getTimezoneOffset() * 60_000): string {
  const n = Math.floor((Math.max(next - now, 0) + 59_999) / 60_000);
  if (n < 60) return fill('team.next_in', { n: String(n) });
  if (n <= 1440) return fill('team.next_at', { time: clock(next + offset) });
  return fill('team.next_in_days', { n: String(Math.floor((n + 1439) / 1440)) });
}

/** The files a pane changing the team has changed, added or removed; none while a pane makes a new team. */
function changedFiles(view: View): Set<string> {
  const making = view.making;
  if (!making || making.kind !== 'change') return new Set();
  return new Set(Object.entries(making.files ?? {}).filter(([, state]) => state !== 'same').map(([file]) => file));
}

/** One of a team's files, as its page lists it: where it is in the project, opened in the viewer. */
export interface TeamFile {
  file: string;
  path: string;
}

/** Every file of a team, `team.md` first, as the machine lists them; none while its folder is not known. */
export function filesOf(view: View): TeamFile[] {
  const folder = s(view.folder);
  if (!folder) return [];
  return list(view.files).map((f) => s(f?.file)).filter(Boolean).map((file) => ({ file, path: `${folder}/${file}` }));
}

/** A row's state, as its right column says it, by its mark; `word` is a needing agent's own state. */
function stateOf(mark: Mark | null | undefined, word: () => string): TeamRow['state'] {
  switch (mark) {
    case 'working':
      return { said: `● ${w('team.working')}`, tone: 'teal' };
    case 'reported':
      return { said: `✓ ${w('team.reported')}`, tone: 'plain' };
    case 'not_asked':
      return { said: `○ ${w('team.not_asked')}`, tone: 'faint' };
    case 'idle':
      return { said: `○ ${w('turn.ready')}`, tone: 'teal' };
    case 'needs_you':
      return { said: `■ ${word()}`, tone: 'amber' };
    default:
      return mark ? { said: `? ${w('session.unknown')}`, tone: 'muted' } : null;
  }
}

/** What the coach is doing now: proposing while its change waits for Save, coaching while its round runs. */
function coachState(view: View): 'proposing' | 'coaching' | null {
  if (list(view.cards).some((c) => c?.kind === 'proposal' && c.read !== true)) return 'proposing';
  return view.coach?.round === true ? 'coaching' : null;
}

/** A run's stage line, and a phone's, from the machine's groups: each step with its mark and its copies, then what
 * comes next, what it waits on its own for, or, not done, what was last said of it. */
function stageOf(groups: readonly Sent[][], next: Next | null, wake: string, last: string, held = false): [Seg[][], Seg[][]] {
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

/** The runs that go on, as the machine says how each stands. */
const RUNS = ['needs_you', 'pending', 'working'];

/** The team its view says, a work of an older team named by `title`, at `now` (milliseconds); `asks`, what the agent
 * in a pane asks of the person: `asks to run git push`. */
/** Whether a running team itself is at work: work open or worked on, or an agent of it in a turn. Its coach and its
 * test round work beside it. */
export function atWork(view: View): boolean {
  const open = Object.values(view.items ?? {}).some((i) => (i?.state === 'open' || i?.state === 'working') && (view.trial === true || i.trial !== true));
  return open || list(view.agents).some((a) => a?.state === 'working' && a.role !== 'coach');
}

export function teamOf(view: View, title: (item: string) => string | null, now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000, asksFor: (pane: number) => string | null = () => null): Team {
  const name = s(view.weave);
  const team = view.team ?? {};
  const running = view.running === true;
  const trial = view.trial === true;
  const cards = list(view.cards);
  const leadGone = cards.some((c) => c.kind === 'lead_gone');
  const held = view.held === true;
  const standing: Standing = !running ? 'stopped' : view.stopping === true ? 'stopping' : leadGone ? 'waits' : held ? 'held' : atWork(view) ? 'working' : 'ready';
  const items = Object.entries(view.items ?? {});
  const titleOfItem = (item: string) => view.items?.[item]?.trial === true ? w('team.test_round') : s(view.items?.[item]?.title) || (title(item) ?? item);
  const steps = items.flatMap(([, i]) => list(i.steps));
  const changed = changedFiles(view);
  const settings = { auto_eval: team.auto_eval === true, auto_coach: team.auto_coach === true };
  const time = (at: unknown) => (num(at) !== null ? dayTime(num(at)!, now, offset) : '');
  // The agent of the step a card names, by its Ask or its pane.
  const agentOf = (card: Card) => {
    const found = [...steps].reverse().find((st) => (card.step != null && st.id === card.step) || (card.pane != null && st.pane === card.pane));
    return found ? s(found.agent) : '';
  };
  // The work a card is about: its own, or the one whose step it names.
  const itemOf = (card: Card): string | null => {
    if (typeof card.item === 'string') return card.item;
    const found = items.find(([, i]) => list(i.steps).some((st) => card.step != null && st.id === card.step));
    return found ? found[0] : null;
  };
  const silent = minutes(s(team.limits?.silent_after) || '10m');
  const leadName = s(list(view.agents).find((a) => a.role === 'lead')?.name) || s(list(view.rows?.rows).find((r) => r.kind === 'lead')?.agent) || null;
  const coachName = s(list(view.agents).find((a) => a.role === 'coach')?.name) || s(list(view.rows?.rows).find((r) => r.kind === 'coach')?.agent) || 'coach';

  // What needs the person: each staged step and each card, newest first, each with whom it is about.
  type Owner = { agent: string } | { lead: true } | { watch: string };
  const asks: (Need & { owner: Owner })[] = [];
  for (const st of list(view.staged)) {
    const text = s(st.text);
    const item = typeof st.item === 'string' ? st.item : null;
    const step = (text.split('\n')[0] ?? '').trim();
    const lost = list(st.lost).map(s).join(', ');
    asks.push({
      id: s(st.id), kind: 'staged', at: num(st.at) ?? 0, when: time(st.at),
      title: fill('team.staged_title', { step }), about: st.why === 'not_started' ? fill('team.staged_not_started', { agent: s(st.agent) }) : lost ? fill('team.staged_without', { agents: lost }) : w('team.staged_about'), lost: lost !== '' || st.why === 'not_started', step,
      item, pane: null, text, act: 'send', dismiss: false, read: st.read === true, type: 'staged', who: null, agent: null, bell: w('notice.team_step'), under: null, owner: { agent: s(st.agent) },
    });
  }
  for (const c of cards) {
    const item = itemOf(c);
    const onItem = () => fill('team.on_item', { title: item ? titleOfItem(item) : '' });
    const pane = typeof c.pane === 'number' ? c.pane : null;
    const at = { at: num(c.at) ?? 0, when: time(c.at), read: c.read === true, type: s(c.kind), who: null, agent: null, under: null };
    // A change the coach proposes waits on its screen.
    if (c.kind === 'proposal') continue;
    let row: [string, string, NeedAct | null];
    switch (c.kind) {
      case 'lead_gone':
        row = [w('team.lead_gone'), w('team.lead_gone_about'), 'restart'];
        break;
      case 'exited':
        row = [w('team.stopped_twice'), onItem(), 'open'];
        break;
      case 'stalled':
        row = [fill('team.silent', { n: silent }), onItem(), 'open'];
        break;
      case 'not_started':
        row = [w('team.not_started'), onItem(), null];
        break;
      case 'watch_failed':
        row = [fill('team.watch_failed', { watch: s(c.watch) }), s(c.why), null];
        break;
      // The coach failed twice in a row, or two Undos turned it off on its own: its screen.
      case 'coach_failed':
      case 'coach_off':
        asks.push({ id: s(c.id), kind: 'card', ...at, title: w(`team.${c.kind}`), bell: w(`team.${c.kind}`), about: s(c.text), step: '', item, pane: null, text: '', act: 'coach', dismiss: !at.read, owner: { agent: coachName } });
        continue;
      // An agent app that asks its person: answered in its pane, gone once answered, or left be.
      case 'asks_you':
        asks.push({ id: s(c.id), kind: 'card', ...at, ...((said) => (said ? { title: `${s(c.agent)} ${said}`, bell: capital(said) } : { title: fill('team.app_asks_of', { agent: s(c.agent) }), bell: w('team.app_asks') }))(pane === null ? null : asksFor(pane)), about: item ? onItem() : '', step: '', item, pane, text: '', act: pane === null ? null : 'open', dismiss: !at.read, owner: { agent: s(c.agent) } });
        continue;
      // A step that failed holds the team until Resume types each failed step again; the lead's has no step.
      case 'failed': {
        const step = c.step != null ? steps.filter((st) => st.id === c.step).at(-1) : undefined;
        const agent = step ? s(step.agent) : (leadName ?? 'lead');
        asks.push({ id: s(c.id), kind: 'card', ...at, title: fill('team.step_failed_of', { agent }), bell: w('team.step_failed'), about: s(step?.cause) || s(c.why), step: '', item, pane, text: '', act: 'resume', dismiss: !at.read, owner: { agent } });
        continue;
      }
      // A step that may not have reached its agent.
      case 'unproven':
      case 'not_the_ask':
      case 'not_sent':
      case 'unconfirmed':
        row = [w('team.unproven'), onItem(), 'open'];
        break;
      default:
        row = [w('session.unknown'), onItem(), 'open'];
    }
    const [t, about, act] = row;
    // Every card may go unanswered. Once closed, it keeps its button.
    const owner: Owner = c.kind === 'lead_gone' ? { lead: true } : c.kind === 'watch_failed' ? { watch: s(c.watch) } : { agent: agentOf(c) };
    asks.push({ id: s(c.id), kind: 'card', ...at, title: t, bell: t, about, step: '', item, pane, text: '', act: act === 'open' && pane === null ? null : act, dismiss: !at.read, owner });
  }
  asks.sort((a, b) => b.at - a.at);
  // What starts the work: each trigger; in a test round, the first says when Test started it.
  const since = view.lead?.since;
  const tested = trial && typeof since === 'number' ? fill('team.started_by_test', { time: clock(since + offset) }) : null;
  const starts: Start[] = list(team.on).map((t, i) => {
    if (typeof t.at === 'string') {
      const said = atTime(t);
      return { label: said, text: tested && i === 0 ? tested : said, failed: false, changed: changed.has('team.md'), watch: null };
    }
    const failed = typeof t.watch === 'string' && cards.some((c) => c.kind === 'watch_failed' && c.watch === t.watch);
    const every = when(s(t.every));
    const label = typeof t.watch === 'string' ? fill('team.watches', { watch: t.watch }) : fill('team.every', { when: every });
    const short = typeof t.watch === 'string' ? fill('team.watches_short', { watch: t.watch }) : fill('team.every_short', { when: every });
    const text =
      failed ? `■ ${short}: ${w('team.failed')}`
      : tested && i === 0 ? tested
      : typeof t.next === 'number' && running ? `${short} · ${nextTime(t.next, now, offset)}`
      : short;
    return { label, text, failed, changed: changed.has('team.md'), watch: typeof t.watch === 'string' ? t.watch : null };
  });

  // After them: Start, once saved with a schedule; a draft's first run once it is saved.
  const on = list(team.on);
  const scheduled = on.find((t) => typeof t.at === 'string' || typeof t.every === 'string');
  const then = !scheduled ? null
    : view.draft === true ? (typeof scheduled.at === 'string' ? fill('team.first_run_at', { time: scheduled.at.replace(/Z+$/, '') }) : fill('team.first_run_in', { when: s(scheduled.every) === '1d' ? w('team.one_day') : when(s(scheduled.every)) }))
    : trial ? null : w('team.or_start');
  const nexts = on.map((t) => num(t.next)).filter((n): n is number => n !== null);
  const next = running && nexts.length > 0 ? Math.min(...nexts) : null;

  // The rows, as the machine laid them out.
  const agents = list(view.agents);
  const unproven = cards.filter((c) => c.kind === 'unproven' || c.kind === 'not_the_ask').map(agentOf);
  const failed = cards.filter((c) => c.kind === 'failed').map(agentOf);
  // A needing agent's own state, as its row says it.
  const needWord = (agent: string) => () => {
    const n = failed.filter((a) => a === agent).length;
    if (n > 0) return fill('team.n_failed', { n: String(n) });
    if (unproven.includes(agent)) return w('team.may_not_have');
    switch (agents.find((a) => a.name === agent)?.state) {
      case 'stopped_twice':
        return w('team.stopped_twice_state');
      case 'silent':
        return fill('team.no_news', { n: silent });
      case 'waits_for_you':
        return w('team.waits');
      case 'stopped':
        return w('team.stopped');
      default:
        return w('team.may_not_have');
    }
  };
  // Why one of many needs the person, as its own row says it.
  const needsOf = (why: string | null | undefined) => () =>
    why === 'failed' ? w('team.failed')
    : why === 'waits_for_you' ? w('team.waits')
    : why === 'stopped_twice' ? w('team.stopped_twice_state')
    : why === 'silent' ? fill('team.no_news', { n: silent })
    : why === 'stopped' ? w('team.stopped')
    : w('team.may_not_have');
  // What the lead decided last, in a test round: the newest open work that says it.
  const decided = trial ? items.map(([, i]) => s(i.said).trim()).filter(Boolean).at(-1) ?? null : null;
  const laid = view.rows ?? {};
  const hasSteps = list(team.steps).length > 0;
  // Between its turns the lead is ready while its team runs; not in a test round, nor beside a pane making it.
  const ready = running && !trial && !view.making;
  const titles = (ids: string[] | null | undefined) => list(ids).map(titleOfItem).join(', ');
  const coach = coachState(view);
  // A row of a kind this app does not know is not drawn, nor its lines.
  const known = list(laid.rows).map((r, i) => ({ r, i })).filter(({ r }) => r.kind === 'lead' || r.kind === 'step' || r.kind === 'coach');
  const placed = (i: unknown) => known.findIndex((k) => k.i === i);
  const rows: TeamRow[] = known.map(({ r }): TeamRow => {
    const kind: TeamRow['kind'] = r.kind === 'lead' || r.kind === 'coach' ? r.kind : 'step';
    const base = { kind, brief: s(r.app), lane: num(r.lane) ?? 0, pane: num(r.pane), changed: r.changed === true, missing: r.missing === true };
    const agent = s(r.agent);
    const name = s(r.name) || agent;
    const oneOfMany = name !== agent;
    const needs = oneOfMany ? needsOf(r.needs) : needWord(agent);
    const app = base.missing ? w('team.being_written') : [s(r.app), r.for_each ? fill('team.for_each', { thing: s(r.for_each) }) : ''].filter(Boolean).join(' · ');
    if (kind === 'coach') {
      // The coach takes no steps: it changes the team, and has no dot.
      const last = list(view.coach?.changes).map((c) => num(c.at) ?? 0).sort((a, b) => b - a)[0];
      const state: TeamRow['state'] = coach ? { said: `● ${w(`team.${coach}`)}`, tone: 'teal' } : running ? stateOf(r.mark === 'needs_you' ? r.mark : 'idle', needWord(agent)) : null;
      return { ...base, name, agent, app: withEffort(view, agent, app), brief: withEffort(view, agent, app), note: '', on: last ? fill('team.coach_last', { when: dayOf(last, now, offset) }) : '', state, dot: null };
    }
    const atWork = num(r.at_work) ?? 0;
    const queued = list(r.queued);
    // At work on several at once, or waiting its turn on a run.
    const state: TeamRow['state'] =
      r.mark !== 'needs_you' && atWork > 1 ? { said: `● ${fill('team.n_working', { n: String(atWork) })}`, tone: 'teal', phone: `● ${atWork}` }
      : r.mark !== 'needs_you' && r.mark !== 'working' && queued.length > 0 ? { said: `◌ ${w('team.queued')}`, tone: 'muted' }
      : stateOf(r.mark, needs);
    const waits = queued[0];
    if (kind === 'lead') {
      const note = decided ? fill('team.decided', { said: decided }) : w(hasSteps ? 'team.hands_out' : 'team.picks');
      // While it works, it decides what comes next; between, it is ready while its team runs. It takes no steps: no dot.
      const said: TeamRow['state'] = r.mark === 'working' ? { said: `● ${w('team.deciding')}`, tone: 'teal' } : state ?? (ready ? stateOf('idle', needWord(agent)) : null);
      return { ...base, name, agent, app, note, brief: app, on: titles(r.items), state: said, dot: null };
    }
    // At work: how long, the longest; queued: on what, after whom.
    const since = state?.tone === 'teal' ? atWorkSince(list(r.items).map((id) => view.items?.[id]), agent) : null;
    const sent = num(r.sent_at);
    // One of many: what it was asked itself, and for how long.
    const on = oneOfMany
      ? [s(r.title), r.on ? titleOfItem(r.on) : '', sent !== null ? lasted(sent, now) : '', list(waits?.after).length ? fill('team.after_agent', { agent: list(waits?.after).join(', ') }) : ''].filter(Boolean).join(' · ')
      : atWork === 0 && waits && state?.tone === 'muted'
      ? [titleOfItem(s(waits.item)), list(waits.after).length ? fill('team.after_agent', { agent: list(waits.after).join(', ') }) : ''].filter(Boolean).join(' · ')
      : [titles(r.items), since !== null ? lasted(since, now) : ''].filter(Boolean).join(' · ');
    const after = list(r.after);
    const note = r.back ? fill('team.findings_back', { agent: s(r.back) }) : after.length > 1 ? fill('team.waits_for_all', { n: String(after.length) }) : '';
    const dot: Dot = r.mark === 'working' || r.mark === 'reported' || r.mark === 'needs_you' ? r.mark : atWork > 0 ? 'working' : 'ring';
    return { ...base, name, agent, app, brief: oneOfMany ? base.brief : app, note, on, state, dot };
  });
  const edges: Edge[] = list(laid.edges).map((e) => ({ from: placed(e.from), to: placed(e.to), back: e.back === true })).filter((e) => e.from >= 0 && e.to >= 0);

  // Its runs, newest first, each with its state and its stage.
  const work: Work[] = list(view.work).map((x: Run): Work => {
    const id = s(x.item);
    const i: Item = view.items?.[id] ?? {};
    const atWork = num(x.at_work) ?? 0;
    // Its leaves not read yet.
    const n = asks.filter((a) => a.item === id && !a.read).length;
    const wake = num(x.wake);
    const [status, tone]: [string, Tone] =
      x.state === 'trial' ? [w('state.ended'), 'muted']
      : x.state === 'testing' ? [`● ${w('team.testing')}`, 'teal']
      : x.state === 'done' ? [`✓ ${w('team.done')}`, 'teal']
      : x.state === 'not_done' ? [`□ ${w('team.not_done')}`, 'red']
      : x.state === 'stopped' ? [`□ ${w('team.stopped')}`, 'muted']
      : x.state === 'held' ? (n > 1 ? [fill('team.held_need_n', { n: String(n) }), 'amber'] : n === 1 ? [w('team.held_need_one'), 'amber'] : [`◌ ${w('team.held')}`, 'muted'])
      : !RUNS.includes(x.state ?? '') ? [`? ${w('session.unknown')}`, 'muted']
      : n > 0 ? [`■ ${w('team.needs_you')}`, 'amber']
      : x.state === 'pending' && wake !== null ? [`◆ ${fill('team.pending_until', { time: clock(wake + offset) })}`, 'orange']
      : atWork > 1 ? [`● ${fill('team.n_at_work', { n: String(atWork) })}`, 'teal']
      : [`● ${[w('team.working'), (() => { const t = atWorkSince([i]); return t !== null ? lasted(t, now) : ''; })()].filter(Boolean).join(' · ')}`, 'teal'];
    const wakeText = wake !== null ? s(list(view.wakes).find((k) => k?.item === id && k.at === wake)?.text) : '';
    const last = firstLine(x.last?.said);
    const over = x.over === true;
    const evals = view.evals?.[id];
    const [stage, phone] = stageOf(list(x.stage), x.next ?? null, wakeText, last ? `${s(x.last?.agent)}: ${last}` : '', x.state === 'held' || x.next?.why === 'held');
    return {
      item: id, title: titleOfItem(id), status, tone, stage, phone,
      when: time(i.at), at: (x.state === 'stopped' && time(i.stopped_at)) || time(i.at), test: i.trial === true, resumes: i.resumes === true, held: x.state === 'held' && n > 0, over, done: x.state === 'done',
      files: typeof i.files === 'number' ? i.files : null,
      given: list(x.assigned).map((g) => givenOf(g, x.state === 'stopped', i.stopped_at, now, offset)),
      said: over && s(i.said) ? { by: leadName ?? s(agents[0]?.name), when: time(i.ready_at), text: s(i.said) } : null,
      readyAt: num(i.ready_at), now: evals?.now ?? null, before: list(evals?.before).map((e) => ({ ...e, when: time(e.at) })),
    };
  });

  // Each a leaf of the work it is about; what is about no work in WORK sits at its top. Its agent's TEAM line says
  // how many when more than one is not read yet.
  for (const a of asks) {
    const i = work.findIndex((x) => x.item === a.item);
    a.under = i >= 0 ? i : null;
    const o = a.owner;
    a.agent = 'agent' in o ? o.agent || null : 'lead' in o ? leadName : null;
    a.who = a.agent;
  }
  rows.forEach((r) => {
    const n = r.kind === 'lead' || r.kind === 'step' ? asks.filter((a) => !a.read && a.agent === r.name).length : 0;
    if (n > 1) r.state = { said: `■ ${fill('team.need_n', { n: String(n) })}`, tone: 'amber' };
  });

  return {
    name,
    title: titleOf(name),
    does: s(team.does),
    running,
    draft: view.draft === true,
    trial,
    standing,
    needs: needsYou(view),
    asks: asks.map(({ owner: _, ...n }) => n),
    starts,
    rows,
    edges,
    lanes: Math.max(1, num(laid.lanes) ?? 1),
    panes: list(laid.panes).flatMap((p): AgentPane[] => {
      const pane = num(p.pane);
      const { mark } = p;
      // A pane that needs the person says why in its agent's words: stopped twice, no news, or waiting.
      const needs = () => (mark === 'stopped_twice' ? w('team.stopped_twice_state') : mark === 'silent' ? fill('team.no_news', { n: silent }) : w('team.waits'));
      const asks = mark === 'stopped_twice' || mark === 'silent' || mark === 'waits_for_you' || mark === 'stopped';
      const state = stateOf(asks ? 'needs_you' : mark ?? null, needs);
      return pane === null || state === null ? [] : [{ agent: s(p.name) || s(p.agent), pane, item: s(p.item), state }];
    }),
    work,
    decided,
    settings,
    files: filesOf(view),
    next,
    then,
    busy: standing === 'working' || standing === 'stopping' || ((standing === 'held' || standing === 'waits') && atWork(view)),
  };
}

/** What went wrong of one kind, or one of Weft's own defects the coach named (no kind, no count). */
export interface Wrong {
  title: string;
  about: string;
  count: number | null;
  kind: string | null;
  /** Each time it happened, newest first. */
  cases: Case[];
}

/** One time something went wrong: whom, when and what was said, and the work it was on. */
export interface Case extends Said {
  item: string | null;
  title: string;
}

/** One of the coach's changes: what it did since, and Undo while it is not undone. */
export interface Change {
  commit: string;
  line: string;
  about: string;
  when: string;
  edits: Edit[];
  undone: boolean;
}

/** The coach's screen: its pane, what went wrong since its last round, the change it proposes, and every change. */
export interface CoachScreen {
  name: string;
  /** `coach · Claude Code · learns from what went wrong and your decisions`. */
  about: string;
  pane: number | null;
  state: 'proposing' | 'coaching' | null;
  /** The eyebrow over what went wrong, with since when; and that day. */
  since: string;
  sinceDay: string;
  wrong: Wrong[];
  /** The change waiting for Save, `testing` while a test round of it runs. */
  proposal: { id: string; line: string; when: string; edits: Edit[]; testing: boolean } | null;
  /** Newest first. */
  changes: Change[];
}

/** A team's coach, as its screen shows it. */
export function coachOf(view: View, title: (item: string) => string | null, now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000): CoachScreen {
  const c = view.coach ?? {};
  const row = list(view.rows?.rows).find((r) => r.kind === 'coach') ?? {};
  const name = s(row.agent) || s(list(view.agents).find((a) => a.role === 'coach')?.name) || 'coach';
  const day = (at: unknown) => (num(at) ? dayOf(num(at)!, now, offset) : '');
  const time = (at: unknown) => (num(at) ? dayTime(num(at)!, now, offset) : '');
  const newest = (a: { at?: number | null }, b: { at?: number | null }) => (num(b.at) ?? 0) - (num(a.at) ?? 0);
  const sinceDay = day(num(c.round === true ? c.reads_from : c.at));
  const wrong: Wrong[] = list(view.went_wrong).map((g) => {
    const sorted = [...list(g.cases)].sort(newest);
    const cases = sorted.map((x): Case => {
      const item = typeof x.item === 'string' ? x.item : null;
      const on = item ? (title(item) ?? item) : '';
      return { by: s(x.agent), when: time(x.at), text: firstLine(x.text) ?? on, item, title: on };
    });
    // Work sent back is its critic's, not the one it went back to.
    const who = s(sorted[0]?.by) || s(sorted[0]?.agent);
    return { title: fill(`team.kind_${s(g.kind)}`, { agent: who }), about: cases[0]?.text ?? '', count: cases.length, kind: s(g.kind), cases };
  });
  const issues: Wrong[] = list(c.issues).map((x) => ({ title: fill('team.weft_issue', { text: s(x.text) }), about: time(x.at), count: null, kind: null, cases: [] }));
  const card = list(view.cards).find((x) => x?.kind === 'proposal');
  const changes: Change[] = [...list(c.changes)].sort(newest).map((x) => {
    const before: Record<string, number> = x.before ?? {};
    // What it did since, for the kind it aimed at: the one that went wrong most before it.
    const kind = Object.keys(before).sort((a, b) => before[b] - before[a])[0];
    const about = x.undone === true ? fill('team.change_undone', { when: day(x.at), undone: day(x.undone_at) })
      : kind ? fill('team.change_since', { when: day(x.at), kind: w(`team.count_${kind}`), before: String(before[kind]), after: String(x.after?.[kind] ?? 0) })
      : day(x.at);
    return { commit: s(x.commit), line: s(x.line), about, when: time(x.at), edits: [...list(x.edits)], undone: x.undone === true };
  });
  return {
    name,
    about: [name, withEffort(view, name, s(row.app)), w('team.coach_about')].filter(Boolean).join(' · '),
    pane: num(c.pane) ?? num(row.pane),
    state: coachState(view),
    since: sinceDay ? fill('team.went_wrong_since', { when: sinceDay.toUpperCase() }) : w('team.went_wrong'),
    sinceDay,
    wrong: [...wrong, ...issues],
    proposal: card ? { id: s(card.id), line: s(card.line), when: time(card.at), edits: [...list(card.edits)], testing: card.testing === true } : null,
    changes,
  };
}

/** How a team's rows are drawn: where lane 0 is, a lane's width, a row's height, how far a fork or join bends, and
 * the left margin's least width. */
export interface Geometry {
  x0: number;
  dx: number;
  /** The widest its lanes get: more of them than fit stand closer together. */
  lanes: number;
  h: number;
  bend: number;
  gutter: number;
}

/** A team's desktop page: one-line rows. */
export const PAGE: Geometry = { x0: 18, dx: 16, lanes: 80, h: 40, bend: 16, gutter: 40 };
/** The panel beside a pane making a team: two-line rows. */
export const PANEL: Geometry = { x0: 16, dx: 14, lanes: 56, h: 52, bend: 16, gutter: 40 };
/** A phone: two-line rows. */
export const PHONE: Geometry = { x0: 16, dx: 14, lanes: 40, h: 56, bend: 18, gutter: 24 };

/** From one lane to the next: more of them than fit stand closer together. */
export const laneOf = (lanes: number, g: Geometry) => Math.min(g.dx, g.lanes / Math.max(1, lanes - 1));

/** The left margin of a team's rows: a path per edge, and its width. Row `i` is centred at `i·h + h/2`; a lane at
 * `x0 + dx·lane`. A step to one in its lane goes straight down; to a later lane (a fork) it bends out at once, then
 * down; to an earlier lane (a join) down, then in. Findings going back leave the row to the right, past every lane,
 * up to the earlier row and back to its dot, with an arrowhead. */
export function linesOf(rows: { lane: number }[], edges: Edge[], lanes: number, g: Geometry): { paths: { d: string; dashed: boolean }[]; width: number } {
  const dx = laneOf(lanes, g);
  const x = (i: number) => g.x0 + dx * (rows[i]?.lane ?? 0);
  const y = (i: number) => i * g.h + g.h / 2;
  const last = g.x0 + dx * Math.max(lanes - 1, 0);
  let width = Math.max(g.gutter, last + 10);
  const paths = edges.filter((e) => rows[e.from] && rows[e.to]).flatMap(({ from, to, back }) => {
    const [xa, ya, xb, yb] = [x(from), y(from), x(to), y(to)];
    if (back) {
      const out = Math.max(last + 8, xb + 18);
      width = Math.max(width, out + 6);
      return [
        { d: `M${xa + 4} ${ya} H${out} V${yb} H${xb + 8}`, dashed: true },
        { d: `M${xb + 12} ${yb - 4} L${xb + 7} ${yb} L${xb + 12} ${yb + 4}`, dashed: false },
      ];
    }
    const d = xb === xa ? `M${xa} ${ya} V${yb}`
      : xb > xa ? `M${xa} ${ya} L${xb} ${ya + g.bend} V${yb}`
      : `M${xa} ${ya} V${yb - g.bend} L${xb} ${yb}`;
    return [{ d, dashed: false }];
  });
  return { paths, width };
}

/** A project's teams once the machine said one's view: put in its place, added, or taken out when it is gone. */
export function withWeave(views: View[], view: View): View[] {
  if (view.gone === true) return views.filter((x) => x.weave !== view.weave);
  const at = views.findIndex((x) => x.weave === view.weave);
  return at < 0 ? [...views, view] : views.map((x, i) => (i === at ? view : x));
}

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

/** When a ready team runs next, as an agent's row says a time: `Today 07:00`; on another day, its date. */
export function nextSaid(next: number, now: number, offset: number = -new Date(now).getTimezoneOffset() * 60_000): string {
  const DAY = 24 * 60 * 60 * 1000;
  const days = Math.floor((next + offset) / DAY) - Math.floor((now + offset) / DAY);
  if (days === 1) return `${w('time.day_tomorrow')} ${clock(next + offset)}`;
  return dayTime(next, days === 0 ? now : next + 2 * DAY, offset);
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
      return { said: `○ ${t.next === null ? w('team.ready') : fill('team.ready_next', { when: nextSaid(t.next, now, offset) })}`, tone: 'teal', act };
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

/** The agent a pane of a project is: its id is the project's key and the pane. */
export function agentOfPane(agents: { agent: string; project: string }[], project: string, pane: number): string | null {
  return agents.find((a) => a.project === project && a.agent.endsWith(`-${pane}`))?.agent ?? null;
}

/** The pane an agent is in, from its id. */
export function paneOfAgent(agent: string): number | null {
  const m = /-(\d+)$/.exec(agent);
  return m ? Number(m[1]) : null;
}

/** The verb that starts an agent in a new pane with the weave skill: on a new team, or on `name` to change it. */
export const makeVerb = (harness: string, name?: string) => ({ verb: 'make', harness, ...(name ? { name } : {}) });

/** A pane this device made, to make a new team or change one: its panel shows before a view names it. */
export interface Made {
  project: string;
  pane: number;
  kind: 'new' | 'change';
  /** The team it changes. */
  name: string | null;
}

/** A file of the team the pane makes: what it is now against when the pane opened; no word when it is the same. */
export interface FileRow {
  file: string;
  word: string;
  tone: Tone;
  /** Where it is in the project, opened in the viewer; none once taken out. */
  path: string | null;
}

/** The side panel beside a pane making or changing a team. */
export interface Making {
  pane: number;
  kind: 'new' | 'change';
  /** The team's view, once one names the pane. */
  view: View | null;
  /** The team it makes or changes, once known. */
  name: string | null;
  files: FileRow[];
  /** Test and Save can be pressed. */
  ready: boolean;
  /** A test round is at work. */
  testing: boolean;
}

const FILE: Record<string, [string, Tone]> = { new: ['team.file_new', 'teal'], changed: ['team.file_changed', 'accent'], gone: ['team.file_gone', 'muted'] };

/** The panel of a project's pane: from the view that names it, else from the pane this device made; none for any other pane. */
export function makingOf(views: View[], made: Made[], project: string, pane: number): Making | null {
  const view = views.find((v) => v.making?.pane === pane) ?? null;
  const mine = made.find((x) => x.project === project && x.pane === pane);
  if (!view && !mine) return null;
  const m = view?.making ?? {};
  const kind: 'new' | 'change' = m.kind === 'change' || m.kind === 'new' ? m.kind : (mine?.kind ?? 'new');
  // team.md first, then the agents in the team's order, the lead first; any other file after them.
  const order = [...list(view?.rows?.rows).map((r) => s(r.agent)), ...inOrder(view ?? {}).map((a) => s(a.name))].filter(Boolean);
  const rank = (f: string) => (f === 'team.md' ? -1 : ((k) => (k < 0 ? order.length : k))(order.indexOf(f.replace(/^agents\//, '').replace(/\.md$/, ''))));
  const names = Object.keys(m.files ?? {}).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const folder = s(m.folder);
  const files = names.map((file) => {
    const state = s(m.files?.[file]);
    const [word, tone]: [string | null, Tone] = state === 'same' ? [null, 'plain'] : FILE[state] ?? FILE.changed;
    const path = folder && state !== 'gone' ? `${folder}/${file}` : null;
    return { file, word: word ? w(word) : '', tone, path };
  });
  const name = view ? s(view.weave) : (mine?.name ?? null);
  // Its test round has a lead and agents of its own.
  return { pane, kind, view: view?.test ?? view, name, files, ready: m.ready === true, testing: m.testing === true };
}

/** The phone's one line of the team: what changed, when a change changed something; else what starts it and every
 * agent's row. */
export function summaryOf(t: Team, kind: 'new' | 'change'): { line: string; changed: boolean } {
  // Each agent once, whatever it runs for.
  const agents = t.rows.filter((r, i) => (r.kind === 'lead' || r.kind === 'step') && t.rows.findIndex((x) => x.agent === r.agent) === i);
  const named = [...t.starts.map((x) => ({ name: x.label, changed: x.changed })), ...agents.map((r) => ({ name: r.agent, changed: r.changed }))];
  const changed = kind === 'change' ? named.filter((n) => n.changed) : [];
  return { line: (changed.length ? changed : named).map((n) => n.name).join(' · '), changed: changed.length > 0 };
}

/** The phone's one line of a test round: the steps at work, else the lead at work, else what it decided. */
export function roundOf(t: Team): { line: string; working: boolean } {
  const at = t.rows.filter((r) => r.kind === 'step' && r.dot === 'working');
  const lead = t.rows.find((r) => r.kind === 'lead');
  const busy = at.length ? at : lead?.state?.tone === 'teal' ? [lead] : [];
  if (busy.length) return { line: `${busy.map((r) => r.name).join(' · ')} ${w('team.working')}`, working: true };
  return { line: t.decided ? fill('team.decided', { said: t.decided }) : '', working: false };
}

/** A team's agent in a pane: the team, the agent, and its place in the team, the lead first. */
export interface TeamPane {
  weave: string;
  /** One of many by its own name: `analyst.2`. */
  agent: string;
  rank: number;
}

/** The agents of a team in its order: the lead first, then the others as the team lists them. */
const inOrder = (view: View): Agent[] => {
  const all = list(view.agents);
  return [...all.filter((a) => a.role === 'lead'), ...all.filter((a) => a.role !== 'lead')];
};

/** How a team's agent stands: its row's word, and for one the team runs for each of many, one that needs the person
 * before how many are at work. */
export function stateOfAgent(t: Team, agent: string): TeamRow['state'] {
  const mine = t.rows.filter((r) => r.agent === agent);
  const of = (tone: Tone) => mine.find((r) => r.state?.tone === tone);
  const working = mine.filter((r) => r.dot === 'working').length;
  if (!of('amber') && working > 1) return { said: `● ${fill('team.n_working', { n: String(working) })}`, tone: 'teal' };
  return (of('amber') ?? of('teal') ?? mine.at(-1))?.state ?? null;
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
