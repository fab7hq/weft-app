// A fake machine: speaks the remote protocol, as
// `weft remote` does, answers each read from its sample a page at a time,
// records every message, and lets a test drop, refuse and hang connections,
// change its epoch and version, wait on an update, and send what the machine
// would.
import type { StepSet } from '../web/src/steps';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Told } from '../web/src/session';
import type { Pack, View as Voice } from '../web/src/voice';

// A test-only certificate: a machine is reached over wss:// as through its
// tunnel, and WebKit refuses ws:// from an https:// page. Playwright ignores
// that it is self-signed.
const TLS = {
  key: readFileSync(new URL('./fixtures/fake-machine.key', import.meta.url)),
  cert: readFileSync(new URL('./fixtures/fake-machine.crt', import.meta.url)),
};

export interface Agent {
  agent: string;
  project: string;
  harness: string;
  title: string;
  turn: 'ready' | 'working' | 'waiting' | 'ended';
  running: boolean;
  since: number;
  /** The Eval it judges, for a judge the machine started. */
  judge?: string;
}

/** A session, as AGENTS lists it. */
export interface Session {
  session: string;
  harness: string;
  state: 'running' | 'ended' | 'quiet';
  turn: 'ready' | 'working' | 'waiting' | 'turn_ended' | null;
  title: string | null;
  started: number;
  at: number;
  resumable: boolean;
  asks: number;
  agent: string | null;
}

/** An Eval's report, as counts. */
export interface Report { faults: number; cannot_settle: number; declared: number; against_decisions: number }

/** A report for a sample: nothing found, one found, or one that could not be settled. */
export type Found = 'nothing' | 'found' | 'unsettled';
export function reportOf(f: Found): Report {
  return { faults: f === 'found' ? 1 : 0, cannot_settle: f === 'unsettled' ? 1 : 0, declared: 0, against_decisions: 0 };
}

/** Where a unit of work stands. */
export type Status =
  | { state: 'asking' }
  | { state: 'asked' }
  | { state: 'judging' }
  | { state: 'evaluated'; report: Report }
  | { state: 'sealed'; decision: string };

/** What a project still needs before RingFrame is set up in it; null where nothing could say. */
export interface Needs {
  ringframe: boolean;
  git: boolean | null;
  commit: boolean | null;
}

/** One project of the tree. */
export interface Project {
  project: string;
  open: number;
  needs: number;
  /** Null, or left out, when RingFrame is set up there. */
  setup?: Needs | null;
  /** Agents started here from now on run in turbo mode. */
  turbo?: boolean;
  /** When weftd reopened it after ending uncleanly, until someone acts in it. */
  reopened?: number | null;
  agents: { running: number; ended: number; rows: Session[]; earlier: number };
}

/** A harness a project can start. */
export interface Start {
  project: string;
  harness: string;
  title: string;
}

/** An Ask of earlier work. */
export interface Ask {
  unit: string;
  title: string;
  harness: string;
}

/** The reads' payloads, as `read` answers them. */
export interface Detail {
  unit: string;
  title: string;
  harness: string;
  ask: { state: 'DONE' | 'ASKING'; aside: string; lines: string[] };
  session: Earlier | null;
}
export interface SealDetail {
  seal: string;
  n: number;
  decision: string;
  at: number | null;
  eval: { eval: string; n: number; report: Report | null } | null;
  /** Whether its receipt holds: `read receipt`, apart from its facts. */
  receipt: string;
  holds: boolean | null;
  broken: string[];
  /** Every Ask it covered: the fake pages them, 50 at a time. */
  asks: Ask[];
}
/** One step of a unit's workflow. */
export type Step =
  | { step: 'ask'; unit: string; title: string; follow_up: boolean; aside: string }
  | { step: 'eval'; eval: string; n: number; report: Report | null; aside: string }
  | { step: 'seal'; seal: string; n: number; decision: string; reason?: string | null; aside: string }
  | { step: 'not_sealed' };

/** A unit of work's Details, as `read work` answers them. */
export interface UnitDetail {
  unit: string;
  title: string;
  harness: string;
  status: Status;
  aside: string;
  steps: Step[];
}
/** An ended session past the tree's. */
export type Earlier = Session;

/** One of History's rows that is no session. */
export interface Past { id: string; title: string; by: string; at: number; decided: string; found: string | null; clean: boolean }
/** An Eval's page: what it found, its facts, and whose work it read. */
export interface EvalPage { view: unknown; head: unknown; agent: string | null }
/** What an Eval of a unit would read, and whose work that is. */
export interface Reviewed { unit: string | null; agent: string | null; works: boolean; review: Record<string, unknown> }

