// The screens' one moment, as a machine sends it: the project weft on studio,
// with claude on fix login, codex on the health endpoint, antigravity on the
// readme, an ended grok, and the team game research; and docs, folded.
import type { Told } from '../web/src/session';
import { type Agent, type Item, type Reads, type Session, type Start, project, sessionOf, step } from './fake-machine';
import { EVAL, RUNNING_EVAL, pastReads } from './evals';

/** A time on the sample's day, a Monday; `back` days before it. */
export const at = (h: number, m = 0, back = 0) => Date.UTC(2026, 10, 30 - back, h, m);
/** When the screens are looked at. */
export const NOW = at(11, 31);

export const WEFT = '3f9a1c07b2de';
export const CLAUDE = `${WEFT}-0`;
export const CODEX = `${WEFT}-1`;
export const AGY = `${WEFT}-2`;
export const DOCS = 'a1b2c3d4e5f6-0';
/** The unit claude's work is, as an Eval names it. */
export const CLAUDE_UNIT = 'session:claude:8b2e4f60-1c3d-4e5f-a6b7-c8d9e0f1a2b3';

const named = (...names: string[]) => names.map((name) => ({ id: name.toLowerCase().replace(/ /g, '-'), name }));
const MODELS: Record<string, { models: { id: string; name: string }[]; model: string; effort: string | null; efforts: { id: string; name: string }[] }> = {
  claude: { models: named('Opus 5.5', 'Sonnet 5.5', 'Haiku 5.5', 'Fable 5.2'), model: 'opus-5.5', effort: 'high', efforts: named('low', 'medium', 'high', 'xhigh', 'max') },
  codex: { models: named('GPT-6.1 Terra', 'GPT-6.1 Luna'), model: 'gpt-6.1-terra', effort: 'low', efforts: named('low', 'medium', 'high') },
  antigravity: { models: named('Gemini 4 Pro', 'Gemini 4 Flash'), model: 'gemini-4-pro', effort: null, efforts: [] },
  grok: { models: named('Grok 5'), model: 'grok-5', effort: null, efforts: [] },
};

/** How full claude's conversation is, and its plan's limits. */
export const USED: Partial<Told['session']> = {
  context: { used: 124_000, size: 200_000 },
  limits: [{ minutes: 300, percent: 41, resets: at(16) }, { minutes: 10_080, percent: 20, resets: at(9, 0, -4) }, { minutes: 10_080, model: 'Fable', percent: 0, resets: at(9, 0, -4) }],
};

const MARKS = { works: 'working', needs: 'asks permission', idle: 'ready', ended: 'ended', unknown: 'unknown' } as const;

/** A session as its machine tells it, at rest: its turn over, nothing asked, nothing to check. */
export function told(agent: string, harness: string, session: Partial<Told['session']> = {}, more: Partial<Omit<Told, 'session'>> = {}): Told {
  const s: Told['session'] = {
    pane: Number(agent.split('-')[1]), harness, folder: '/Users/octo/works/weft', session: `s-${agent}`, runs: 'headless', turn: false, asks: [],
    ...MODELS[harness], signed_out: false, hooks_to_review: 0, servers_to_review: 0, error: null, stopped: null, judge: null, unit: `session:${harness}:s-${agent}`, eval: { is: 'nothing' }, sending: [], inbox: [],
    ...session,
  };
  const mark = s.runs === 'ended' ? 'ended' : s.asks.length || s.signed_out || s.hooks_to_review || s.servers_to_review || s.runs === 'untrusted' ? 'needs' : s.turn === null ? 'unknown' : s.turn ? 'works' : 'idle';
  return { session: s, stands: { mark, said: MARKS[mark] }, asks_for: null, evals: [], ...more };
}

export const tab = (agent: string, projectName: string, harness: string, turn: Agent['turn'] = 'ready', running = true): Agent =>
  ({ agent, project: projectName, harness, title: TITLES[harness], turn, running, since: at(11, 0) });
const TITLES: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity', grok: 'Grok Build' };
/** The agent apps a project can start. */
export const starts = (name: string): Start[] =>
  ['claude', 'codex', 'antigravity', 'grok'].map((harness) => ({ project: name, harness, title: TITLES[harness] }));

const say = (id: string, kind: 'person' | 'agent', when: number, text: string): Item => ({ id, kind, at: when, text });
export const ASK = say('0.0', 'person', at(11, 20), 'Refresh the token before it expires, not after');
export const FIRST = say('1.0', 'agent', at(11, 20), "I’ll update `src/login.rs` so the session token refreshes 60 s before expiry, then run the login tests.");
export const MORE = say('2.0', 'person', at(11, 21), 'If a refresh fails, try once more, then sign the person out');
export const TOOLS: Item[] = [
  ...step('3.0', 'Read', 'src/login.rs', at(11, 21), false),
  ...step('4.0', 'Update', 'src/login.rs', at(11, 22), false),
  ...step('5.0', 'Bash', 'cargo test -p app-core', at(11, 23), false),
  ...step('6.0', 'Bash', 'cargo clippy', at(11, 23), false),
];
export const DONE = say('7.0', 'agent', at(11, 24), 'Done. The token now refreshes 60 s early. A failed refresh is tried once more, then the person is signed out. `cargo test` passes (12 tests).');
export const CHECKS: Item[] = [
  say('0.0', 'person', at(10, 40), 'Run the health checks and tell me what fails'),
  ...step('1.0', 'Bash', 'cargo test health', at(10, 41), false),
  say('2.0', 'agent', at(10, 52), 'All 14 pass.'),
];
export const CONVERSATION: Item[] = [ASK, FIRST, MORE, ...TOOLS, DONE];

