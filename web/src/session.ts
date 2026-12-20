// One agent's session as the machine tells it: how it runs, what it asks,
// what is on its way to it; and how what it asks is answered, one thing at a
// time: choose or write, then Proceed.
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
export interface Message { id: string; text: string; at: number; state: 'waiting' | 'handed' | 'not_sent' | 'unconfirmed'; team: boolean }

export interface AgentSession {
  pane: number;
  harness: string;
  folder: string;
  session: string | null;
  runs: 'untrusted' | 'starting' | 'headless' | 'opening' | 'terminal' | 'ended' | 'closed';
  /** A turn runs; null where that is not known. */
  turn: boolean | null;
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
}

/** A session, how a list says it stands, and what it asks of the person, as the machine says them. */
export interface Told {
  session: AgentSession;
  stands: { mark: 'works' | 'needs' | 'idle' | 'ended' | 'unknown'; said: string };
  asks_for: string | null;
  /** The Evals done of it, in their order: when, and what each found. */
  evals: { id: string; at: number; found: string }[];
}

/** Whether it runs, or stands at its app's question about the folder. */
export const isHere = (s: AgentSession) => s.runs !== 'ended' && s.runs !== 'closed';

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
