// One agent's session as the machine tells it: how it runs, what it asks,
// what is on its way to it; and how what it asks is answered, one thing at a
// time: choose or write, then Proceed.
import { clockHere } from './bar';
import type { Stepped } from './steps';
import type { EvalLine } from './evalline';
import { fill, w } from './words';

/** A name the agent's app gives, and what it calls it by. */
export interface Named { id: string; name: string }
export interface Option { label: string; about: string }
export interface Question { text: string; options: Option[]; many: boolean }
/** Something the session waits for the person to answer: questions, or leave to use a tool. */
export interface Ask {
  id: number;
  /** The subagent that asks, when not the agent itself. */
  child: string | null;
  questions?: Question[];
  tool?: string;
  input?: unknown;
  /** The command it would run, when it would run one. */
  command?: string | null;
  /** Where it would run it, when not in the session's folder. */
  folder?: string;
  /** What else a yes to the command allows. */
  also?: Record<string, unknown>;
  for_session?: boolean;
}
export interface Message { id: string; text: string; at: number; state: 'waiting' | 'handed' | 'not_sent' | 'unconfirmed'; team: boolean; sent?: Stepped }
/** What its turn does, by its app's own events: none while the app says nothing more. `since`, in milliseconds. */
export type Doing =
  | { kind: 'thinking'; since: number }
  | { kind: 'writing'; since: number }
  /** A tool runs: its name, and the first line of what it was given. */
  | { kind: 'tool'; tool: string; arg: string; since: number };

/** What runs in a session without needing its turn: a subagent, a command left running, a wake that is set. */
export interface Running { id: string; kind: 'agent' | 'command' | 'wake'; name: string; since: number; at?: number }

export interface AgentSession {
  pane: number;
  harness: string;
  folder: string;
  session: string | null;
  runs: 'untrusted' | 'starting' | 'headless' | 'opening' | 'terminal' | 'ended' | 'closed';
  /** A turn runs; null where that is not known. */
  turn: boolean | null;
  /** What runs in it beside its turn. */
  running?: Running[];
  asks: Ask[];
  /** The model in effect: an id of `models`, or a name not among them. */
  model: string;
  models: Named[];
  effort: string | null;
  efforts: Named[];
  signed_out: boolean;
  hooks_to_review: number;
  /** The project's MCP servers with no answer yet: it runs without them. */
  servers_to_review: number;
  error: string | null;
  /** When its process ended with its turn unfinished. */
  stopped: number | null;
  judge: string | null;
  /** What an Eval of it is of. */
  unit: string | null;
  eval: EvalLine | null;
  sending: Message[];
  /** Back with the person: not sent, or with no sign that it arrived. */
  inbox: Message[];
  /** What its turn does now. */
  doing?: Doing | null;
}

/** A session, how a list says it stands, and what it asks of the person, as the machine says them. */
export interface Told {
  session: AgentSession;
  stands: { mark: 'works' | 'needs' | 'idle' | 'ended' | 'unknown'; said: string };
  asks_for: string | null;
  /** What it asks, as the bell says it: `Run cargo publish?`. */
  question?: string | null;
  /** The Evals done of it, in their order: when, and what each found. */
  evals: { id: string; at: number; found: string }[];
}

/** Whether it runs, or stands at its app's question about the folder. */
export const isHere = (s: AgentSession) => s.runs !== 'ended' && s.runs !== 'closed';

/** What its app asks about in its own terminal, as a list says it. Its session goes on without an answer, so a turn
 * that runs comes first. */
function reviews(s: AgentSession): string | null {
  if (s.turn === true) return null;
  if (s.hooks_to_review > 0) return 'session.hooks';
  return s.servers_to_review > 0 ? 'session.servers' : null;
}

/** Whether only the person can help it on. */
export function needsYou(s: AgentSession): boolean {
  const asks = s.signed_out || reviews(s) !== null || s.asks.length > 0;
  return s.runs === 'untrusted' || (isHere(s) && asks);
}

const firstLine = (text: string) => text.split('\n')[0] ?? '';

