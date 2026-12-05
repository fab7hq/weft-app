// A fake machine: speaks the remote protocol (remote.md §6), as
// `weft remote` does, answers each read from its sample a page at a time,
// records every message, and lets a test drop, refuse and hang connections,
// change its epoch and version, wait on an update, and send what the machine
// would.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import { WebSocketServer, type WebSocket } from 'ws';
import { CLAUDE, CODEX, CODEX_NEW, DOCS, SEALED_ROWS, SESSIONS, UNITS, at, reads } from './atlas-fixtures';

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
  /** The person read its current wait. */
  read?: boolean;
  /** The Eval it judges, for a judge the machine started. */
  judge?: string;
  /** While Weft opens its pane: the steps, since when, and whether its agent never took what Weft typed. */
  opening?: { steps: Record<string, unknown>[]; since: number; stuck: boolean } | null;
}

/** A why-not: a words key, and the harness and work its sentence names. */
export interface Why {
  key: string;
  harness?: string;
  title?: string;
}

/** An Ask as a round lists it; `word` only under Open. */
export interface Ask {
  unit: string;
  title: string;
  harness: string;
  word?: 'asked' | 'asking';
}

/** A session, as AGENTS lists it (remote.md §6 `Agent`). */
export interface Session {
  session: string;
  harness: string;
  state: 'running' | 'ended' | 'quiet';
  turn: 'ready' | 'working' | 'waiting' | 'turn_ended' | null;
  title: string | null;
  at: number;
  asks: number;
  agent: string | null;
  ask: Why | null;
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

/** A unit of work in WORK, as weft_core::tree builds its row. */
export interface WorkRow {
  unit: string;
  title: string;
  harness: string;
  status: Status;
  asks: number;
  eval: Why | null;
  seal: Why | null;
}

/** What a project still needs before RingFrame is set up in it; null where nothing could say. */
export interface Needs {
  ringframe: boolean;
  git: boolean | null;
  commit: boolean | null;
}

/** One project of the tree (remote.md §6), as weft_core::tree builds it. */
export interface Project {
  project: string;
  open: number;
  needs: number;
  ask: Why | null;
  /** Null, or left out, when RingFrame is set up there. */
  setup?: Needs | null;
  /** Agents started here from now on run in turbo mode. */
  turbo?: boolean;
  /** When weftd reopened it after ending uncleanly, until someone acts in it. */
  reopened?: number | null;
  agents: { running: number; ended: number; rows: Session[]; earlier: number };
  work: { units: WorkRow[]; earlier: number };
}

/** A harness a project can start. */
export interface Start {
  project: string;
  harness: string;
  title: string;
}

/** The reads' payloads (remote.md §6), as `read` answers them. */
export interface Detail {
  unit: string;
  title: string;
  harness: string;
  crumb: { eval: { eval: string; n: number; report: Report | null } | null; seal: { seal: string; n: number } | null };
  ask: { state: 'DONE' | 'ASKING'; aside: string; lines: string[] };
  session: Session | null;
  proceed: boolean;
  follows: string;
}
export interface EvalDetail {
  eval: string;
  n: number;
  judging: boolean;
  report: Report | null;
  judged_by: string | null;
  at: number | null;
  findings: { mark: string; text: string }[];
  checks: { mark: string; text: string; result: string }[];
  asks: Ask[];
  sealed: { seal: string; n: number } | null;
  seal: Why | null;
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
export interface SessionDetail {
  session: string;
  harness: string;
  state: Session['state'];
  turn: Session['turn'];
  started: number;
  last: number;
  resume: boolean;
  /** It runs with no agent of Weft's, and Resume joins it there. */
  joins: boolean;
  asks: { unit: string; title: string; harness: string; word: 'asking' | 'asked' | 'evaled' | 'sealed' | 'cancelled'; eval: number | null; seal: number | null }[];
  agent: string | null;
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
  follows: string;
  eval: Why | null;
  seal: Why | null;
  /** What it offers now it is sealed. */
  offers?: ('follow_up' | 'undo')[];
}
export interface Earlier {
  session: string;
  harness: string;
  title: string | null;
  asks: number;
  at: number;
  group: 'today' | 'yesterday' | 'week' | 'earlier';
}

/** What the machine answers each read with, by its id; the fake pages the lists, 50 at a time. */
export interface Reads {
  /** A unit of work's Details, by its root Ask. */
  units: Record<string, UnitDetail>;
  details: Record<string, Detail>;
  evals: Record<string, EvalDetail>;
  seals: Record<string, SealDetail>;
  sessions: Record<string, SessionDetail>;
  /** By project, newest first: the sealed units past the tree's. */
  sealed: Record<string, WorkRow[]>;
  /** By project, newest first: the ended sessions past the tree's. */
  earlier: Record<string, Earlier[]>;
  /** By Eval. */
  views: Record<string, unknown>;
  /** The questions an Eval left for its Seal, by the Ask or the Eval a Seal names. */
  questions?: Record<string, unknown[]>;
}

const noReads = (): Reads => ({ units: {}, details: {}, evals: {}, seals: {}, sessions: {}, sealed: {}, earlier: {}, views: {} });

/** How many rows a page holds (remote.md §6). */
export const PAGE = 50;

/** The page after `after` (the first with none), and the `after` of the next page, or null at the end. */
export function page<T>(rows: T[], after: unknown, id: (r: T) => string): { rows: T[]; next: string | null } {
  const at = typeof after === 'string' ? rows.findIndex((r) => id(r) === after) + 1 : 0;
  const start = typeof after === 'string' && at === 0 ? rows.length : at;
  const end = Math.min(start + PAGE, rows.length);
  return { rows: rows.slice(start, end), next: end < rows.length ? id(rows[end - 1]) : null };
}

export class FakeMachine {
  /** The remote protocol's version `weft remote` speaks. */
  static readonly VERSION = 2;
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
  /** It shows a device two agents side by side (`watch` with `also`); an older machine does not. */
  split = true;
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
  /** The tree; none set, each agent's project and harness with nothing asked. */
  tree: Project[] | null = null;
  harnesses: Start[] = [];
  pendings: Record<string, unknown>[] = [];
  /** Refuse new connections at the upgrade. */
  down = false;
  /** How an `act` is answered; else plain `ok`. */
  onAct: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** What each read answers from, unless `onRead` says otherwise. */
  reads: Reads = noReads();
  /** How a `read` is answered; else, or where it answers null, from `reads`. */
  onRead: ((m: Record<string, unknown>) => Record<string, unknown> | null) | null = null;
  /** The Ask sheet the machine offers for these words, harness and route; null
   * leaves it unanswered, as while Sense reads the words. None set, it has none. */
  sheet: ((q: { harness: string; words: string; route?: string }) => Record<string, unknown> | null) | null = null;
  /** Why the machine will not draft an Ask for a harness, by harness: its sheet's read is refused. */
  sheetRefused: Record<string, string> = {};
  /** How a `resolve` is answered; else plain `ok`. */
  onResolve: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** How a `text` is answered; else plain `ok`. */
  onText: ((m: Record<string, unknown>) => Record<string, unknown>) | null = null;
  /** How a `start` is answered; else `ok` with a new agent. */
  onStart: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** Each project's files an Eval should skip, said after a welcome. */
  skip: Record<string, unknown[]> = {};
  /** How a `skip_check` or a `skip_add` is answered; else `ok` with the project's findings. */
  onSkip: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** Each project's teams, as weftd's view of each (`weave.state`), said after a welcome with its templates. */
  weaves: Record<string, Record<string, unknown>[]> = {};
  /** The templates a new team can be written from, by project. */
  templates: Record<string, string[]> = {};
  /** How a team's verb (`weave`) is answered; else `ok` with an empty answer. */
  onWeave: ((m: Record<string, unknown>) => Record<string, unknown>[]) | null = null;
  /** The person's decisions, by project, as `decisions` answers them; a project with none set is not answered. */
  decisions: Record<string, unknown> = {};
  /** Answer `pair` with `asking`, then `paired` at once. */
  allowAtOnce = true;
  /** Each agent's conversation, by its id; an agent with none cannot be read. */
  conversations: Record<string, Item[]> = {};
  /** The files its agents named, by path, each served at a private link once opened; a path not here is gone. */
  files: Record<string, Served> = {};
  /** The agents each device follows, one to each of its panes, by its socket. */
  private following = new Map<WebSocket, Set<string>>();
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
          for (const [project, findings] of Object.entries(this.skip)) ws.send(JSON.stringify({ type: 'skip', project, findings }));
          for (const project of new Set([...Object.keys(this.weaves), ...Object.keys(this.templates)])) {
            ws.send(JSON.stringify({ type: 'weaves', project, weaves: this.weaves[project] ?? [], templates: this.templates[project] ?? [] }));
          }
        }
        if (m.type === 'act' && m.act === 'dismiss') {
          // A reopened project dismissed: it closes on the machine.
          this.tree = (this.tree ?? treeOf(this.agents)).filter((p) => p.project !== m.project);
          ws.send(JSON.stringify({ type: 'ok', req: m.req }));
          this.send({ type: 'tree', tree: this.tree });
        } else if (m.type === 'act' && this.onAct) {
          for (const out of this.onAct(m)) ws.send(JSON.stringify(out));
        } else if (m.type === 'read' && m.what === 'conversation' && !this.onRead?.(m)) {
          for (const out of this.conversation(m)) ws.send(JSON.stringify(out));
        } else if (m.type === 'settings' && m.what === 'ask') {
          const q = JSON.parse(String(m.unit));
          const sheet = this.sheet ? this.sheet(q) : undefined;
          const refused = this.sheetRefused[q.harness];
          if (refused) ws.send(JSON.stringify({ type: 'error', req: m.req, code: 'refused', message: refused }));
          else if (sheet) ws.send(JSON.stringify({ type: 'ok', req: m.req, settings: sheet }));
          // None set, it offers none, and refuses nothing.
          else if (sheet === undefined) ws.send(JSON.stringify({ type: 'ok', req: m.req, settings: null }));
        } else if (m.type === 'settings' || m.type === 'set') {
          ws.send(JSON.stringify(this.setting(m)));
        } else if (m.type === 'skip_check' || m.type === 'skip_add') {
          const out = this.onSkip ? this.onSkip(m) : [{ type: 'ok', req: m.req, findings: this.skip[String(m.project)] ?? [] }];
          for (const o of out) ws.send(JSON.stringify(o));
        } else if (m.type === 'weave') {
          for (const o of this.onWeave ? this.onWeave(m) : [{ type: 'ok', req: m.req, answer: {} }]) ws.send(JSON.stringify(o));
        } else if (m.type === 'decisions' && this.decisions[String(m.project)]) {
          ws.send(JSON.stringify({ type: 'ok', req: m.req, decisions: this.decisions[String(m.project)] }));
        } else if (m.type === 'follow') {
          const also: { agent: string }[] = Array.isArray(m.also) ? m.also : [];
          this.following.set(ws, new Set([m.agent, ...also.map((a) => a.agent)].filter((a): a is string => typeof a === 'string')));
        } else if (m.type === 'read') {
          ws.send(JSON.stringify(this.onRead?.(m) ?? this.read(m)));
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
        } else if (typeof m.req !== 'undefined' && ['keys', 'text', 'act', 'resolve', 'read'].includes(m.type)) {
          ws.send(JSON.stringify({ type: 'ok', req: m.req }));
        }
      });
    });
  }

  /** The machine's own settings, as the cards draw them (M9.8–M9.12). */
  settings: Record<string, unknown> = {
    machine: {
      turbo: true,
      routing: { eval: 'claude' },
      eval: { debate: { harness: 'codex', reduce: { model: 'gpt-6-luna' } } },
      ringframe: { deltas: {
        'practices/software-development': { entries: [{ id: 'practice.hyrum', tier: 'core' }, { id: 'practice.postel', enabled: false }] },
        'practices/autonomous-trading': { domain: 'autonomous-trading' },
        'practices/machine-learning': { domain: 'machine-learning' },
      } },
    },
    project: { routing: { eval: 'codex' }, ringframe: { deltas: { 'practices/software-development': { entries: [{ id: 'practice.hyrum', tier: 'situational' }] } } } },
    effective: {},
  };

  /** What `settings` reads and `set` changes: the settings, RingFrame's rules, a profile, a preview. */
  setting(m: Record<string, unknown>): Record<string, unknown> {
    const rule = (id: string, label: string, text: string, extra: Record<string, unknown> = {}) => ({ id, label, text, tier: 'core', source: 'shipped', ...extra });
    const base = (project: boolean) => ({
      catalog: 'practices/software-development',
      entries: [
        rule('practice.kiss', 'KISS', 'Write readable code: choose clear names and short functions…'),
        rule('practice.yagni', 'YAGNI', 'Add a capability only when a present requirement needs it…'),
        rule('practice.hyrum', 'Hyrum', 'Treat every observable behaviour as something someone depends on…', { source: project ? 'weft-project' : 'weft', tier: project ? 'situational' : 'core' }),
        rule('practice.postel', 'Postel', 'Be strict in what you produce and tolerant in what you accept…', { source: 'weft', tier: 'situational', enabled: false }),
        ...['DRY', 'SOLID', 'Demeter', 'Least Astonishment', 'Gall', 'Boy Scout', 'Testing Pyramid', 'Step Loop'].map((label) =>
          rule(`practice.${label.toLowerCase().replace(/ /g, '_')}`, label, `${label}, as RingFrame words it…`)),
      ],
    });
    const host = {
      catalog: 'claude-code',
      entries: [
        { id: 'claude.plan_as_files', label: 'Plan As Files', text: 'Draft the plan in Plan mode and present it…', status: 'qualified', source: 'shipped' },
        { id: 'claude.step_loop', label: 'Step Loop', text: 'Work the plan\'s steps one at a time…', status: 'qualified', source: 'shipped' },
        { id: 'claude.done_check', label: 'Done Check', text: 'Show each check as you run it…', status: 'qualified', source: 'weft' },
        { id: 'claude.show_checks', label: 'Show Checks', text: 'Before you hand back, show what you ran…', status: 'candidate', source: 'shipped', enabled: false },
      ],
    };
    const ok = (settings: unknown) => ({ type: 'ok', req: m.req, settings });
    if (m.what === 'rules') {
      // Every practice's catalog is listed, turned on or not; the settings say which are on.
      const trading = { catalog: 'practices/autonomous-trading', entries: [
        rule('trading.no_lookahead', 'No Lookahead', 'Let each decision use only data available at decision time…', { tier: 'situational' }),
        rule('trading.indicator_code', 'Indicator Code', 'Port an indicator from its reference formula…', { tier: 'situational' }),
      ] };
      const learning = { catalog: 'practices/machine-learning', entries: [
        rule('ml.simplest_model', 'Simplest Model', 'Start from the simplest model that could work…', { tier: 'situational' }),
      ] };
      return ok({ domains: [{ domain: 'software-development', base: true }, { domain: 'autonomous-trading', base: false, description: 'Trading strategies and the systems that run them' }, { domain: 'machine-learning', base: false, description: 'Training, evaluating and shipping models' }], catalogs: [base(m.unit === 'project'), host, trading, learning], judges: { deny: ['Push to any remote.'], from: 'default' } });
    }
    if (m.what === 'profile') {
      return ok({ capabilities: [
        { id: 'native_goal', delivery_mode: 'human_handoff', max_prompt_chars: 4000, purpose: 'Keeps working, turn after turn, until the goal is met' },
        { id: 'native_plan', delivery_mode: 'native_dispatch', purpose: 'Plans first, and changes nothing until you approve the plan' },
        { id: 'native_direct', delivery_mode: 'native_dispatch', purpose: 'Does the work now, in this turn' }], paste_fold_chars: 512 });
    }
    if (m.what === 'harnesses') {
      return ok([
        { harness: 'antigravity', title: 'Antigravity', version: '1.3.5', verified: '1.3.5', mark: '✓', state: 'Ready', eval: { efforts: ['low', 'medium', 'high'], effort: 'lookups', models: ['flash_lite', 'flash', 'pro'], model_typed: false, default: { map: 'low', reduce: 'medium', confirm: 'medium' } } },
        { harness: 'claude-code', title: 'Claude Code', version: '2.1.295', verified: '2.1.300', mark: '↑', state: 'Plugin behind', eval: { efforts: ['low', 'medium', 'high', 'xhigh', 'max'], effort: 'model', models: ['haiku', 'sonnet', 'opus', 'fable'], model_typed: false, default: { map: 'low', reduce: 'medium', confirm: 'medium' } } },
        { harness: 'codex', title: 'Codex', version: null, verified: '0.163.0', mark: '✗', state: 'Not found', eval: { efforts: ['low', 'medium', 'high', 'xhigh'], effort: 'model', models: [], model_typed: true, default: { map: 'low', reduce: 'medium', confirm: 'medium' } } },
        { harness: 'grok', title: 'Grok Build', version: '1.0.62', verified: '1.0.62', mark: '✓', state: 'Ready', eval: { efforts: ['low', 'medium', 'high', 'xhigh'], effort: 'lookups', models: [], model_typed: false, default: { map: 'low', reduce: 'medium', confirm: 'medium' } } },
      ]);
    }
    if (m.what === 'preview') return ok({ text: 'Rules:\nFor this route:\n- Plan As Files: …\n- KISS: …', kept: 5 });
    return ok(this.settings);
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
      case 'history':
        return { type: 'ok', req: m.req, text: '' };
      case 'work':
        return r.units[String(m.unit)] ? ok('work', r.units[String(m.unit)]) : refused('no_unit');
      case 'detail':
        return r.details[String(m.unit)] ? ok('detail', r.details[String(m.unit)]) : refused('no_unit');
      case 'eval':
        return r.evals[String(m.eval)] ? ok('eval', r.evals[String(m.eval)]) : refused('no_eval');
      case 'eval_view':
        return r.views[String(m.eval)] ? ok('eval_view', r.views[String(m.eval)]) : refused('no_eval');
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
      case 'session': {
        const s = r.sessions[String(m.session)] ?? this.sessionOf(String(m.project), String(m.session));
        return s ? ok('session', s) : refused('no_session');
      }
      case 'questions':
        return ok('questions', { questions: r.questions?.[String(m.unit)] ?? [], eval: null });
      case 'sealed': {
        const { rows, next } = page(r.sealed[String(m.project)] ?? [], m.after, (x) => x.unit);
        return ok('sealed', { units: rows, next });
      }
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
        if (!f) return refused('no_file');
        const n = Object.keys(this.files).indexOf(path);
        return ok('file', { path, kind: f.kind, size: f.size, modified: f.modified, url: `/f/${n}/${encodeURIComponent(path.split('/').pop() ?? '')}` });
      }
      default:
        return { type: 'ok', req: m.req };
    }
  }

  /** A file's link: its bytes, a range at a time, to the page's origin; one held sends what it has and never ends. */
  private serve(req: IncomingMessage, res: ServerResponse): void {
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
   * A conversation's page, as `weft remote` answers it (remote.md §6d): the
   * newest 50 items, or those before `before`; a long message in parts, its
   * earlier parts after the `ok`. An agent with no conversation is unreadable.
   */
  conversation(m: Record<string, unknown>): Record<string, unknown>[] {
    const agent = String(m.agent);
    const items = this.conversations[agent];
    if (!this.agents.some((a) => a.agent === agent)) {
      return [{ type: 'error', req: m.req, code: 'no_agent', message: `there is no agent ${agent} here` }];
    }
    if (!items) return [{ type: 'ok', req: m.req, conversation: { readable: false, items: [] } }];
    const end = typeof m.before === 'string' ? Number(m.before.slice(2)) : items.length;
    const start = Math.max(0, end - PAGE);
    const all = pieces(items.slice(start, end));
    const cut = all.findIndex((p) => (p.part ?? 1) === (p.parts ?? 1));
    const later = all.filter((p) => (p.part ?? 1) > 1 && all.indexOf(p) < cut);
    const page = { readable: true, items: all.filter((p) => !later.includes(p)), before: start > 0 ? `c-${start}` : null, after: `c-${items.length}` };
    return [{ type: 'ok', req: m.req, conversation: page }, ...later.map((p) => ({ type: 'conversation', agent, items: [p] }))];
  }

  /** The agent's file grew: every device that follows it is sent the new items. */
  grow(agent: string, items: Item[]): void {
    const all = (this.conversations[agent] ??= []);
    all.push(...items);
    this.toFollowers(agent, { type: 'conversation', agent, items: pieces(items), after: `c-${all.length}` });
  }

  /** The agent's file was replaced: every device that follows it starts over. */
  resetConversation(agent: string, items: Item[] = []): void {
    this.conversations[agent] = items;
    this.toFollowers(agent, { type: 'conversation', agent, reset: true });
  }

  private toFollowers(agent: string, message: Record<string, unknown>): void {
    for (const [ws, followed] of this.following) if (followed.has(agent)) ws.send(JSON.stringify(message));
  }

  /** A session's Details from its tree row, when `reads` holds none. */
  private sessionOf(project: string, session: string): SessionDetail | null {
    const tree = this.tree ?? treeOf(this.agents);
    const earlier = this.reads.earlier[project]?.find((e) => e.session === session);
    const row = tree.find((p) => p.project === project)?.agents.rows.find((s) => s.session === session) ??
      (earlier && { ...earlier, state: 'ended' as const, turn: null, agent: null });
    if (!row) return null;
    return { session, harness: row.harness, state: row.state, turn: row.turn, started: row.at, last: row.at, resume: row.state !== 'running', joins: false, asks: [], agent: row.agent };
  }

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
      pendings: this.pendings,
      update: this.update ? { version: this.update } : null,
      split: this.split,
      ...(this.panes === undefined ? {} : { panes: this.panes }),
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

/** One item of a conversation (remote.md §6d). */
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

/**
 * The 12.x cards' sample (M12.1–M12.4, D12.1–D12.3): claude in weft on fix
 * login, its message, its reply, four steps done, then its question. Codex
 * whose turn ended has a failed step and one still running; claude in docs
 * cannot be read.
 */
export function conversations(): Record<string, Item[]> {
  return {
    [CLAUDE]: [
      { id: '0.0', kind: 'person', at: at(11, 20), text: 'Refresh the token before it expires, not after' },
      { id: '1.0', kind: 'agent', at: at(11, 20), text: "I'll update `src/login.rs` so the session token refreshes 60 s before expiry, then run the login tests." },
      ...step('2.0', 'Read', 'src/login.rs', at(11, 21), false),
      ...step('3.0', 'Update', 'src/login.rs', at(11, 22), false),
      ...step('4.0', 'Bash', 'cargo test -p app-core', at(11, 23), false),
      ...step('5.0', 'Bash', 'cargo clippy', at(11, 23), false),
      { id: '6.0', kind: 'agent', at: at(11, 24), text: 'Done. The token now refreshes 60 s early; `cargo test` passes (12 tests). One question: should a failed refresh retry, or sign the person out?' },
    ],
    [CODEX]: [
      { id: '0.0', kind: 'person', at: at(10, 40), text: 'Add a health endpoint' },
      ...step('1.0', 'Ran', 'cargo test health', at(10, 41), true),
      ...step('2.0', 'Edited', 'src/health.rs', at(10, 44), false),
      ...step('3.0', 'Ran', 'cargo test', at(10, 50), null),
      { id: '4.0', kind: 'agent', at: at(10, 52), text: 'Added `GET /health`; the tests are still running.' },
    ],
  };
}

export function agent(n: number, project: string, harness: string, turn: Agent['turn']): Agent {
  return { agent: `3f9a1c07b2de-${n}`, project, harness, title: harness === 'claude-code' ? 'Claude Code' : 'Codex', turn, running: true, since: Date.now() - 120_000 };
}

/** A session row for a tab, as AGENTS lists the session its pane holds. */
export function sessionOf(a: Agent, title: string | null = null): Session {
  return {
    session: `s-${a.agent}`,
    harness: a.harness,
    state: a.running ? 'running' : 'ended',
    turn: a.running ? (a.turn === 'ended' ? 'turn_ended' : a.turn) : null,
    title,
    at: a.since,
    asks: 0,
    agent: a.running ? a.agent : null,
    ask: a.running ? null : { key: 'why.ended', harness: a.harness },
  };
}

/** A project's tree with these sessions and units of work; counts as weft_core::tree makes them. */
export function project(name: string, rows: Session[], work: Partial<Project['work']> = {}, more: Partial<Project> = {}): Project {
  const units = work.units ?? [];
  return {
    project: name,
    open: units.filter((u) => u.status.state !== 'sealed').length,
    needs: rows.filter((r) => r.turn === 'waiting').length,
    ask: null,
    agents: { running: rows.filter((r) => r.state === 'running').length, ended: rows.filter((r) => r.state !== 'running').length, rows, earlier: 0 },
    work: { units, earlier: work.earlier ?? 0 },
    ...more,
  };
}

/** A tree of these agents, with nothing asked of any. */
export function treeOf(agents: Agent[]): Project[] {
  const projects = [...new Set(agents.map((a) => a.project))];
  return projects.map((p) => project(p, agents.filter((a) => a.project === p).map((a) => sessionOf(a))));
}

/**
 * The Atlas's sample (M11.1–M11.6, D11.1–D11.6; spec/atlas.md §6): projects
 * weft and docs on studio. In weft, codex at work with no Ask yet, claude
 * needs you on fix login, codex whose turn ended on health endpoint,
 * and three ended sessions, 12 earlier; WORK: fix login asked, health
 * endpoint judged aligned, telemetry asking, readme fix sealed, and 4 sealed
 * earlier. In docs, a claude ready with nothing asked.
 */
export function atlas(): { agents: Agent[]; tree: Project[]; harnesses: Start[]; reads: Reads; conversations: Record<string, Item[]> } {
  const since = Date.now() - 120_000;
  const agents: Agent[] = [
    { agent: CLAUDE, project: 'weft', harness: 'claude', title: 'Claude Code', turn: 'waiting', running: true, since },
    { agent: CODEX, project: 'weft', harness: 'codex', title: 'Codex', turn: 'ended', running: true, since },
    { agent: CODEX_NEW, project: 'weft', harness: 'codex', title: 'Codex', turn: 'working', running: true, since },
    { agent: `${DOCS}-0`, project: 'docs', harness: 'claude', title: 'Claude Code', turn: 'ready', running: true, since },
  ];
  const weft = project('weft', structuredClone(SESSIONS), { units: structuredClone(UNITS), earlier: SEALED_ROWS.length });
  weft.agents = { running: 3, ended: 15, rows: weft.agents.rows, earlier: 12 };
  const docs = project('docs', [{ ...sessionOf(agents[3]), session: 'd0c5e1a2-0b1c-4d2e-8f3a-4b5c6d7e8f90', at: at(11, 5) }]);
  const harnesses: Start[] = ['weft', 'docs'].flatMap((p) => [
    { project: p, harness: 'claude', title: 'Claude Code' },
    { project: p, harness: 'codex', title: 'Codex' },
  ]);
  return { agents, tree: [weft, docs], harnesses, reads: reads(), conversations: conversations() };
}
