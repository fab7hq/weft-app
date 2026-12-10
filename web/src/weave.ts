// A team, as its screens show it, from the machine's view of it (remote.md
// §6 Teams): its head, what it puts in front of the person (NEEDS YOU), its
// rows (the lead, each step, the run's Eval and Seal, and the lines between
// them, as the machine lays them out), what starts it, and its work (WORK).
// Nothing is decided again here: the states and the rows are the machine's.
// And the side panel of the pane that makes or changes a team. As Weft's
// desktop app.
import { clock, dayTime } from './bar';
import type { Report } from './machine';
import { fill, w } from './words';

/** A team's view as the machine says it. */
export type View = Record<string, any>;

/** How a team stands: `held` once a step failed, until Resume; `stopping` once Stop was pressed, until its last turns end. */
export type Standing = 'working' | 'waits' | 'held' | 'stopping' | 'stopped';
export type Tone = 'plain' | 'muted' | 'faint' | 'teal' | 'amber' | 'accent' | 'orange';

/** The one button of a NEEDS YOU row. */
export type NeedAct = 'send' | 'restart' | 'open' | 'resume' | 'coach';

/** A NEEDS YOU row: a staged step, or a card. */
export interface Need {
  /** The staged step's or the card's id: what an act names. */
  id: string;
  kind: 'staged' | 'card';
  title: string;
  about: string;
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
  /** ✕: it asks nothing and is not read yet, so it can be dismissed. */
  dismiss: boolean;
  /** The person read it: it no longer counts, and keeps its button. */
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
export type Dot = 'working' | 'reported' | 'needs_you' | 'ring' | 'end' | null;

/** One of the team's rows, as every team screen draws it. */
export interface TeamRow {
  kind: 'lead' | 'step' | 'eval' | 'seal' | 'coach';
  name: string;
  /** Its app line: its agent app and `↻ for each …`; the whole run for Eval and Seal. */
  app: string;
  /** What it says of its place: findings going back, waiting for all, who starts it. */
  note: string;
  /** What it is on now: the titles of the runs it works on or decides, a queued step's run and what it comes after,
   * the oldest run waiting for your Eval, the coach's last change. */
  on: string;
  /** `phone`: as a phone says it, shorter. */
  state: { said: string; tone: Tone; phone?: string } | null;
  dot: Dot;
  lane: number;
  /** Its live pane, which a click opens. */
  pane: number | null;
  /** A pane changing the team changed its file. */
  changed: boolean;
  /** Being written, or Eval and Seal in a test round: drawn faint. */
  faint: boolean;
  /** Its agent's file is still being written. */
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

/** A line between two rows, by their index; `back` is findings going back to an earlier one; `dashed`, Seal to the
 * coach, which learns from it. */
export interface Edge {
  from: number;
  to: number;
  back: boolean;
  dashed?: boolean;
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
  /** Its state, with its mark: `● working`, `● 4 at work`, `◆ pending · 15:00`, `■ waits for your Eval`. */
  status: string;
  tone: Tone;
  /** Its steps in the order sent, then what comes next: groups one after another (`›`), each its steps side by side
   * (`·`). `phone`: the steps done counted in one `✓ n`, once there are two. */
  stage: Seg[][];
  phone: Seg[][];
  /** What the lead last decided of it (a team of one: what its agent decided), and what the team learned. */
  said: string | null;
  /** When it started, as the screens say it. */
  when: string;
  /** Ready, it waits for the person's review: an amber edge, and Review. */
  review: boolean;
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
  /** The runs waiting for the person's review. */
  review: number;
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
}

const s = (v: unknown) => (typeof v === 'string' ? v : '');
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const num = (v: unknown) => (typeof v === 'number' ? v : null);

/** A team's name as the screens say it: `release-notes` is "release notes". */
export const titleOf = (name: string) => name.replaceAll('-', ' ');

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

/** Its day alone, as the coach's screen says when: `Today`, `Yesterday`, `Nov 28`. */
function dayOf(at: number, now: number, offset: number): string {
  const said = dayTime(at, now, offset);
  return said.slice(0, said.lastIndexOf(' ')) || said;
}

/** How long since `from`, short: `4m`, `3h`, `2d`. */
function lasted(from: number, now: number): string {
  const m = Math.max(0, Math.floor((now - from) / 60_000));
  return m < 60 ? fill('team.short_minutes', { n: String(m) })
    : m < 24 * 60 ? fill('team.short_hours', { n: String(Math.floor(m / 60)) })
    : fill('team.short_days', { n: String(Math.floor(m / (24 * 60))) });
}

/** When the oldest step still at work was sent, of these items' steps (of `agent`'s alone, if named). */
function atWorkSince(items: View[], agent?: string): number | null {
  const sent = items.flatMap((i) => list(i?.steps))
    .filter((st) => (agent === undefined || st.agent === agent) && st.reported_at == null && (st.state === 'sending' || st.state === 'delivered'))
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

/** What a team puts in front of the person and they have not read: each staged step, and each card but a proposal;
 * nothing of a test round. */
// An agent app that asks its person is counted as its agent, where it waits.
export const needsYou = (view: View) =>
  view.trial === true ? 0
  : list(view.staged).filter((st) => st?.read !== true).length
    + list(view.cards).filter((c) => c?.kind !== 'proposal' && c?.kind !== 'asks_you' && c?.read !== true).length;

/** Each team, of every open project, that puts something in front of the person, and how many. */
export const teamsAsking = (all: Record<string, View[]>) =>
  Object.entries(all).flatMap(([project, views]) =>
    views.map((v) => ({ project, weave: String(v.weave), n: needsYou(v) })).filter((t) => t.n > 0),
  );

/** The days of the week, in order, as a trigger names them. */
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** When a trigger set at a time fires, as the foot line says it: `Mon–Fri at 15:00 Paris time`. Three days or more in
 * a row are said as a span; no day is every day. */
function atTime(t: View): string {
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
function nextTime(next: number, now: number, offset: number): string {
  const n = Math.floor((Math.max(next - now, 0) + 59_999) / 60_000);
  if (n < 60) return fill('team.next_in', { n: String(n) });
  if (n <= 1440) return fill('team.next_at', { time: clock(next + offset) });
  return fill('team.next_in_days', { n: String(Math.floor((n + 1439) / 1440)) });
}

/** The files a pane changing the team has changed, added or removed; none while a pane makes a new team. */
function changedFiles(view: View): Set<string> {
  const making = view.making;
  if (!making || making.kind !== 'change') return new Set();
  return new Set(Object.keys(making.files ?? {}));
}

/** A row's state, as its right column says it, by its mark; `word` is a needing agent's own state. */
function stateOf(mark: unknown, word: () => string): TeamRow['state'] {
  switch (mark) {
    case 'working':
      return { said: `● ${w('team.working')}`, tone: 'teal' };
    case 'reported':
      return { said: `✓ ${w('team.reported')}`, tone: 'plain' };
    case 'not_asked':
      return { said: `○ ${w('team.not_asked')}`, tone: 'faint' };
    case 'idle':
      return { said: `○ ${w('team.idle')}`, tone: 'faint' };
    case 'needs_you':
      return { said: `■ ${word()}`, tone: 'amber' };
    default:
      return null;
  }
}

/** What the coach is doing now: proposing while its change waits for Save, coaching while its round runs. */
function coachState(view: View): 'proposing' | 'coaching' | null {
  if (list(view.cards).some((c) => c?.kind === 'proposal')) return 'proposing';
  return view.coach?.round === true ? 'coaching' : null;
}

/** A run's stage line, and a phone's, from the machine's groups: each step with its mark and its copies, then what
 * comes next, its Eval waiting, or what it waits on its own for. */
function stageOf(groups: View[][], next: View | null, review: boolean, wake: string, held = false): [Seg[][], Seg[][]] {
  const entry = (e: View): Seg & { done: number } => {
    const copies = num(e.copies) ?? 1;
    const [mark, tone]: [string, Tone] = e.mark === 'working' ? ['●', 'teal'] : e.mark === 'failed' ? ['■', 'amber'] : ['✓', 'muted'];
    return { text: `${s(e.agent)} ${mark}${copies > 1 ? ` ×${copies}` : ''}`, tone, done: mark === '✓' ? copies : 0 };
  };
  const sent = groups.map((g) => list(g).map(entry));
  const after = next ? list(next.after).map(s) : [];
  const tail = (phone: boolean): Seg[][] =>
    next ? [[{ text: `${s(next.agent)} ◌${held ? ` ${w('team.held')}` : after.length ? (phone ? '' : ` ${fill('team.after_agent', { agent: after.join(', ') })}`) : ` ${w('team.next')}`}`, tone: 'muted' }]]
    : review ? [[{ text: `${w('act.eval')} ■`, tone: 'amber' }]]
    : wake ? [[{ text: wake, tone: 'muted' }]]
    : [];
  const plain = (g: (Seg & { done: number })[]) => g.map(({ text, tone }) => ({ text, tone }));
  const desk = [...sent.map(plain), ...tail(false)];
  // A phone counts the steps done, once there are two, so where it is now always shows.
  const done = sent.flat().reduce((n, e) => n + e.done, 0);
  const left = sent.map((g) => g.filter((e) => e.done === 0)).filter((g) => g.length > 0);
  const phone = done >= 2 ? [[{ text: `✓ ${done}`, tone: 'muted' as Tone }], ...left.map(plain), ...tail(true)] : [...sent.map(plain), ...tail(true)];
  return [desk, phone];
}

/** The team its view says, its work named by `title` (an item's root Ask to
 * its work's title), at `now` (milliseconds); `evaluated`, whether a run's Eval ran. */
export function teamOf(view: View, title: (item: string) => string | null, now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000, evaluated: (item: string) => boolean = () => false): Team {
  const name = s(view.weave);
  const team: View = view.team ?? {};
  const running = view.running === true;
  const trial = view.trial === true;
  const cards = list(view.cards);
  const leadGone = cards.some((c) => c.kind === 'lead_gone');
  const held = view.held === true;
  const standing: Standing = !running ? 'stopped' : view.stopping === true ? 'stopping' : leadGone ? 'waits' : held ? 'held' : 'working';
  const titleOfItem = (item: string) => title(item) ?? item;
  const items: [string, View][] = Object.entries(view.items ?? {});
  const steps = items.flatMap(([, i]) => list(i.steps));
  const changed = changedFiles(view);
  const settings = { auto_eval: team.auto_eval === true, auto_coach: team.auto_coach === true };
  const time = (at: unknown) => (num(at) !== null ? dayTime(num(at)!, now, offset) : '');
  // The agent of the step a card names, by its Ask or its pane.
  const agentOf = (card: View) => {
    const found = [...steps].reverse().find((st) => (card.step != null && st.ask === card.step) || (card.pane != null && st.pane === card.pane));
    return found ? s(found.agent) : '';
  };
  // The work a card is about: its own, or the one whose step it names.
  const itemOf = (card: View): string | null => {
    if (typeof card.item === 'string') return card.item;
    const found = items.find(([, i]) => list(i.steps).some((st) => card.step != null && st.ask === card.step));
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
    asks.push({
      id: s(st.id), kind: 'staged', at: num(st.at) ?? 0, when: time(st.at),
      title: fill('team.staged_title', { step }), about: w('team.staged_about'), step,
      item, pane: null, text, act: 'send', dismiss: false, read: st.read === true, type: 'staged', who: null, agent: null, bell: w('team.staged_title_short'), under: null, owner: { agent: s(st.agent) },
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
        asks.push({ id: s(c.id), kind: 'card', ...at, title: fill('team.app_asks_of', { agent: s(c.agent) }), bell: w('team.app_asks'), about: item ? onItem() : '', step: '', item, pane, text: '', act: pane === null ? null : 'open', dismiss: !at.read, owner: { agent: s(c.agent) } });
        continue;
      // A step that failed holds the team until Resume types each failed step again; the lead's has no step.
      case 'failed': {
        const step = c.step != null ? steps.filter((st) => st.ask === c.step).at(-1) : undefined;
        const agent = step ? s(step.agent) : (leadName ?? 'lead');
        asks.push({ id: s(c.id), kind: 'card', ...at, title: fill('team.step_failed_of', { agent }), bell: w('team.step_failed'), about: s(step?.cause) || s(c.why), step: '', item, pane, text: '', act: 'resume', dismiss: !at.read, owner: { agent } });
        continue;
      }
      // A step that may not have reached its agent: unproven, or another prompt arrived.
      default:
        row = [w('team.unproven'), onItem(), 'open'];
    }
    const [t, about, act] = row;
    // Every card may go unanswered: no Eval wanted, no fix needed. Once read, it keeps its button and loses ✕.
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
  // What the lead decided last, in a test round: the newest open work that says it.
  const decided = trial ? items.filter(([, i]) => i.state !== 'sealed').map(([, i]) => s(i.said).trim()).filter(Boolean).at(-1) ?? null : null;
  const laid = view.rows ?? {};
  const hasSteps = list(team.steps).length > 0;
  // Eval and Seal say when they come while the team runs; not in a test round, nor beside a pane making it.
  const ends = running && !trial && !view.making;
  const titles = (ids: unknown) => list(ids).map((id) => titleOfItem(s(id))).join(', ');
  const coach = coachState(view);
  const rows: TeamRow[] = list(laid.rows).map((r): TeamRow => {
    const kind: TeamRow['kind'] = r.kind === 'lead' || r.kind === 'eval' || r.kind === 'seal' || r.kind === 'coach' ? r.kind : 'step';
    const base = { kind, lane: num(r.lane) ?? 0, pane: num(r.pane), changed: r.changed === true, missing: r.missing === true };
    if (kind === 'eval' || kind === 'seal') {
      // The runs that wait for your Eval, the oldest named.
      const waiting = kind === 'eval' && !trial ? num(r.waiting) ?? 0 : 0;
      return {
        ...base, name: w(kind === 'eval' ? 'act.eval' : 'act.seal'),
        app: w(trial ? 'team.not_in_test' : 'team.whole_run'),
        // A Seal is always the person's.
        note: trial ? '' : w(kind === 'eval' && r.auto === true ? 'team.on_its_own' : 'team.you_start_it'),
        on: waiting > 0 ? titleOfItem(s(list(r.items)[0])) : '',
        state: waiting > 0 ? { said: `■ ${fill('team.eval_waits', { n: String(waiting) })}`, tone: 'amber' }
          : ends ? { said: `○ ${w(kind === 'eval' ? 'team.after_run' : 'team.after_eval')}`, tone: 'faint' } : null,
        dot: 'end', faint: trial,
      };
    }
    const agent = s(r.agent);
    const app = base.missing ? w('team.being_written') : [s(r.app), r.for_each ? fill('team.for_each', { thing: s(r.for_each) }) : ''].filter(Boolean).join(' · ');
    if (kind === 'coach') {
      // The coach takes no steps: it changes the team, after the Seal.
      const last = list(view.coach?.changes).map((c) => num(c.at) ?? 0).sort((a, b) => b - a)[0];
      const state: TeamRow['state'] = coach ? { said: `● ${w(`team.${coach}`)}`, tone: 'teal' } : running ? stateOf(r.mark === 'needs_you' ? r.mark : 'idle', needWord(agent)) : null;
      return { ...base, name: agent, app: withEffort(view, agent, app), note: '', on: last ? fill('team.coach_last', { when: dayOf(last, now, offset) }) : '', state, dot: coach ? 'working' : 'ring', faint: base.missing };
    }
    const atWork = num(r.at_work) ?? 0;
    const queued = list(r.queued);
    // At work on several at once, or waiting its turn on a run.
    const state: TeamRow['state'] =
      r.mark !== 'needs_you' && atWork > 1 ? { said: `● ${fill('team.n_working', { n: String(atWork) })}`, tone: 'teal', phone: `● ${atWork}` }
      : r.mark !== 'needs_you' && r.mark !== 'working' && queued.length > 0 ? { said: `◌ ${w('team.queued')}`, tone: 'muted' }
      : stateOf(r.mark, needWord(agent));
    const waits = queued[0];
    if (kind === 'lead') {
      const note = decided ? fill('team.decided', { said: decided }) : w(hasSteps ? 'team.hands_out' : 'team.picks');
      // While it works, it decides what comes next; between, it is idle while its team runs. It takes no steps: no dot.
      const said: TeamRow['state'] = r.mark === 'working' ? { said: `● ${w('team.deciding')}`, tone: 'teal' } : state ?? (ends ? stateOf('idle', needWord(agent)) : null);
      return { ...base, name: agent, app, note, on: titles(r.items), state: said, dot: null, faint: base.missing };
    }
    // At work: how long, the longest; queued: on what, after whom.
    const since = state?.tone === 'teal' ? atWorkSince(list(r.items).map((id) => view.items?.[s(id)]), agent) : null;
    const on = atWork === 0 && waits && state?.tone === 'muted'
      ? [titleOfItem(s(waits.item)), list(waits.after).length ? fill('team.after_agent', { agent: list(waits.after).join(', ') }) : ''].filter(Boolean).join(' · ')
      : [titles(r.items), since !== null ? lasted(since, now) : ''].filter(Boolean).join(' · ');
    const after = list(r.after);
    const note = r.back ? fill('team.findings_back', { agent: s(r.back) }) : after.length > 1 ? fill('team.waits_for_all', { n: String(after.length) }) : '';
    const dot: Dot = r.mark === 'working' || r.mark === 'reported' || r.mark === 'needs_you' ? r.mark : atWork > 0 ? 'working' : 'ring';
    return { ...base, name: agent, app, note, on, state, dot, faint: base.missing };
  });
  const all: Edge[] = list(laid.edges).map((e) => ({ from: Number(e.from), to: Number(e.to), back: e.back === true }));
  // Eval to Seal goes on the line the steps come down; with no line into the Eval, none goes on from it.
  const into = (i: number) => all.some((e) => e.to === i && !e.back);
  const edges = all.filter((e) => !(rows[e.from]?.kind === 'eval' && rows[e.to]?.kind === 'seal' && !into(e.from)));
  // The coach learns from the Seals: a dashed line from Seal to it.
  const seal = rows.findIndex((r) => r.kind === 'seal');
  const coachRow = rows.findIndex((r) => r.kind === 'coach');
  if (seal >= 0 && coachRow >= 0) edges.push({ from: seal, to: coachRow, back: false, dashed: true });

  // The runs not yet sealed, newest first, each with its state, its stage and what was last decided of it.
  const leadView = agents.find((a) => a.role === 'lead');
  const one = agents.length === 1 && !leadView ? s(agents[0].name) : null;
  const work: Work[] = list(view.work).map((x): Work => {
    const id = s(x.item);
    const i: View = view.items?.[id] ?? {};
    const atWork = num(x.at_work) ?? 0;
    // Its leaves not read yet.
    const n = asks.filter((a) => a.item === id && !a.read).length;
    const wake = num(x.wake);
    const [status, tone]: [string, Tone] =
      x.state === 'trial' ? [w('team.test_run'), 'muted']
      : x.state === 'review' ? [`■ ${w(evaluated(id) ? 'team.waits_seal' : 'team.waits_eval')}`, 'amber']
      : x.state === 'done' ? [`✓ ${w('team.done')}`, 'teal']
      // Its team stopped before it was ready: Start goes on with it.
      : x.state === 'stopped' ? [w('team.stopped'), 'faint']
      : x.state === 'held' ? (n > 0 ? [fill('team.held_need_n', { n: String(n) }), 'amber'] : [`◌ ${w('team.held')}`, 'muted'])
      : n > 0 ? [`■ ${w('team.needs_you')}`, 'amber']
      : x.state === 'pending' && wake !== null ? [`◆ ${fill('team.pending_until', { time: clock(wake + offset) })}`, 'orange']
      : atWork > 1 ? [`● ${fill('team.n_at_work', { n: String(atWork) })}`, 'teal']
      : [`● ${[w('team.working'), (() => { const t = atWorkSince([i]); return t !== null ? lasted(t, now) : ''; })()].filter(Boolean).join(' · ')}`, 'teal'];
    const last = list(i.steps).at(-1);
    const decidedOf = s(i.said).trim();
    const said = !decidedOf ? null
      : leadView ? fill('team.lead_said', { said: decidedOf })
      : fill('team.agent_said', { agent: one ?? (last ? s(last.agent) : ''), said: decidedOf });
    const learned = s(i.learned).trim() ? fill('team.learned', { what: s(i.learned).trim() }) : null;
    const wakeText = wake !== null ? s(list(view.wakes).find((k) => k?.item === id && k.at === wake)?.text) : '';
    const [stage, phone] = stageOf(list(x.stage), x.next ?? null, x.state === 'review', wakeText, x.state === 'held' || x.next?.why === 'held');
    return {
      item: id, title: titleOfItem(id), status, tone, stage, phone,
      said: [said, learned].filter(Boolean).join(' · ') || null, when: time(i.at), review: x.state === 'review',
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
    review: work.filter((x) => x.review).length,
    asks: asks.map(({ owner: _, ...n }) => n),
    starts,
    rows,
    edges,
    lanes: Math.max(1, num(laid.lanes) ?? 1),
    panes: list(laid.panes).flatMap((p): AgentPane[] => {
      const pane = num(p.pane);
      const mark = s(p.mark);
      // A pane that needs the person says why in its agent's words: stopped twice, no news, or waiting.
      const needs = () => (mark === 'stopped_twice' ? w('team.stopped_twice_state') : mark === 'silent' ? fill('team.no_news', { n: silent }) : w('team.waits'));
      const state = stateOf(mark === 'working' || mark === 'reported' || mark === 'idle' ? mark : 'needs_you', needs);
      return pane === null || state === null ? [] : [{ agent: s(p.agent), pane, item: s(p.item), state }];
    }),
    work,
    decided,
    settings,
  };
}

/** What went wrong of one kind, or one of Weft's own defects the coach named (no count). `item`: the run of its newest
 * case, which it opens. */
export interface Wrong {
  title: string;
  about: string;
  count: number | null;
  item: string | null;
}

/** One of the coach's changes: what it did since, and Undo while it is not undone. */
export interface Change {
  commit: string;
  line: string;
  about: string;
  undone: boolean;
}

/** The coach's screen: its pane, what went wrong since its last round, the change it proposes, and every change. */
export interface CoachScreen {
  name: string;
  /** `coach · Claude Code · learns from what went wrong and your Seals`. */
  about: string;
  pane: number | null;
  state: 'proposing' | 'coaching' | null;
  /** The eyebrow over what went wrong, with since when. */
  since: string;
  wrong: Wrong[];
  /** The change waiting for Save, in the team's words, and the files it touches. */
  /** Its change, `testing` while a test round of it runs. */
  proposal: { id: string; line: string; files: string[]; testing: boolean } | null;
  /** Newest first. */
  changes: Change[];
}

/** A team's coach, as its screen shows it. */
export function coachOf(view: View, title: (item: string) => string | null, now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000): CoachScreen {
  const c: View = view.coach ?? {};
  const row = list(view.rows?.rows).find((r) => r.kind === 'coach') ?? {};
  const name = s(row.agent) || s(list(view.agents).find((a) => a.role === 'coach')?.name) || 'coach';
  const time = (at: unknown) => (num(at) ? dayOf(num(at)!, now, offset) : '');
  const since = num(c.round === true ? c.reads_from : c.at) ?? 0;
  const wrong: Wrong[] = list(view.went_wrong).map((g) => {
    const newest = [...list(g.cases)].sort((a, b) => (num(b.at) ?? 0) - (num(a.at) ?? 0))[0] ?? {};
    const item = typeof newest.item === 'string' ? newest.item : null;
    return {
      title: fill(`team.kind_${s(g.kind)}`, { agent: s(newest.agent) }),
      about: s(newest.text) || (item ? (title(item) ?? item) : ''),
      count: num(g.count) ?? list(g.cases).length,
      item,
    };
  });
  const issues: Wrong[] = list(c.issues).map((x) => ({ title: fill('team.weft_issue', { text: s(x.text) }), about: num(x.at) ? dayTime(num(x.at)!, now, offset) : '', count: null, item: null }));
  const card = list(view.cards).find((x) => x?.kind === 'proposal');
  const changes: Change[] = [...list(c.changes)].sort((a, b) => (num(b.at) ?? 0) - (num(a.at) ?? 0)).map((x) => {
    const before: Record<string, number> = x.before ?? {};
    // What it did since, for the kind it aimed at: the one that went wrong most before it.
    const kind = Object.keys(before).sort((a, b) => before[b] - before[a])[0];
    const about = x.undone === true ? fill('team.change_undone', { when: time(x.at), undone: time(x.undone_at) })
      : kind ? fill('team.change_since', { when: time(x.at), kind: w(`team.count_${kind}`), before: String(before[kind]), after: String(x.after?.[kind] ?? 0) })
      : time(x.at);
    return { commit: s(x.commit), line: s(x.line), about, undone: x.undone === true };
  });
  return {
    name,
    about: [name, withEffort(view, name, s(row.app)), w('team.coach_about')].filter(Boolean).join(' · '),
    pane: num(c.pane) ?? num(row.pane),
    state: coachState(view),
    since: since > 0 ? fill('team.went_wrong_since', { when: time(since).toUpperCase() }) : w('team.went_wrong'),
    wrong: [...wrong, ...issues],
    proposal: card ? { id: s(card.id), line: s(card.line), files: list(card.files).map(s), testing: card.testing === true } : null,
    changes,
  };
}

/** A run waiting for the person's review. */
export interface Review {
  item: string;
  title: string;
  /** When its lead said it ready. */
  when: string;
  /** What its Eval found, said, and its tone; null: no Eval yet. */
  found: { said: string; tone: Tone } | null;
  /** Its Eval found nothing: it can be sealed with the others found clean, at once. */
  clean: boolean;
  /** `7 steps · scout, analyst ×3, pricer · ready 17:40`. */
  steps: string;
  /** The lead's ready note, and who said it when. */
  said: string;
  by: string;
}

/** The runs waiting for the person's review, oldest first; `report`, what a run's Eval found, if one ran. */
export function reviewsOf(view: View, title: (item: string) => string | null, report: (item: string) => Report | null, now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000): Review[] {
  const lead = s(list(view.agents).find((a) => a.role === 'lead')?.name) || s(list(view.agents)[0]?.name);
  return list(view.work).filter((x) => x.state === 'review').reverse().map((x): Review => {
    const item = s(x.item);
    const i: View = view.items?.[item] ?? {};
    const steps = list(i.steps).filter((st) => st.state !== 'superseded');
    const ready = num(i.ready_at) ?? num(i.at) ?? 0;
    const agents = list(x.stage).flatMap((g) => list(g)).map((e) => ((num(e.copies) ?? 1) > 1 ? `${s(e.agent)} ×${e.copies}` : s(e.agent)));
    const r = report(item);
    const found = r ? r.faults + r.cannot_settle + r.against_decisions : null;
    return {
      item, title: title(item) ?? item,
      when: ready ? dayTime(ready, now, offset) : '',
      found: r === null ? null : found === 0 ? { said: w('team.nothing_found'), tone: 'teal' } : { said: fill('team.found', { n: String(r.faults || found) }), tone: 'amber' },
      clean: found === 0,
      steps: fill(steps.length === 1 ? 'team.review_step' : 'team.review_steps', { n: String(steps.length), agents: agents.join(', '), time: ready ? clock(ready + offset) : '' }),
      said: s(i.said).trim(),
      by: [lead, ready ? clock(ready + offset) : ''].filter(Boolean).join(' · '),
    };
  });
}

/** What a run changed in one repo: its lines added and removed, its files, and each file; a part that is zero is
 * said as nothing. */
export interface RepoChanges {
  repo: string;
  added: string;
  removed: string;
  files: string;
  list: { path: string; added: string; removed: string }[];
}

/** A run's changes as the machine reads them (`read changes`), each repo that has files, the workspace's first. */
export function changesOf(read: unknown): RepoChanges[] {
  const plus = (n: unknown) => ((num(n) ?? 0) > 0 ? `+${num(n)}` : '');
  const minus = (n: unknown) => ((num(n) ?? 0) > 0 ? `−${num(n)}` : '');
  return list((read as View | null)?.repos).filter((r) => list(r?.files).length > 0).map((r) => {
    const files = list(r.files);
    return {
      repo: s(r.repo), added: plus(r.total_added), removed: minus(r.total_removed),
      files: files.length === 1 ? w('reads.one_file') : fill('reads.files', { n: String(files.length) }),
      list: files.map((f) => ({ path: s(f?.path), added: plus(f?.added), removed: minus(f?.removed) })),
    };
  });
}

/** How a team's rows are drawn: where lane 0 is, a lane's width, a row's height, how far a fork or join bends, and
 * the left margin's least width. */
export interface Geometry {
  x0: number;
  dx: number;
  h: number;
  bend: number;
  gutter: number;
}

/** A team's desktop page: one-line rows. */
export const PAGE: Geometry = { x0: 18, dx: 16, h: 40, bend: 16, gutter: 40 };
/** The panel beside a pane making a team: two-line rows. */
export const PANEL: Geometry = { x0: 16, dx: 14, h: 52, bend: 16, gutter: 40 };
/** A phone: two-line rows. */
export const PHONE: Geometry = { x0: 16, dx: 14, h: 56, bend: 18, gutter: 24 };

/** The left margin of a team's rows: a path per edge, and its width. Row `i` is centred at `i·h + h/2`; a lane at
 * `x0 + dx·lane`. A step to one in its lane goes straight down; to a later lane (a fork) it bends out at once, then
 * down; to an earlier lane (a join) down, then in. Findings going back leave the row to the right, past every lane,
 * up to the earlier row and back to its dot, with an arrowhead. */
export function linesOf(rows: { lane: number }[], edges: Edge[], lanes: number, g: Geometry): { paths: { d: string; dashed: boolean }[]; width: number } {
  const x = (i: number) => g.x0 + g.dx * (rows[i]?.lane ?? 0);
  const y = (i: number) => i * g.h + g.h / 2;
  const last = g.x0 + g.dx * Math.max(lanes - 1, 0);
  let width = Math.max(g.gutter, last + 10);
  const paths = edges.filter((e) => rows[e.from] && rows[e.to]).flatMap(({ from, to, back, dashed }) => {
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
    return [{ d, dashed: dashed === true }];
  });
  return { paths, width };
}

/** A project's teams once the machine said one's view: put in its place, added, or taken out when it is gone. */
export function withWeave(views: View[], view: View): View[] {
  if (view.gone === true) return views.filter((x) => x.weave !== view.weave);
  const at = views.findIndex((x) => x.weave === view.weave);
  return at < 0 ? [...views, view] : views.map((x, i) => (i === at ? view : x));
}

/** The tree's row of a team: its shape, and what it says at its end. A draft says so, and a test round. */
export function teamRow(view: View): { shape: string; tone: Tone; said: string; saidTone: Tone } {
  if (view.trial === true) return { shape: '●', tone: 'teal', said: w('team.testing'), saidTone: 'muted' };
  if (view.draft === true) return { shape: '○', tone: 'muted', said: w('team.draft'), saidTone: 'muted' };
  const t = teamOf(view, () => null, 0);
  const [shape, tone]: [string, Tone] = t.standing === 'working' ? ['●', 'teal'] : t.standing === 'waits' || t.standing === 'held' ? ['■', 'amber'] : t.standing === 'stopping' ? ['◌', 'muted'] : ['○', 'muted'];
  // What needs you, and the runs waiting for your review.
  if (t.needs + t.review > 0) return { shape, tone, said: `■ ${t.needs + t.review}`, saidTone: 'amber' };
  if (t.standing === 'stopping') return { shape, tone, said: w('team.stopping'), saidTone: 'muted' };
  if (view.coach?.round === true) return { shape, tone, said: w('team.coaching'), saidTone: 'muted' };
  if (view.making?.kind === 'change') return { shape, tone, said: w('team.changing'), saidTone: 'muted' };
  return { shape, tone, said: w(t.running ? 'team.working' : 'team.stopped'), saidTone: 'muted' };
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

/** A file the pane wrote: what it is now against when the pane opened. */
export interface FileRow {
  file: string;
  word: string;
  tone: Tone;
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
  const files = names.map((file) => {
    const [word, tone] = FILE[s(m.files[file])] ?? FILE.changed;
    return { file, word: w(word), tone };
  });
  const name = view ? s(view.weave) : (mine?.name ?? null);
  return { pane, kind, view, name, files, ready: m.ready === true, testing: m.testing === true };
}

/** The phone's one line of the team: what changed, when a change changed something; else what starts it and every
 * agent's row. */
export function summaryOf(t: Team, kind: 'new' | 'change'): { line: string; changed: boolean } {
  const named = [...t.starts.map((x) => ({ name: x.label, changed: x.changed })), ...t.rows.filter((r) => r.kind === 'lead' || r.kind === 'step')];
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

/** A tree WORK row of a team's work: its mark, its tone and when it started; none for work no team has. */
export function teamWork(views: View[], unit: string, now: number): { mark: string; tone: Tone; when: string } | null {
  const view = views.find((v) => v.items?.[unit]);
  if (!view) return null;
  const x = teamOf(view, () => null, now).work.find((i) => i.item === unit);
  if (!x) return null;
  const [mark, tone]: [string, Tone] = x.tone === 'amber' ? ['■', 'amber'] : x.tone === 'orange' ? ['◆', 'orange'] : x.tone === 'faint' ? ['○', 'faint'] : x.status.startsWith('✓') ? ['✓', 'teal'] : ['●', 'teal'];
  return { mark, tone, when: x.when };
}

/** A team's agent in a pane: the team, the agent, and its place in the team, the lead first. */
export interface TeamPane {
  weave: string;
  agent: string;
  rank: number;
}

/** The agents of a team in its order: the lead first, then the others as the team lists them. */
const inOrder = (view: View): View[] => {
  const all = list(view.agents);
  return [...all.filter((a) => a.role === 'lead'), ...all.filter((a) => a.role !== 'lead')];
};

/** The team agent a project's pane is, by any of its agents' panes. */
export function teamOfPane(views: View[], pane: number): TeamPane | null {
  for (const v of views) {
    const at = inOrder(v).findIndex((a) => list(a.panes).includes(pane));
    if (at >= 0) return { weave: s(v.weave), agent: s(inOrder(v)[at].name), rank: at };
  }
  return null;
}

/** The team agent an agent of a project is, from its pane; none for a person's own agent. */
export function teamOfAgent(all: Record<string, View[]>, project: string, agent: string | null): TeamPane | null {
  const pane = agent === null ? null : paneOfAgent(agent);
  return pane === null ? null : teamOfPane(all[project] ?? [], pane);
}

/** A team agent's pane as its title names it: `game-ideas · scout`. */
export const teamPaneName = (t: TeamPane) => `${t.weave} · ${t.agent}`;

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