/** What only the person can help it on with, as a list says it after its name: `asks to run cargo publish`. */
export function asksFor(s: AgentSession): string | null {
  if (!needsYou(s)) return null;
  if (s.runs === 'untrusted') return w('session.asks_folder');
  if (s.signed_out) return w('session.signed_out');
  const ask = s.asks[0];
  if (!ask) return w(reviews(s) ?? 'session.asks_question');
  if (ask.questions) return ask.questions[0] ? fill('session.asks_this', { question: ask.questions[0].text }) : w('session.asks_question');
  return ask.command ? fill('session.asks_run', { command: firstLine(ask.command) }) : fill('session.asks_use', { tool: ask.tool ?? '' });
}

/** What still runs in it with no turn, and whether that is one thing: `cargo test still runs`. */
export function stillOf(s: AgentSession): { said: string; one: boolean } | null {
  const all = s.running ?? [];
  const [r] = all;
  if (!r) return null;
  if (all.length > 1) return { said: fill('session.still_run', { n: String(all.length) }), one: false };
  const line = Array.from(firstLine(r.name.trim()));
  const name = line.length > 60 ? `${line.slice(0, 60).join('').trimEnd()}…` : line.join('');
  if (r.kind === 'wake' && r.at) return { said: fill('session.still_wakes', { time: clockHere(r.at) }), one: true };
  return { said: name ? fill('session.still_runs', { name }) : w(r.kind === 'agent' ? 'session.still_agent' : 'session.still_command'), one: true };
}

/** The line under its last message while it starts, works or asks: its mark, its words, what a tool was given (shown
 * as code), and since when, for the seconds beside it. `tool` is the name in its words, drawn apart. */
export interface Now { mark: 'works' | 'needs'; said: string; tool: string | null; code: string | null; since: number | null }

/** Its line now; none while it neither starts, works nor asks. `name` is what the person calls its app. */
export function nowOf(s: AgentSession, name: string): Now | null {
  const line = (mark: Now['mark'], said: string, more: Partial<Now> = {}): Now => ({ mark, said, tool: null, code: null, since: null, ...more });
  if (s.runs === 'starting') return line('works', fill('session.now_starting', { app: name }));
  const ask = s.asks[0];
  if (ask && !ask.questions && ask.command && needsYou(s)) {
    const tool = ask.tool ?? '';
    return line('needs', fill('session.now_asks_run', { tool }), { tool, code: firstLine(ask.command) });
  }
  if (needsYou(s)) {
    const said = asksFor(s);
    return said === null ? null : line('needs', said.charAt(0).toUpperCase() + said.slice(1));
  }
  if (s.runs !== 'headless' || (s.turn !== true && !s.running?.some((r) => r.kind === 'agent'))) return null;
  const d = s.doing ?? null;
  switch (d?.kind) {
    case 'thinking':
      return line('works', w('session.now_thinking'), { since: d.since });
    case 'writing':
      return line('works', w('session.now_writing'));
    case 'tool':
      return line('works', fill('session.now_running', { tool: d.tool }), { tool: d.tool, code: d.arg || null, since: d.since });
    default:
      return line('works', w('session.now_working'));
  }
}

/** How long it has been at it, as its line says it: whole seconds, from 3 s on; nothing before. */
export function lasted(since: number | null, now: number): string | null {
  if (since === null) return null;
  const n = Math.floor((now - since) / 1000);
  return n >= 3 ? `${n} s` : null;
}

/** Whether it takes messages: its foot has its Eval line and its message field. */
export const takes = (s: AgentSession) => (s.runs === 'starting' || s.runs === 'headless') && !s.signed_out;

/** What stops the session until the person acts. */
export type Need = { is: 'trust' } | { is: 'signed_out' } | { is: 'hooks' | 'servers'; n: number } | { is: 'ask'; id: number };

export function needOf(s: AgentSession): Need | null {
  if (!isHere(s) || s.runs === 'opening' || s.runs === 'terminal') return null;
  if (s.runs === 'untrusted') return { is: 'trust' };
  if (s.signed_out) return { is: 'signed_out' };
  // Put away, what its app asks in its own terminal must not hide a request.
  if (s.asks.length) return { is: 'ask', id: s.asks[0].id };
  if (s.hooks_to_review > 0) return { is: 'hooks', n: s.hooks_to_review };
  return s.servers_to_review > 0 ? { is: 'servers', n: s.servers_to_review } : null;
}

/** One thing to choose: its options, whether many may be picked, and what its own field asks for. */
export interface Choose { text: string | null; options: Option[]; many: boolean; own: string }