/** What the machine answers each read with, by its id; the fake pages the lists, 50 at a time. */
export interface Reads {
  /** Work an earlier Weft had read, by its first Ask; its Asks, by id. */
  units: Record<string, UnitDetail>;
  details: Record<string, Detail>;
  /** By Eval. */
  evals: Record<string, EvalPage>;
  seals: Record<string, SealDetail>;
  /** By project, newest first: the ended sessions past the tree's. */
  earlier: Record<string, Earlier[]>;
  /** By project: each Eval with how it came out. */
  past: Record<string, { evals: Past[] }>;
  /** By unit, or by agent. */
  reviews: Record<string, Reviewed>;
  /** The questions an Eval left for its Seal, by the Eval. */
  questions: Record<string, unknown[]>;
  /** The commit a Git note of an Eval's Seal would go on. */
  commits: Record<string, { commit: string; repo: string }>;
}

const noReads = (): Reads => ({ units: {}, details: {}, evals: {}, seals: {}, earlier: {}, past: {}, reviews: {}, questions: {}, commits: {} });

/** How many rows a page holds. */
export const PAGE = 50;

/** The page after `after` (the first with none), and the `after` of the next page, or null at the end. */
export function page<T>(rows: T[], after: unknown, id: (r: T) => string): { rows: T[]; next: string | null } {
  const at = typeof after === 'string' ? rows.findIndex((r) => id(r) === after) + 1 : 0;
  const start = typeof after === 'string' && at === 0 ? rows.length : at;
  const end = Math.min(start + PAGE, rows.length);
  return { rows: rows.slice(start, end), next: end < rows.length ? id(rows[end - 1]) : null };
}

/** The commands Codex takes with no terminal. */
const ONLY = ['/plan', '/goal', '/review'];

/** The four steps as they are shipped. */
export function steps(): StepSet[] {
  const set = (step: StepSet['step'], commands: [string, string, string, string], ...rules: string[]): StepSet => ({
    step, rules: rules.map((text) => ({ text, on: true })), changed: false,
    commands: Object.fromEntries(['claude', 'codex', 'grok', 'antigravity'].map((h, i) => [h, { command: commands[i] }])),
  });
  const all = [
    set('brainstorm', ['', '', '', '/grill-me'], 'Change no file.', 'Ask me first where a wrong guess would be costly.', 'Look for what would prove you wrong, and say what you found.'),
    set('plan', ['/plan', '/plan', '/plan', '/plan'], 'Once I approve the plan, write it to plans/<name>/plan.md and stop. Building it is a later request.', 'Say for each step what done means, as a check that can be run.', 'Start from the simplest version that works end to end, and grow it.'),
    set('implement', ['/goal', '/goal', '/goal', '/goal'], 'Do one step at a time.', 'Show each check as it runs, with its result.', 'When a check fails, fix the code, never the check.'),
    set('review', ['/code-review', '/review', '/code-review', ''], 'Report only. Change no file.', 'Say first what makes the result wrong.', 'Leave out style.'),
  ];
  all[2].commands.claude.adds = 'Planning is over: change what the work needs.';
  all[3].commands.codex.adds = 'Review the changes that are not committed, unless I name something else.';
  return all;
}

/** Voice as it is before anything is set up, with some of its languages. */
export function voice(...here: string[]): Voice {
  const pack = (id: string, name: string, size: number): Pack => ({ id, name, size, state: here.includes(id) ? 'here' : 'none', got: 0 });
  return {
    by: 'computer', ready: here.length > 0,
    packs: [
      pack('en-ru-uk', 'English, Russian, Ukrainian', 33_400_935), pack('fr-de', 'French, German', 32_274_593), pack('ja', 'Japanese', 38_764_152),
      pack('lt-lv', 'Lithuanian, Latvian', 36_807_639), pack('vi', 'Vietnamese', 36_794_068),
    ],
    service: { address: 'https://api.openai.com/v1', host: 'api.openai.com', model: 'gpt-transcribe', key: false, test: null },
  };
}

