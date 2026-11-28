// A team, as its screens show it, from the machine's view of it (remote.md
// §6 Teams): its head, what it puts in front of the person (NEEDS YOU), the
// picture of what starts its work, its lead and agents (TEAM), and its work
// (WORK). Nothing is decided again here: the states are the machine's. What
// the person changes before Save is turned into the file's new text, only
// the keys they changed; and New team's three steps. As Weft's desktop app.
import { type Json, edit } from './frontmatter';
import { clock } from './bar';
import { fill, w } from './words';

/** A team's view as the machine says it. */
export type View = Record<string, any>;

export type Standing = 'working' | 'waits' | 'stopped';
export type Tone = 'plain' | 'muted' | 'teal' | 'amber';

/** What a NEEDS YOU row offers. */
export type RowAct =
  | 'drop' | 'edit' | 'send'
  | 'eval' | 'seal'
  | 'read_plan' | 'change' | 'build'
  | 'see_change' | 'drop_proposal' | 'accept'
  | 'start_again' | 'dismiss' | 'open';

export interface Row {
  /** The staged step's or the card's id: what an act names. */
  id: string;
  title: string;
  about: string;
  /** The work it is about, by its root Ask. */
  item: string | null;
  /** The agent's pane it is about. */
  pane: number | null;
  /** The staged step's words, the proposal's diff, or the plan's file. */
  text: string;
  acts: RowAct[];
}

export interface Start {
  label: string;
  when: string;
  failed: boolean;
}

export interface Node {
  name: string;
  app: string;
  state: { said: string; tone: Tone } | null;
  expect: string;
  panes: number;
  lead: boolean;
}

/** It waits for the person, or something went wrong: drawn amber. */
export const waits = (n: Node) => n.state?.tone === 'amber';

export interface Work {
  item: string;
  title: string;
  agent: string;
  status: string;
  tone: Tone;
}

export interface Team {
  name: string;
  title: string;
  does: string;
  eachStep: boolean;
  running: boolean;
  standing: Standing;
  needs: number;
  rows: Row[];
  starts: Start[];
  lead: Node | null;
  agents: Node[];
  work: Work[];
}

const s = (v: unknown) => (typeof v === 'string' ? v : '');
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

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