export function chooses(ask: Ask, harness: string): Choose[] {
  if (ask.questions) {
    const several = ask.questions.length > 1;
    return ask.questions.map((q) => ({ text: several ? q.text : null, options: q.options, many: q.many, own: w('request.own') }));
  }
  const more = !!ask.folder || Object.keys(ask.also ?? {}).length > 0;
  const say = (key: string) => (!ask.command ? w('request.once_tool') : more ? w(`${key}_all`) : fill(key, { command: ask.command }));
  const labels = [say('request.once'), ...(ask.command && ask.for_session ? [say('request.session')] : []), w('request.deny')];
  return [{ text: null, options: labels.map((label) => ({ label, about: '' })), many: false, own: fill('request.instead', { harness }) }];
}

/** What the person has chosen of a request so far. */
export interface Answering {
  need: Need;
  /** Of each thing to choose, the options picked and the words written. */
  picked: number[][];
  own: string[];
  /** Put away: the agent still waits. */
  closed: boolean;
}

const askOf = (s: AgentSession, need: Need) => (need.is === 'ask' ? s.asks.find((a) => a.id === need.id) : undefined);

export function answeringOf(s: AgentSession): Answering | null {
  const need = needOf(s);
  if (!need) return null;
  const ask = askOf(s, need);
  const parts = ask ? chooses(ask, s.harness).length : 0;
  return { need, picked: Array.from({ length: parts }, () => []), own: Array.from({ length: parts }, () => ''), closed: false };
}

const put = <T>(all: T[], at: number, one: T) => all.map((x, n) => (n === at ? one : x));

export function choose(a: Answering, part: number, option: number, many: boolean): Answering {
  const was = a.picked[part];
  const now = !many ? [option] : was.includes(option) ? was.filter((o) => o !== option) : [...was, option];
  return { ...a, picked: put(a.picked, part, now) };
}

/** Words written stand in place of the option picked. */
export function write(a: Answering, part: number, text: string, many: boolean): Answering {
  return { ...a, own: put(a.own, part, text), picked: !many && text.trim() ? put(a.picked, part, []) : a.picked };
}

export interface AnswerVerb extends Record<string, unknown> { verb: 'answer'; ask: number; allow: boolean; for_session: boolean; picked: string[][] }

/** What Proceed sends: the answer, then words for the agent of their own; null until every part is chosen. */
export function answerOf(a: Answering, s: AgentSession): { verb: AnswerVerb; words: string | null } | null {
  const ask = askOf(s, a.need);
  if (!ask) return null;
  const parts = chooses(ask, s.harness);
  const verb = { verb: 'answer' as const, ask: ask.id, allow: true, for_session: false, picked: [] as string[][] };
  if (!ask.questions) {
    const last = parts[0].options.length - 1;
    const picked = a.picked[0][0];
    const words = picked === undefined || picked === last ? a.own[0].trim() : '';
    if (picked === undefined && !words) return null;
    const allow = picked !== undefined && picked < last;
    return { verb: { ...verb, allow, for_session: allow && picked === 1 }, words: words || null };
  }
  const picked = parts.map((part, at) => {
    const own = part.many || a.picked[at].length === 0 ? a.own[at].trim() : '';
    return [...a.picked[at].map((o) => part.options[o].label), ...(own ? [own] : [])];
  });
  return picked.every((p) => p.length > 0) ? { verb: { ...verb, picked }, words: null } : null;
}

/** What the conversation keeps of a permission answered. */
export function keptOf(s: AgentSession, verb: AnswerVerb, at: string): string | null {
  const ask = s.asks.find((a) => a.id === verb.ask);
  if (!ask || ask.questions) return null;
  const key = !verb.allow ? 'request.denied' : verb.for_session ? 'request.allowed_session' : 'request.allowed_once';
  return fill(key, { command: ask.command ?? ask.tool ?? '', at });
}

/** The messages its agent has taken since it was last told: shown until its conversation has them. */
export function landed(was: AgentSession, now: AgentSession): Message[] {
  if (!isHere(now)) return [];
  const still = new Set([...now.sending, ...now.inbox].map((m) => m.id));
  return was.sending.filter((m) => !still.has(m.id));
}

/** What a tool was given: the words of it, without the braces. */
export function inputSaid(input: unknown): string {
  const said = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
  if (!input || typeof input !== 'object' || Array.isArray(input)) return said(input ?? '');
  return Object.entries(input).map(([k, v]) => `${k}: ${said(v)}`).join('\n');
}