export class FakeMachine {
  /** The remote protocol's version `weft remote` speaks. */
  static readonly VERSION = 3;
  readonly server: WebSocketServer;
  private readonly tls: Server;
  readonly heard: Record<string, unknown>[] = [];
  epoch = 'e1';
  /** The version this machine speaks: another provokes the page's version refusal. */
  version = FakeMachine.VERSION;
  /** Not signed in to Weft's service: a pair is refused `signed_out`. */
  signedOut = false;
  /** A newer Weft installed and waiting for no agent to run, by its version. */
  update: string | null = null;
  /** The most agents it shows a device at once; a machine that shows two at most leaves it out. */
  panes: number | undefined = 4;
  /** Take connections and never open them: a socket that hangs. */
  hang = false;
  /** Upgrades asked for, answered or not. */
  upgrades = 0;
  /** The upgrades a hang holds, failed when it is released. */
  private held: ((ok: boolean) => void)[] = [];
  vapid: string | null = null;
  agents: Agent[] = [];
  /** Each agent's session, as it stands; `told` changes one. */
  sessions: Record<string, Told> = {};
  /** The tree; none set, each agent's project and harness with nothing asked. */
  tree: Project[] | null = null;
  harnesses: Start[] = [];
  pendings: Record<string, unknown>[] = [];
  /** Refuse new connections at the upgrade. */
  down = false;
  /** How an `act` is answered; else plain `ok`. */
/** What became of an act asked after. */
  onBecame: ((m: Record<string, any>) => Record<string, unknown>) | null = null;
  onAct: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** What each read answers from, unless `onRead` says otherwise. */
  reads: Reads = noReads();
  /** How a `read` is answered; else, or where it answers null, from `reads`. */
  onRead: ((m: Record<string, unknown>) => Record<string, unknown> | null) | null = null;
  /** How a `resolve` is answered; else plain `ok`. */
  onResolve: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** What the person does to an agent's session (`session`); else `ok` with an empty answer. */
  onSession: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** How an `eval` is answered; else `ok` with its id. */
  onEval: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** How a `text` is answered; else plain `ok`. */
  onText: ((m: Record<string, unknown>) => Record<string, unknown>) | null = null;
  /** How a `start` is answered; else `ok` with a new agent. */
  onStart: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** How a `skip_add` is answered; else plain `ok`. */
  onSkip: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** What reads speech there. */
  voice: Voice = voice();
  /** How a `voice` is answered; else as the daemon does, a language there as soon as it is asked for. */
  onVoice: ((m: Record<string, unknown>) => Record<string, unknown> | null) | null = null;
  private recordings = 0;
  /** Each project's teams, as weftd's view of each (`weave.state`), said after a welcome with its templates. */
  weaves: Record<string, Record<string, unknown>[]> = {};
  /** Which notifications were put away; null, a machine that keeps none. */
  away: { before: number; ids: Record<string, number> } | null = null;
  /** The templates a new team can be written from, by project. */
  templates: Record<string, string[]> = {};
  /** How a team's verb (`weave`) is answered; else `ok` with an empty answer. */
  onWeave: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** Answer `pair` with `asking`, then `paired` at once. */
  allowAtOnce = true;
  /** Each agent's conversation, by its id; an agent with none cannot be read. */
  conversations: Record<string, Item[]> = {};
  /** The files its agents named, by path, each served at a private link once opened; a path not here is gone. */
  files: Record<string, Served> = {};
  /** The agents each device follows, one to each of its panes, by its socket. */
  private following = new Map<WebSocket, Set<string>>();
  /** A conversation's key: its agent, and the subagent when it is one's. */
  private static of = (agent: string, child?: unknown) => (typeof child === 'string' ? `${agent} ${child}` : agent);
  private sockets = new Set<WebSocket>();