const ended = (session: string, harness: string, title: string, from: number, to: number): Session =>
  ({ session, harness, state: 'ended', turn: null, title, started: from, at: to, resumable: true, asks: 1, agent: null });

export interface Sample {
  agents: Agent[];
  sessions: Record<string, Told>;
  tree: ReturnType<typeof project>[];
  harnesses: Start[];
  reads: Reads;
  conversations: Record<string, Item[]>;
  weaves: Record<string, Record<string, unknown>[]>;
  away?: { before: number; ids: Record<string, number> };
  /** What the machine takes with a message, when not all. */
  takes?: string[] | null;
}

export function sample(): Sample {
  const agents = [tab(CLAUDE, 'weft', 'claude'), tab(CODEX, 'weft', 'codex', 'working'), tab(AGY, 'weft', 'antigravity'), tab(DOCS, 'docs', 'claude')];
  const rows = [
    sessionOf(agents[0], 'fix login', at(11, 24)), sessionOf(agents[1], 'health endpoint', at(11, 20)), sessionOf(agents[2], 'readme fix', at(10, 31)),
    ended('0199c0a8-3c4d-7e5f-8a61-72b3c4d5e6f7', 'grok', 'lint pass', at(9, 2), at(9, 12)),
  ];
  const telemetry = ended('c7d8e9f0-a1b2-4c3d-8e4f-5a6b7c8d9e0f', 'claude', 'telemetry names', at(16, 2, 1), at(16, 40, 1));
  const weft = project('weft', [...rows, telemetry]);
  return {
    agents,
    sessions: {
      [CLAUDE]: told(CLAUDE, 'claude', { unit: CLAUDE_UNIT, eval: { is: 'check', files: 3 } }),
      [CODEX]: told(CODEX, 'codex', { turn: true, eval: { is: 'works' } }),
      [AGY]: told(AGY, 'antigravity'),
      [DOCS]: told(DOCS, 'claude', { folder: '/Users/octo/works/docs' }),
    },
    tree: [weft, project('docs', [sessionOf(agents[3], 'docs links', at(11, 5))])],
    harnesses: ['weft', 'docs'].flatMap(starts),
    reads: {
      ...pastReads(at),
      evals: { evl_1: EVAL, evl_run: RUNNING_EVAL },
      reviews: {
        [CLAUDE_UNIT]: {
          unit: CLAUDE_UNIT, agent: 'claude', works: false,
          review: { open: null, completed: null, unit: CLAUDE_UNIT, revision: 1, start: { from: 'session' }, cutoff: new Date(at(11, 24)).toISOString(), files: [], unattributed: [], gaps: ['what people see when they are signed out'], to_read: { files: 3, not_read: 1 }, skip: [], messages: 2, decisions: 2 },
        },
      },
    },
    conversations: {
      [CLAUDE]: structuredClone(CONVERSATION),
      [CODEX]: structuredClone(CHECKS),
      [AGY]: [say('0.0', 'person', at(10, 20), 'Fix the install line in the README'), say('1.0', 'agent', at(10, 31), 'Fixed. It names the package people install now.')],
      [DOCS]: [say('0.0', 'person', at(11, 1), 'Find broken links in docs/'), say('1.0', 'agent', at(11, 5), 'None are broken.')],
      'grok/0199c0a8-3c4d-7e5f-8a61-72b3c4d5e6f7': [
        say('0.0', 'person', at(9, 2), 'Fix what the linter reports, nothing else'),
        ...step('1.0', 'Bash', 'cargo clippy', at(9, 3), false), ...step('2.0', 'Update', 'src/app.rs', at(9, 5), false), ...step('3.0', 'Bash', 'cargo clippy', at(9, 8), false),
        say('4.0', 'agent', at(9, 11), 'Clean. 4 unused imports and one needless clone are gone.'),
      ],
    },
    weaves: {},
  };
}

/** Each agent's turn as its session has it, in its tab and its row, and how many wait. */
export function agree(s: Sample): Sample {
  for (const a of s.agents) {
    const mark = s.sessions[a.agent]?.stands.mark;
    if (mark && a.turn !== 'ended') a.turn = mark === 'needs' ? 'waiting' : mark === 'works' ? 'working' : 'ready';
    for (const p of s.tree) for (const r of p.agents.rows) if (r.agent === a.agent) {
      if (r.state === 'running') r.turn = a.turn as 'ready';
      a.since = r.at;
    }
  }
  for (const p of s.tree) p.needs = p.agents.rows.filter((r) => r.turn === 'waiting').length;
  return s;
}