/** A trigger's name: what it watches, or how often it speaks and what it says. */
export function triggerLabel(t: View): string {
  const every = when(s(t.every));
  if (typeof t.watch === 'string') return fill('team.watches', { watch: t.watch });
  if (typeof t.say === 'string') return fill('team.every_says', { when: every, say: t.say });
  return fill('team.every', { when: every });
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

/** How many things a team puts in front of the person: each staged step, and each card. */
export const needsYou = (view: View) => list(view.staged).length + list(view.cards).length;

/** Each team, of every open project, that puts something in front of the person, and how many. */
export const teamsAsking = (all: Record<string, View[]>) =>
  Object.entries(all).flatMap(([project, views]) =>
    views.map((v) => ({ project, weave: String(v.weave), n: needsYou(v) })).filter((t) => t.n > 0),
  );

/** The team its view says, its work named by `title` (an item's root Ask to
 * its work's title), at `now` (milliseconds). */
/** When a trigger comes next: in minutes within the hour, its time of day
 * within a day, else in days. `offset` is the distance from UTC. */
function nextTime(next: number, now: number, offset: number): string {
  const n = Math.floor((Math.max(next - now, 0) + 59_999) / 60_000);
  if (n < 60) return fill('team.next_in', { n: String(n) });
  if (n <= 1440) return fill('team.next_at', { time: clock(next + offset) });
  return fill('team.next_in_days', { n: String(Math.floor((n + 1439) / 1440)) });
}

export function teamOf(view: View, title: (item: string) => string | null, now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000): Team {
  const name = s(view.weave);
  const team: View = view.team ?? {};
  const running = view.running === true;
  const cards = list(view.cards);
  const leadGone = cards.some((c) => c.kind === 'lead_gone');
  const standing: Standing = !running ? 'stopped' : leadGone ? 'waits' : 'working';
  const titleOfItem = (item: string) => title(item) ?? item;
  const items: [string, View][] = Object.entries(view.items ?? {});
  const steps = items.flatMap(([, i]) => list(i.steps));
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

  const rows: Row[] = [];
  for (const st of list(view.staged)) {
    const text = s(st.text);
    const agent = s(st.agent);
    const item = typeof st.item === 'string' ? st.item : null;
    rows.push({
      id: s(st.id),
      title: (text.split('\n')[0] ?? '').trim(),
      about: item ? `${agent} · ${titleOfItem(item)}` : agent,
      item,
      pane: null,
      text,
      acts: ['drop', 'edit', 'send'],
    });
  }
  for (const c of cards) {
    const item = itemOf(c);
    const onItem = () => fill('team.on_item', { title: item ? titleOfItem(item) : '' });
    const pane = typeof c.pane === 'number' ? c.pane : null;
    let row: [string, string, string];
    switch (c.kind) {
      case 'ready':
        row = [fill('team.ready_title', { title: titleOfItem(s(c.item)) }), s(c.text), ''];
        break;
      case 'plan_ready':
        row = [fill('team.plan_title', { title: titleOfItem(s(c.item)) }), '', s(c.plan)];
        break;
      case 'proposal': {
        const diff = s(c.diff);
        // What the change adds, in its first line.
        const first = diff.split('\n').find((l) => l.startsWith('+') && !l.startsWith('+++'));
        row = [w('team.learn_title'), first ? first.slice(1).trim() : '', diff];
        break;
      }
      case 'lead_gone':
        row = [w('team.lead_gone'), w('team.lead_gone_about'), ''];
        break;
      case 'exited':
        row = [fill('team.stopped_twice', { agent: agentOf(c) }), onItem(), ''];
        break;
      case 'stalled':
        row = [fill('team.silent', { agent: agentOf(c), n: silent }), onItem(), ''];
        break;
      case 'watch_failed':
        row = [fill('team.watch_failed', { watch: s(c.watch) }), s(c.why), ''];
        break;
      // A step that may not have reached its agent: unproven, or another prompt arrived.
      default:
        row = [fill('team.unproven', { agent: agentOf(c) }), onItem(), ''];
    }
    const acts: RowAct[] =
      c.kind === 'ready' ? ['eval', 'seal']
      : c.kind === 'plan_ready' ? ['read_plan', 'change', 'build']
      : c.kind === 'proposal' ? ['see_change', 'drop_proposal', 'accept']
      : c.kind === 'lead_gone' ? ['start_again']
      : c.kind === 'watch_failed' ? ['dismiss']
      : pane !== null ? ['dismiss', 'open']
      : ['dismiss'];
    rows.push({ id: s(c.id), title: row[0], about: row[1], item, pane, text: row[2], acts });
  }

  // What starts the work: each trigger, then the person.
  const starts: Start[] = list(team.on).map((t) => {
    const failed = typeof t.watch === 'string' && cards.some((c) => c.kind === 'watch_failed' && c.watch === t.watch);
    const every = when(s(t.every));
    const said =
      failed ? `■ ${w('team.failed')}`
      : typeof t.next === 'number' && running ? nextTime(t.next, now, offset)
      : fill('team.every_short', { when: every });
    const label = typeof t.watch === 'string' ? fill('team.watches', { watch: t.watch }) : fill('team.every', { when: every });
    return { label, when: said, failed };
  });
  starts.push({ label: w('team.you'), when: w('act.ask'), failed: false });

  // Each agent's state, as the machine says it; a step that may not have reached one says so on it.
  const unproven = cards.filter((c) => c.kind === 'unproven' || c.kind === 'not_the_ask').map(agentOf);
  const node = (a: View): Node => {
    const name = s(a.name);
    const panes = list(a.panes).length;
    const amber = (said: string) => ({ said: `■ ${said}`, tone: 'amber' as Tone });
    const state =
      !running ? null
      : unproven.includes(name) ? amber(w('team.may_not_have'))
      : a.state === 'working' && panes > 1 ? { said: `● ${fill('team.n_working', { n: String(panes) })}`, tone: 'teal' as Tone }
      : a.state === 'working' ? { said: `● ${w('team.working')}`, tone: 'teal' as Tone }
      : a.state === 'waits_for_you' ? amber(w('team.waits'))
      : a.state === 'stopped_twice' ? amber(w('team.stopped_twice_state'))
      : a.state === 'silent' ? amber(fill('team.no_news', { n: silent }))
      : a.state === 'stopped' ? amber(w('team.stopped'))
      : { said: `○ ${w('team.idle')}`, tone: 'muted' as Tone };
    return { name, app: s(a.execution?.title), state, expect: s(a.output?.expect), panes, lead: a.role === 'lead' };
  };
  const all = list(view.agents);
  const leadView = all.find((a) => a.role === 'lead');

  // The work not yet sealed, newest first.
  const work: Work[] = [];
  for (const [id, i] of items) {
    if (i.state === 'sealed') continue;
    const last = list(i.steps).at(-1);
    const agent = last ? s(last.agent) : '';
    const asksYou = cards.some((c) => c.item === id && ['plan_ready', 'exited', 'stalled'].includes(c.kind));
    const [status, tone, done]: [string, Tone, boolean] =
      i.state === 'ready' ? [w('team.done'), 'teal', true]
      : i.state === 'stopped' || asksYou ? [w('team.needs_you'), 'amber', false]
      : [w('team.working'), 'muted', false];
    work.unshift({ item: id, title: titleOfItem(id), agent: done ? `${agent} ✓` : agent, status, tone });
  }

  return {
    name,
    title: titleOf(name),
    does: s(team.does),
    eachStep: team.you_decide !== 'within_limits',
    running,
    standing,
    needs: needsYou(view),
    rows,
    starts,
    lead: leadView ? node(leadView) : null,
    agents: all.filter((a) => a.role !== 'lead').map(node),
    work,
  };
}

/** The head's line: what the team does, and how the person decides. */
export const headOf = (t: Team) => fill(t.eachStep ? 'team.head_each_step' : 'team.head_within', { does: t.does });

/** The agents a check found wrong, by their file, each saying what it cannot do. */
export function marked(t: Team, problems: View[]): Team {
  const keys: Record<string, string> = { skills: 'team.problem.skills', mcp: 'team.problem.mcp', tools: 'team.problem.tools', repos: 'team.problem.repos', harness: 'team.problem.harness', ready: 'team.problem.harness', route: 'team.problem.harness' };
  const said = new Map<string, string>();
  for (const p of problems) {
    const m = /^agents\/(.+)\.md$/.exec(s(p.file));
    if (m) said.set(m[1], w(keys[s(p.check)] ?? 'team.problem.other'));
  }
  const mark = (n: Node): Node => (said.has(n.name) ? { ...n, state: { said: `■ ${said.get(n.name)}`, tone: 'amber' } } : n);
  return { ...t, lead: t.lead && mark(t.lead), agents: t.agents.map(mark) };
}

/** The tree's row of a team: its shape, and what it says at its end. */
export function teamRow(view: View): { shape: string; tone: Tone; said: string; saidTone: Tone } {
  const t = teamOf(view, () => null, 0);
  const [shape, tone]: [string, Tone] = t.standing === 'working' ? ['●', 'teal'] : t.standing === 'waits' ? ['■', 'amber'] : ['○', 'muted'];
  if (t.needs > 0) return { shape, tone, said: `■ ${t.needs}`, saidTone: 'amber' };
  return { shape, tone, said: w(t.running ? 'team.working' : 'team.stopped'), saidTone: 'muted' };
}

/** The pane of the step that wrote a plan card's plan, else of its item's latest step. */
export function planPane(view: View, id: string): number | null {
  const card = list(view.cards).find((c) => c.id === id);
  if (!card || typeof card.item !== 'string') return null;
  const steps = list(view.items?.[card.item]?.steps);
  const step = steps.find((st) => st.ask === card.step) ?? steps.at(-1);
  return typeof step?.pane === 'number' ? step.pane : null;
}

/** A file of the team as it was read: its path in the folder, its text, and the hash a Save names. */
export interface Read {
  file: string;
  text: string;
  base: string | null;
}

export function readOf(view: View, file: string): Read | null {
  const f = list(view.files).find((x) => x.file === file);
  if (!f || typeof f.text !== 'string') return null;
  return { file, text: f.text, base: typeof f.hash === 'string' ? f.hash : null };
}

const opt = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
const names = (v: unknown) => list(v).map((x) => (typeof x === 'string' ? x : s(x?.name))).filter((x) => x !== '');

/** A trigger as the folder writes it, without what the machine adds. */
function trigger(t: View): View {
  const out: View = {};
  for (const k of ['watch', 'every', 'say']) if (t[k] != null) out[k] = t[k];
  return out;
}

export interface TeamSettings {
  eachStep: boolean;
  on: View[];
  harness: string | null;
  model: string | null;
  effort: string | null;
  startsWork: boolean;
  atOnce: number;
  stepsPerItem: number;
  silentAfter: string;
}

/** Team settings before Save: as they read, and as the person has them. */
export interface TeamDraft {
  read: Read;
  does: string;
  then: TeamSettings;
  now: TeamSettings;
}

export function teamDraft(view: View): TeamDraft | null {
  const t = view.team;
  const read = readOf(view, 'team.md');
  if (!t || !read) return null;
  const l = t.limits ?? {};
  const then: TeamSettings = {
    eachStep: t.you_decide !== 'within_limits',
    on: list(t.on).map(trigger),
    harness: opt(t.defaults?.harness),
    model: opt(t.defaults?.model),
    effort: opt(t.defaults?.effort),
    startsWork: t.starts_work === true,
    atOnce: typeof l.agents_at_once === 'number' ? l.agents_at_once : 2,
    stepsPerItem: typeof l.steps_per_item === 'number' ? l.steps_per_item : 4,
    silentAfter: s(l.silent_after) || '10m',
  };
  return { read, does: s(t.does), then, now: structuredClone(then) };
}

type Sets = [string, Json | undefined][];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What changed, as the keys of `team.md` to set or take out. */
export function teamSets(d: TeamDraft, does: string): Sets {
  const { now, then } = d;
  const sets: Sets = [];
  if (does.trim() !== d.does) sets.push(['does', does.trim()]);
  if (now.eachStep !== then.eachStep) sets.push(['you_decide', now.eachStep ? 'each_step' : 'within_limits']);
  if (now.startsWork !== then.startsWork) sets.push(['starts_work', now.startsWork]);
  if (!same(now.on, then.on)) sets.push(['on', now.on.length ? (now.on as Json) : undefined]);
  for (const [key, n, t] of [['defaults.harness', now.harness, then.harness], ['defaults.model', now.model, then.model], ['defaults.effort', now.effort, then.effort]] as const) {
    if (n !== t) sets.push([key, n ?? undefined]);
  }
  if (now.atOnce !== then.atOnce) sets.push(['limits.agents_at_once', now.atOnce]);
  if (now.stepsPerItem !== then.stepsPerItem) sets.push(['limits.steps_per_item', now.stepsPerItem]);
  if (now.silentAfter !== then.silentAfter) sets.push(['limits.silent_after', now.silentAfter]);
  return sets;
}

/** `team.md` as Save writes it; null when it would not read. */
export const teamText = (d: TeamDraft, does: string) => edit(d.read.text, teamSets(d, does));

export interface AgentSettings {
  skills: string[];
  tools: string[];
  mcp: string[];
  harness: string;
  needsMe: boolean;
  model: string | null;
  effort: string | null;
  route: string | null;
  repos: string[];
}

/** An agent before Save: as it read, and as the person has it. */
export interface AgentDraft {
  read: Read;
  name: string;
  lead: boolean;
  does: string;
  expect: string;
  body: string;
  then: AgentSettings;
  now: AgentSettings;
}

export function agentDraft(view: View, agent: string): AgentDraft | null {
  const a = list(view.agents).find((x) => x.name === agent);
  const read = a && typeof a.file === 'string' ? readOf(view, a.file) : null;
  if (!a || !read) return null;
  const e = a.execution ?? {};
  const then: AgentSettings = {
    skills: names(a.input?.skills),
    tools: names(a.input?.tools),
    mcp: names(a.input?.mcp),
    harness: s(e.harness),
    needsMe: e.needs_me === true,
    model: opt(e.model),
    effort: opt(e.effort),
    route: opt(e.route),
    repos: names(e.repos),
  };
  return { read, name: agent, lead: a.role === 'lead', does: s(a.does), expect: s(a.output?.expect), body: s(a.body).trim(), then, now: structuredClone(then) };
}

/** What changed, as the keys of the agent's file to set or take out; never the team's defaults. */
export function agentSets(d: AgentDraft, does: string, expect: string): Sets {
  const { now, then } = d;
  const sets: Sets = [];
  if (does.trim() !== d.does) sets.push(['does', does.trim()]);
  if (expect.trim() !== d.expect) sets.push(['output.expect', expect.trim()]);
  for (const [key, n, t] of [['input.skills', now.skills, then.skills], ['input.tools', now.tools, then.tools], ['input.mcp', now.mcp, then.mcp]] as const) {
    if (!same(n, t)) sets.push([key, [...n]]);
  }
  if (now.harness !== then.harness) sets.push(['execution.harness', now.harness]);
  for (const [key, n, t] of [['execution.model', now.model, then.model], ['execution.effort', now.effort, then.effort], ['execution.route', now.route, then.route]] as const) {
    if (n !== t) sets.push([key, n ?? undefined]);
  }
  if (now.needsMe !== then.needsMe) sets.push(['execution.needs_me', now.needsMe]);
  if (!same(now.repos, then.repos)) sets.push(['execution.repos', [...now.repos]]);
  return sets;
}

/** The agent's file as Save writes it; its prompt only when it changed. */
export function agentText(d: AgentDraft, does: string, prompt: string, expect: string): string | null {
  return edit(d.read.text, agentSets(d, does, expect), prompt.trim() !== d.body ? prompt : null);
}

/** Why a Save wrote nothing: the file changed since it was read (Save goes
 * onto its text now, kept as the new read), the folder would not read, or
 * anything else the machine said. */
export type Refused = { kind: 'stale'; text: string } | { kind: 'check'; problems: View[] } | { kind: 'other'; why: string };

/** A Save's answer: saved, or why not, with the read the next Save goes onto. */
export function saveAnswered(answer: View, read: Read): { saved: true } | { saved: false; refused: Refused; read: Read } {
  if (answer.saved === true) return { saved: true };
  if (answer.refused === 'stale') {
    const text = s(answer.text);
    return { saved: false, refused: { kind: 'stale', text }, read: { file: read.file, text, base: typeof answer.hash === 'string' ? answer.hash : null } };
  }
  if (answer.refused === 'check') return { saved: false, refused: { kind: 'check', problems: list(answer.problems) }, read };
  return { saved: false, refused: { kind: 'other', why: s(answer.why) }, read };
}

/** A problem a check found, as one line: where, what, and its fix. */
export function problemLine(p: View): string {
  const at = typeof p.line === 'number' ? `${s(p.file)}:${p.line}` : s(p.file);
  return `${at} ${s(p.why)} — ${s(p.fix)}`;
}

/** The save verb for a file of a team, over the text read. */
export const saveVerb = (name: string, read: Read, text: string) => ({ verb: 'save', name, file: read.file, text, base: read.base });

const SMALL = new Set(['a', 'an', 'and', 'the', 'to', 'of', 'on', 'in', 'for', 'my', 'our', 'me', 'i', 'it', 'each', 'every']);

/** A new team's name, from its template or the person's words: lowercase
 * words and `-`, and not one the project has. */
export function newName(words: string, template: string | null, taken: string[]): string {
  let base: string;
  if (template && template !== 'self') base = template.split('-').at(-1) ?? template;
  else {
    const picked = words.split(/[^A-Za-z0-9]/).map((x) => x.toLowerCase()).filter((x) => x && !SMALL.has(x)).slice(0, 2);
    base = picked.length ? picked.join('-') : 'team';
  }
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base}-${n}`;
  return name;
}

/** The templates New team offers: the machine's, then a team of one agent. */
export const templatesOf = (said: string[] | undefined) => [...(said ?? []).filter((t) => t !== 'self'), 'self'];

/** A template's words: its own, else its name. */
export function templateWords(t: string): [string, string] {
  const key = `team.template.${t}`;
  const title = w(key);
  const what = w(`${key}.what`);
  return [title === key ? titleOf(t) : title, what === `${key}.what` ? '' : what];
}

/** Where New team is. */
export interface NewTeam {
  step: 1 | 2 | 3;
  /** The template picked; `self` for one agent; none: the person's words. */
  template: string | null;
  /** The team's name, once its folder is written. */
  name: string | null;
  /** What the last check found, once it answered. */
  problems: View[] | null;
  /** The trial round: started (null), then its answer. */
  trial: { ok: true; answer: View | null } | { ok: false; why: string } | undefined;
  eachStep: boolean;
  /** The person's own agent that writes the team. */
  writer: string | null;
  /** Why the last step did not go. */
  failed: string | null;
}

export const newTeam = (): NewTeam => ({ step: 1, template: null, name: null, problems: null, trial: undefined, eachStep: true, writer: null, failed: null });

/** The verb that writes a new team's folder, ① with a template, else for one agent. */
export function newVerb(name: string, template: string | null) {
  const own = template === null || template === 'self';
  return { verb: 'new', name, ...(own ? { self: true } : { template }), write: true };
}

/** `team.md` with the person's words as the team's need, its body; null when nothing to write. */
export function needText(view: View | undefined, words: string): { read: Read; text: string } | null {
  const read = view ? readOf(view, 'team.md') : null;
  if (!read || !words.trim()) return null;
  const text = edit(read.text, [], words);
  return text === null ? null : { read, text };
}

/** ③ Start: how the person decides is written first when it changed, then the team starts. */
export function startVerb(n: NewTeam, view: View | undefined): Record<string, unknown> | null {
  if (!n.name) return null;
  const thenEach = !view || view.team?.you_decide !== 'within_limits';
  const read = view ? readOf(view, 'team.md') : null;
  if (read && thenEach !== n.eachStep) {
    const text = edit(read.text, [['you_decide', n.eachStep ? 'each_step' : 'within_limits']]);
    if (text === null) return null;
    return saveVerb(n.name, read, text);
  }
  return { verb: 'start', name: n.name };
}

/** A check answered: its problems, and whether the trial round starts now: once, from ②, on a clean check. */
export function checked(n: NewTeam, answer: View): { next: NewTeam; trial: boolean } {
  const next = { ...n, problems: list(answer.problems) };
  const trial = answer.ok === true && n.step >= 2 && n.trial === undefined;
  if (trial) next.trial = { ok: true, answer: null };
  return { next, trial };
}

/** The words typed into the person's own agent that writes the team. */
export const sayPrompt = (name: string, words: string) => fill('team.say_prompt', { skill: 'weave', folder: `.fab7/weaves/${name}`, words });

/** The harness that writes the team: its lead's when the project starts it, else the project's first. */
export function writerHarness(view: View | undefined, starts: string[]): string | null {
  const agents = list(view?.agents);
  const lead = agents.find((a) => a.role === 'lead') ?? agents[0];
  const h = s(lead?.execution?.harness);
  return starts.includes(h) ? h : (starts[0] ?? null);
}

/** The agent a pane of a project is: its id is the project's key and the pane. */
export function agentOfPane(agents: { agent: string; project: string }[], project: string, pane: number): string | null {
  return agents.find((a) => a.project === project && a.agent.endsWith(`-${pane}`))?.agent ?? null;
}

/** One agent's line in the trial round: how its step stands, and what it said. */
export interface TrialRow {
  agent: string;
  mark: '✓' | '■' | '●' | '○';
  tone: Tone;
  said: string;
}

/** The trial round as it stands: each agent other than the lead, by its trial
 * step (its reply's first line once it replied, else the state word), or its
 * trial step still staged. */
export function trialRows(view: View | undefined): TrialRow[] {
  if (!view) return [];
  const steps = Object.values(view.items ?? {}).flatMap((i: any) => list(i.steps));
  const rows: TrialRow[] = [];
  for (const a of list(view.agents)) {
    if (a.role === 'lead') continue;
    const name = s(a.name);
    const step = steps.filter((st) => st.agent === name && st.why === 'test').at(-1);
    const staged = list(view.staged).find((st) => st.agent === name && st.why === 'test');
    if (step) {
      const reply = s(step.reply).trim() || undefined;
      if (reply !== undefined && step.state !== 'unproven' && step.state !== 'not_the_ask') rows.push({ agent: name, mark: '✓', tone: 'teal', said: reply });
      else if (step.state === 'reported') rows.push({ agent: name, mark: '✓', tone: 'teal', said: reply ?? w('team.done') });
      else if (step.state === 'unproven' || step.state === 'not_the_ask') rows.push({ agent: name, mark: '■', tone: 'amber', said: reply ?? w('team.may_not_have') });
      else rows.push({ agent: name, mark: '●', tone: 'teal', said: reply ?? w('team.working') });
    } else if (staged) rows.push({ agent: name, mark: '○', tone: 'muted', said: w('team.waits') });
  }
  return rows;
}

/** The team's picture in ②: each agent a check or its trial step found wrong, amber. */
export function trialMarked(t: Team, problems: View[], rows: TrialRow[]): Team {
  const m = marked(t, problems);
  const failed = new Set(rows.filter((r) => r.mark === '■').map((r) => r.agent));
  const mark = (n: Node): Node => (failed.has(n.name) && !waits(n) ? { ...n, state: { said: `■ ${w('team.in_trial')}`, tone: 'amber' } } : n);
  return { ...m, agents: m.agents.map(mark) };
}

/** The trial steps a `test` staged, to send as the person's Send: by its answer, else as the view holds them. */
export function trialStaged(answer: View | null, view: View | undefined): string[] {
  const said = list(answer?.staged).map((x) => (typeof x === 'string' ? x : s(x?.id))).filter(Boolean);
  if (said.length) return said;
  return list(view?.staged).filter((x) => x.why === 'test').map((x) => s(x.id)).filter(Boolean);
}

/** Where New team opens: ① for a new team, ② on a team the person changes with their agent. */
export const newTeamOn = (weave: string | undefined): NewTeam => (weave ? { ...newTeam(), step: 2, name: weave } : newTeam());