  constructor() {
    this.tls = createServer(TLS, (req, res) => this.serve(req, res)).listen(0, '127.0.0.1');
    this.server = new WebSocketServer({
      server: this.tls,
      // A hung machine never answers the upgrade; a down one refuses it.
      verifyClient: (_info, done) => {
        this.upgrades++;
        if (this.hang) this.held.push(done);
        else done(!this.down);
      },
    });
    this.server.on('connection', (ws) => {
      this.sockets.add(ws);
      ws.on('close', () => (this.sockets.delete(ws), this.following.delete(ws)));
      ws.on('message', (data) => {
        const m = JSON.parse(String(data));
        this.heard.push(m);
        if (m.type === 'ping') ws.send(JSON.stringify({ type: 'pong', t: m.t }));
        if ((m.type === 'hello' || m.type === 'pair') && m.v !== this.version) {
          const newer = typeof m.v === 'number' && m.v > this.version ? 'page' : 'machine';
          ws.send(JSON.stringify({ type: 'refused', code: 'version', newer }));
          ws.close();
          return;
        }
        if (m.type === 'pair' && this.signedOut) {
          ws.send(JSON.stringify({ type: 'refused', code: 'signed_out' }));
          ws.close();
          return;
        }
        if (m.type === 'pair' && this.allowAtOnce) {
          ws.send(JSON.stringify({ type: 'asking' }));
          ws.send(JSON.stringify({ type: 'paired', token: 't_good' }));
        }
        if (m.type === 'hello') {
          if (m.token !== 't_good') {
            ws.send(JSON.stringify({ type: 'refused', code: 'unknown_device' }));
            ws.close();
            return;
          }
          ws.send(JSON.stringify(this.welcome()));
          for (const project of new Set([...Object.keys(this.weaves), ...Object.keys(this.templates)])) {
            ws.send(JSON.stringify({ type: 'weaves', project, weaves: this.weaves[project] ?? [], templates: this.templates[project] ?? [] }));
          }
        }
        if (m.type === 'became') {
          // An act the connection dropped under: this machine heard of none unless a test says.
          const o = this.onBecame?.(m) ?? { type: 'error', code: 'unknown_act_id', message: 'no such act' };
          ws.send(JSON.stringify({ ...o, req: m.req }));
        } else if (m.type === 'act' && m.act === 'put_away') {
          this.away = { ...this.away!, ids: { ...this.away!.ids, ...Object.fromEntries(m.notices) } };
          this.send({ type: 'notices', away: this.away });
        } else if (m.type === 'act' && (m.act === 'dismiss' || m.act === 'close') && !this.onAct) {
          // A reopened project dismissed, or one closed: it goes on the machine.
          this.tree = (this.tree ?? treeOf(this.agents)).filter((p) => p.project !== m.project);
          ws.send(JSON.stringify({ type: 'ok', req: m.req }));
          this.send({ type: 'tree', tree: this.tree });
        } else if (m.type === 'act' && this.onAct) {
          for (const out of this.onAct(m)) ws.send(JSON.stringify(out));
        } else if (m.type === 'read' && m.what === 'conversation' && !this.onRead?.(m)) {
          for (const out of this.conversation(m)) ws.send(JSON.stringify(out));
        } else if (m.type === 'session') {
          for (const o of this.onSession ? this.onSession(m) : [{ type: 'ok', req: m.req, answer: {} }]) ws.send(JSON.stringify(o));
        } else if (m.type === 'eval') {
          for (const o of this.onEval ? this.onEval(m) : [{ type: 'ok', req: m.req, answer: { eval: 'evl_new' } }]) ws.send(JSON.stringify(o));
        } else if (['settings', 'set', 'retire'].includes(m.type)) {
          ws.send(JSON.stringify(this.setting(m)));
        } else if (m.type === 'voice') {
          const o = this.onVoice?.(m) ?? this.voiced(m);
          if (m.req !== undefined) ws.send(JSON.stringify({ ...o, req: m.req }));
        } else if (m.type === 'skip_add') {
          const out = this.onSkip ? this.onSkip(m) : [{ type: 'ok', req: m.req, findings: [] }];
          for (const o of out) ws.send(JSON.stringify(o));
        } else if (m.type === 'weave') {
          for (const o of this.onWeave ? this.onWeave(m) : [{ type: 'ok', req: m.req, answer: {} }]) ws.send(JSON.stringify(o));
        } else if (m.type === 'follow') {
          const all = [m, ...(Array.isArray(m.also) ? m.also : [])].filter((f): f is { agent: string; child?: string; after?: string } => typeof f.agent === 'string');
          this.following.set(ws, new Set(all.map((f) => FakeMachine.of(f.agent, f.child))));
          // What was added since the page's own read comes first.
          for (const { agent, child, after } of all) {
            const items = this.conversations[FakeMachine.of(agent, child)] ?? [];
            const more = after === undefined ? [] : items.slice(Number(after.replace('c-', '')));
            if (more.length) ws.send(JSON.stringify({ type: 'conversation', agent, child, items: pieces(more), after: `c-${items.length}` }));
          }
        } else if (m.type === 'read') {
          ws.send(JSON.stringify(this.onRead?.(m) ?? this.read(m)));
        } else if (m.type === 'place') {
          ws.send(JSON.stringify(this.place(m)));
        } else if (m.type === 'text' && this.onText) {
          ws.send(JSON.stringify(this.onText(m)));
        } else if (m.type === 'resolve' && this.onResolve) {
          for (const o of this.onResolve(m)) ws.send(JSON.stringify(o));
        } else if (m.type === 'start' && m.resume === true) {
          // A resume names a session's id, never "the latest".
          ws.send(JSON.stringify({ type: 'error', req: m.req, code: 'bad_request', message: 'resume names a session' }));
        } else if (m.type === 'start') {
          const out = this.onStart ? this.onStart(m) : [{ type: 'ok', req: m.req, agent: `3f9a1c07b2de-${this.agents.length}` }];
          for (const o of out) ws.send(JSON.stringify(o));
        } else if (typeof m.req !== 'undefined' && ['text', 'act', 'resolve', 'read'].includes(m.type)) {
          ws.send(JSON.stringify({ type: 'ok', req: m.req }));
        }
      });
    });
  }

  /** The machine's own settings, as the cards draw them. */
  settings: Record<string, unknown> = {
    machine: {
      routing: { eval: 'claude' },
      eval: { debate: { harness: 'codex', reduce: { model: 'gpt-6-luna' } } },
      ringframe: { deltas: {
        'practices/software-development': { entries: [{ id: 'practice.hyrum', tier: 'core' }, { id: 'practice.postel', enabled: false }] },
        'practices/autonomous-trading': { domain: 'autonomous-trading' },
        'practices/machine-learning': { domain: 'machine-learning' },
      } },
    },
    effective: {},
    steps: steps(),
  };

  /** The files of every project, by name. */
  names = ['README.md', 'src/login.rs', 'src/session.rs', 'web/login.css'];

