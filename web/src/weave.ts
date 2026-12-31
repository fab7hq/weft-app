// A team, as its screens show it, from the machine's view of it:
// its head, what it asks of the person, its rows (the lead, each step, its
// coach, and the lines between them, as the machine lays them out), what
// starts it, and its work (WORK).
// Nothing is decided again here: the states and the rows are the machine's.
// As Weft's desktop app.
import { clock, dayOf, dayTime } from './bar';
import { type Tone, type View, capital, coachState, firstLine, list, num, s, titleOf, withEffort } from './teamread';
import { atTime, lasted, minutes, nextTime, when } from './teamtime';
import type { Card, Item, Mark, Run } from './teamview';
import { type Work, atWorkSince, givenOf, stageOf } from './teamwork';
import { fill, w } from './words';

/** How a team stands: `held` once a step failed, until Resume; `stopping` once Stop was pressed, until its last turns end. */
export type Standing = 'working' | 'ready' | 'waits' | 'held' | 'stopping' | 'stopped';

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

/** What a team puts in front of the person and they have not read: each staged step, and each card but a proposal;
 * nothing of a test round. */
// An agent app that asks its person is counted as its agent, where it waits.
export const needsYou = (view: View) =>
  view.trial === true ? 0
  : list(view.staged).filter((st) => st?.read !== true).length
    + list(view.cards).filter((c) => c?.kind !== 'proposal' && c?.kind !== 'asks_you' && c?.read !== true).length;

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

/** The runs that go on, as the machine says how each stands. */
const RUNS = ['needs_you', 'pending', 'working'];

/** Whether a running team itself is at work: work open or worked on, or an agent of it in a turn. Its coach and its
 * test round work beside it. */
export function atWork(view: View): boolean {
  const open = Object.values(view.items ?? {}).some((i) => (i?.state === 'open' || i?.state === 'working') && (view.trial === true || i.trial !== true));
  return open || list(view.agents).some((a) => a?.state === 'working' && a.role !== 'coach');
}

/** The team its view says, a work of an older team named by `title`, at `now` (milliseconds); `asks`, what the agent
 * in a pane asks of the person: `asks to run git push`. */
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
      // The coach failed twice in a row, Git did not let it start, or two Undos turned it off on its own: its screen.
      case 'coach_failed':
      case 'coach_held':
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