  /** The agent apps it supports, and how each stands. */
  apps: Record<string, unknown>[] = [
    { harness: 'claude', title: 'Claude Code', version: '2.1.353', verified: '2.1.353', state: 'behind', not_ready: null, accounts: [{ id: 'own', name: 'Personal', state: 'behind', not_ready: null }], picks: { weft: 'own' }, eval: { efforts: ['low', 'medium', 'high', 'xhigh', 'max'], effort: 'model', models: ['haiku', 'sonnet', 'opus', 'fable'], model_typed: false, default: { map: 'low', reduce: 'medium', confirm: 'medium' } } },
    { harness: 'codex', title: 'Codex', version: '0.177.4', verified: '0.177.4', state: 'signed_out', not_ready: 'settings.apps.signed_out', accounts: [{ id: 'own', name: 'Personal', state: 'signed_out', not_ready: 'settings.apps.signed_out' }], picks: {}, eval: { efforts: ['low', 'medium', 'high', 'xhigh'], effort: 'model', models: [], model_typed: true, default: { map: 'low', reduce: 'medium', confirm: 'medium' } } },
    { harness: 'grok', title: 'Grok Build', version: '1.0.112', verified: '1.0.112', state: 'ready', not_ready: null, accounts: [{ id: 'own', name: 'Personal', state: 'ready', not_ready: null }], picks: { weft: 'own' }, eval: { efforts: ['low', 'medium', 'high', 'xhigh'], effort: 'lookups', models: [], model_typed: false, default: { map: 'low', reduce: 'medium', confirm: 'medium' } } },
    { harness: 'antigravity', title: 'Antigravity', version: '1.5.30', verified: '1.5.30', state: 'ready', not_ready: null, accounts: null, picks: null, eval: { efforts: ['low', 'medium', 'high'], effort: 'lookups', models: ['flash_lite', 'flash', 'pro'], model_typed: false, default: { map: 'low', reduce: 'medium', confirm: 'medium' } } },
  ];

  /** RingFrame's own list of what an Eval's readers never do; null when it cannot be read. */
  never: string[] | null = ['Push to any remote.'];

  /** What `settings` reads, `set` changes and `retire` takes out: the settings, RingFrame's rules, the agent apps. */
  setting(m: Record<string, unknown>): Record<string, unknown> {
    const ok = (settings: unknown) => ({ type: 'ok', req: m.req, settings });
    if (m.what === 'rules') {
      if (!this.never) return { type: 'error', req: m.req, code: 'refused', message: 'RingFrame could not read its rules' };
      return ok({ judges: { deny: this.never, from: 'default' } });
    }
    if (m.what === 'harnesses') {
      return ok(this.apps);
    }
    if (m.type === 'set' && (m.key as string[])[0] === 'voice') {
      const [, of] = m.key as string[];
      const value = m.value as string | null;
      if (of === 'address' && value && !value.startsWith('https://')) return { type: 'error', req: m.req, code: 'config', message: 'voice.address' };
      if (of === 'by') this.speaks({ by: value as Voice['by'] });
      else this.speaks({ service: { ...this.voice.service, [of]: value ?? voice().service[of as 'model'], ...(of === 'address' && { host: new URL(value ?? voice().service.address).host, key: false }), test: null } });
    }
    if (m.type === 'set') this.setStep(m.key as string[], m.value);
    if (m.type === 'retire') this.settings = { ...this.settings, retired: [], what_stops: [] };
    return ok(this.settings);
  }

  /** Voice as it now is, told to every device. */
  speaks(to: Partial<Voice>): void {
    const v = { ...this.voice, ...to };
    v.ready = v.by === 'computer' ? v.packs.some((p) => p.state === 'here') : v.service.key || v.service.address !== voice().service.address;
    this.voice = v;
    this.send({ type: 'voice', voice: v });
  }
  /** One language as it now stands. */
  pack(id: string, to: Partial<Pack>): void {
    this.speaks({ packs: this.voice.packs.map((p) => (p.id === id ? { ...p, ...to } : p)) });
  }

  private voiced(m: Record<string, unknown>): Record<string, unknown> {
    if (m.act === 'listen') return this.voice.ready ? { type: 'ok', answer: { listening: ++this.recordings } } : { type: 'error', code: 'not_ready', message: 'nothing is set up' };
    if (m.act === 'add') this.pack(String(m.pack), { state: 'here' });
    if (m.act === 'remove') this.pack(String(m.pack), { state: 'none', got: 0 });
    if (m.act === 'key') this.speaks({ service: { ...this.voice.service, key: m.key !== null, test: null } });
    if (m.act === 'test') this.speaks({ service: { ...this.voice.service, test: 'testing' } });
    return { type: 'ok', answer: this.voice };
  }

  /** A step's rules or one app's command changed, or all of it as it was shipped. */
  private setStep([table, id, part, app]: string[], value: unknown): void {
    if (table !== 'steps') return;
    this.settings = { ...this.settings, steps: (this.settings.steps as StepSet[]).map((s) => {
      if (s.step !== id) return s;
      if (!part) return steps().find((x) => x.step === id)!;
      if (part === 'rules') return { ...s, rules: value as StepSet['rules'], changed: true };
      const command = value as string;
      const only = app === 'codex' && command && !ONLY.includes(command) ? { only: ONLY } : {};
      return { ...s, commands: { ...s.commands, [app]: { command, ...only } }, changed: true };
    }) };
  }

  /** A fake machine, listening. */
  static async start(): Promise<FakeMachine> {
    const m = new FakeMachine();
    if (!m.tls.listening) await new Promise<void>((done) => m.tls.once('listening', () => done()));
    return m;
  }

  get address(): string {
    const a = this.tls.address();
    return `https://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  }

  /** A read, answered from `reads` and the tree as `weft remote` answers it. */
  read(m: Record<string, unknown>): Record<string, unknown> {
    const ok = (what: string, payload: unknown) => ({ type: 'ok', req: m.req, [what]: payload });
    const refused = (code: string) => ({ type: 'error', req: m.req, code, message: `no such ${code.slice(3)}` });
    const r = this.reads;
    switch (m.what) {
      case 'work':
        return r.units[String(m.unit)] ? ok('work', r.units[String(m.unit)]) : refused('no_unit');
      case 'detail':
        return r.details[String(m.unit)] ? ok('detail', r.details[String(m.unit)]) : refused('no_unit');
      case 'eval_view': {
        const e = r.evals[String(m.eval)];
        return e ? { type: 'ok', req: m.req, eval_view: e.view, head: e.head, agent: e.agent } : refused('no_eval');
      }
      case 'review': {
        const of = r.reviews[String(m.unit ?? m.agent)];
        return of ? ok('review', of) : refused('no_unit');
      }
      case 'files':
        return ok('files', this.names.filter((f) => f.toLowerCase().includes(String(m.q ?? '').toLowerCase())).slice(0, 8));
      case 'past':
        return ok('past', r.past[String(m.project)] ?? { evals: [] });
      case 'seal': {
        const s = r.seals[String(m.seal)];
        if (!s) return refused('no_seal');
        const { rows, next } = page(s.asks, m.after, (a) => a.unit);
        const { receipt: _r, holds: _h, broken: _b, ...facts } = s;
        return ok('seal', { ...facts, asks: rows, next, total: s.asks.length });
      }
      case 'receipt': {
        const s = r.seals[String(m.seal)];
        return s ? ok('receipt', { receipt: s.receipt, holds: s.holds, broken: s.broken }) : refused('no_seal');
      }
      case 'questions':
        return ok('questions', { questions: r.questions?.[String(m.unit)] ?? [], eval: null, git: r.commits?.[String(m.unit)] ?? { commit: null, repo: null } });
      case 'sessions': {
        const q = typeof m.q === 'string' ? m.q.toLowerCase() : '';
        const found = (r.earlier[String(m.project)] ?? []).filter((x) => !q || [x.title ?? '', x.harness, x.session].some((t) => t.toLowerCase().includes(q)));
        // Its cursor is opaque to a device: the harness and the id of the last row read.
        const { rows, next } = page(found, m.after, (x) => `${x.harness}/${x.session}`);
        return ok('sessions', { total: found.length, rows, next });
      }
      case 'file': {
        const path = String(m.path);
        const f = this.files[path];
        // As the machine: by an agent it has, or by its project, an ended session's only when it named the file.
        if (!m.project && !this.agents.some((a) => a.agent === m.agent)) return refused('no_agent');
        if (m.session && !JSON.stringify(this.conversations[String(m.session)] ?? []).includes(JSON.stringify(path))) return refused('no_file');
        if (!f) return refused('no_file');
        const n = Object.keys(this.files).indexOf(path);
        return ok('file', { path, kind: f.kind, size: f.size, modified: f.modified, url: `/f/${n}/${encodeURIComponent(path.split('/').pop() ?? '')}` });
      }
      default:
        return { type: 'ok', req: m.req };
    }
  }

  /** What devices sent for their messages: a place's name and size, and its bytes once all of them came; `cuts`, how many are cut off first. */
  places: { name: string; size: number; bytes: Buffer | null }[] = [];
  cuts = 0;
  static readonly placeAt = (n: number, name: string) => `/Users/octo/.fab7/weft/files/${n}/${name}`;

  private place(m: Record<string, any>): Record<string, unknown> {
    if (m.size > 50 * 1024 * 1024) return { type: 'error', req: m.req, code: 'too_big', message: 'a file may have 50 MB' };
    const n = this.places.push({ name: m.name, size: m.size, bytes: null }) - 1;
    return { type: 'ok', req: m.req, place: { url: `/u/${n}`, file: FakeMachine.placeAt(n, m.name) } };
  }

  private take(req: IncomingMessage, res: ServerResponse): void {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'PUT, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    if (req.method === 'OPTIONS') return void res.writeHead(204, cors).end();
    const place = this.places[Number(req.url!.slice(3))];
    if (!place) return void res.writeHead(404, cors).end();
    if (this.cuts > 0) return void (this.cuts--, req.destroy());
    const parts: Buffer[] = [];
    req.on('data', (part) => parts.push(part));
    req.on('end', () => {
      const bytes = Buffer.concat(parts);
      if (bytes.length !== place.size) return void res.writeHead(400, cors).end();
      place.bytes = bytes;
      res.writeHead(204, cors).end();
    });
  }

  /** A file's link: its bytes, a range at a time, to the page's origin; one held sends what it has and never ends. */
  private serve(req: IncomingMessage, res: ServerResponse): void {
    if (req.url?.startsWith('/u/')) return this.take(req, res);
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Range', 'Access-Control-Expose-Headers': 'Content-Range, Last-Modified' };
    if (req.method === 'OPTIONS') return void res.writeHead(204, cors).end();
    const n = Number(/^\/f\/(\d+)\//.exec(req.url ?? '')?.[1] ?? -1);
    const f = Object.values(this.files)[n];
    if (!f) return void res.writeHead(404, cors).end();
    const head = { ...cors, 'Content-Type': f.type, 'Accept-Ranges': 'bytes', 'Last-Modified': new Date(f.modified).toUTCString(), 'Cache-Control': 'no-store' };
    if (f.held !== undefined) {
      res.writeHead(206, { ...head, 'Content-Range': `bytes 0-${f.size - 1}/${f.size}` });
      res.write(Buffer.alloc(f.held, 0x20));
      return;
    }
    const total = f.bytes.length;
    const range = /^bytes=(\d+)-(\d*)$/.exec(String(req.headers.range ?? ''));
    if (!range) return void res.writeHead(200, { ...head, 'Content-Length': total }).end(f.bytes);
    const from = Number(range[1]);
    const to = Math.min(range[2] ? Number(range[2]) : total - 1, total - 1);
    if (from >= total) return void res.writeHead(416, { ...head, 'Content-Range': `bytes */${total}` }).end();
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${from}-${to}/${total}`, 'Content-Length': to - from + 1 }).end(f.bytes.subarray(from, to + 1));
  }

  /**
   * A conversation's page, as `weft remote` answers it: the
   * newest 50 items, or those before `before`; a long message in parts, its
   * earlier parts after the `ok`. An agent with no conversation is unreadable.
   */
  conversation(m: Record<string, unknown>): Record<string, unknown>[] {
    // An agent's, or an ended session's by its harness and id.
    const agent = String(m.session ?? m.agent);
    const items = this.conversations[FakeMachine.of(agent, m.child)];
    if (!m.session && !this.agents.some((a) => a.agent === agent)) {
      return [{ type: 'error', req: m.req, code: 'no_agent', message: `there is no agent ${agent} here` }];
    }
    if (!items) return [{ type: 'ok', req: m.req, conversation: { readable: false, items: [] } }];
    const end = typeof m.before === 'string' ? Number(m.before.slice(2)) : items.length;
    const start = Math.max(0, end - PAGE);
    const all = pieces(items.slice(start, end));
    const cut = all.findIndex((p) => (p.part ?? 1) === (p.parts ?? 1));
    const later = all.filter((p) => (p.part ?? 1) > 1 && all.indexOf(p) < cut);
    const page = { readable: true, items: all.filter((p) => !later.includes(p)), before: start > 0 ? `c-${start}` : null, after: `c-${items.length}` };
    return [{ type: 'ok', req: m.req, conversation: page }, ...later.map((p) => ({ type: 'conversation', agent, child: m.child, items: [p] }))];
  }

  /** The agent's file grew: every device that follows it is sent the new items. */
  grow(agent: string, items: Item[], child?: string): void {
    const of = FakeMachine.of(agent, child);
    const all = (this.conversations[of] ??= []);
    all.push(...items);
    this.toFollowers(of, { type: 'conversation', agent, child, items: pieces(items), after: `c-${all.length}` });
  }

  /** The agent's file was replaced: every device that follows it starts over. */
  resetConversation(agent: string, items: Item[] = []): void {
    this.conversations[agent] = items;
    this.toFollowers(agent, { type: 'conversation', agent, reset: true });
  }

  private toFollowers(agent: string, message: Record<string, unknown>): void {
    for (const [ws, followed] of this.following) if (followed.has(agent)) ws.send(JSON.stringify(message));
  }

  /** What it takes with a message; an older Weft names none. */
  takes: string[] | null = ['files'];

  welcome() {
    return {
      type: 'welcome',
      v: this.version,
      epoch: this.epoch,
      machine: { id: 'm_fake', name: 'studio' },
      vapid: this.vapid,
      agents: this.agents,
      tree: this.tree ?? treeOf(this.agents),
      harnesses: this.harnesses,
      ...(this.away ? { notices: this.away } : {}),
      pendings: this.pendings,
      update: this.update ? { version: this.update } : null,
      sessions: Object.entries(this.sessions).map(([agent, t]) => ({ agent, ...t })),
      ...(this.panes === undefined ? {} : { panes: this.panes }),
      ...(this.takes ? { message: this.takes } : {}),
      voice: this.voice,
    };
  }

  /** No longer hang: the held upgrades fail, as a dead link's do in the end. */
  release(): void {
    this.hang = false;
    for (const done of this.held.splice(0)) done(false);
  }

  /** An update installed and waiting, or none any more: every device is told. */
  setUpdate(version: string | null): void {
    this.update = version;
    this.send({ type: 'update', update: version ? { version } : null });
  }

  /** An agent's session changed, in part or in how a list says it: every device is told. */
  told(agent: string, session: Partial<Told['session']>, more: Partial<Omit<Told, 'session'>> = {}): void {
    const t = this.sessions[agent];
    this.sessions[agent] = { ...t, ...more, session: { ...t.session, ...session } };
    this.send({ type: 'session', agent, ...this.sessions[agent] });
    const a = this.agents.find((x) => x.agent === agent);
    const mark = this.sessions[agent].stands.mark;
    const turn = mark === 'needs' ? 'waiting' : mark === 'works' ? 'working' : 'ready';
    if (!a || a.turn === 'ended' || a.turn === turn) return;
    a.turn = turn;
    this.send({ type: 'agents', agents: this.agents });
  }

  /** A team's view changed: every device is told, as `weave.state` is relayed. */
  weaveChanged(project: string, view: Record<string, unknown>): void {
    const had = this.weaves[project] ?? [];
    const i = had.findIndex((x) => x.weave === view.weave);
    this.weaves[project] = i < 0 ? [...had, view] : had.map((x, j) => (j === i ? view : x));
    this.send({ type: 'weave', project, weave: view });
  }

  /** Send to every connected device. */
  send(message: Record<string, unknown>): void {
    for (const ws of this.sockets) ws.send(JSON.stringify(message));
  }

  /** Drop every connection. */
  drop(): void {
    for (const ws of this.sockets) ws.terminate();
  }

  connections(): number {
    return this.sockets.size;
  }

  of(type: string): Record<string, unknown>[] {
    return this.heard.filter((m) => m.type === type);
  }

  close(): Promise<void> {
    this.drop();
    return new Promise((done) => this.server.close(() => (this.tls.closeAllConnections(), this.tls.close(() => done()))));
  }
}

/** A file the machine serves: what it says of it, and its bytes; `held`, it sends that many and never ends. */
export interface Served {
  kind: string;
  size: number;
  modified: number;
  type: string;
  bytes: Buffer;
  held?: number;
}

/** One item of a conversation. */
export interface Item {
  id: string;
  kind: 'person' | 'agent' | 'step' | 'outcome';
  at: number | null;
  text?: string;
  tool?: string;
  arg?: string;
  call?: string;
  failed?: boolean;
  part?: number;
  parts?: number;
  /** The files that went with a message of the person's: `now`, as each is, and none when it is gone. */
  files?: { path: string; now?: { path: string; kind: string; size: number; modified: number } }[];
  /** The files a message named. */
  refs?: { path: string; kind: string; size: number; modified: number }[];
}

/** The most of an item's text one part holds, as `weft remote` cuts it. */
export const PART = 32 * 1024;

/** Each item, or its parts when its text is longer than `PART`. */
export function pieces(items: Item[]): Item[] {
  return items.flatMap((i) => {
    if (!i.text || i.text.length <= PART) return [i];
    const n = Math.ceil(i.text.length / PART);
    return Array.from({ length: n }, (_, k) => ({ ...i, text: i.text!.slice(k * PART, (k + 1) * PART), part: k + 1, parts: n }));
  });
}

/** A step and its outcome, as a transcript gives them. */
export function step(id: string, tool: string, arg: string, at: number, failed: boolean | null): Item[] {
  const s: Item = { id, kind: 'step', at, tool, arg, call: id };
  return failed === null ? [s] : [s, { id: `${id}.o`, kind: 'outcome', at, call: id, failed }];
}

/** A session row for a tab, as AGENTS lists the session its pane holds. */
export function sessionOf(a: Agent, title: string | null = null, at = a.since): Session {
  return {
    session: `s-${a.agent}`,
    harness: a.harness,
    state: a.running ? 'running' : 'ended',
    turn: a.running ? (a.turn === 'ended' ? 'turn_ended' : a.turn) : null,
    title,
    started: at - 600_000,
    at,
    resumable: !a.running,
    asks: 0,
    agent: a.agent,
  };
}

/** A project's tree with these sessions; counts as the machine makes them. */
export function project(name: string, rows: Session[], more: Partial<Project> = {}): Project {
  const running = rows.filter((r) => r.state === 'running').length;
  return {
    project: name,
    open: 0,
    needs: rows.filter((r) => r.turn === 'waiting').length,
    agents: { running, ended: rows.length - running, rows, earlier: 0 },
    ...more,
  };
}

/** A tree of these agents. */
export function treeOf(agents: Agent[]): Project[] {
  const projects = [...new Set(agents.map((a) => a.project))];
  return projects.map((p) => project(p, agents.filter((a) => a.project === p).map((a) => sessionOf(a))));
}
