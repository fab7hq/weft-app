// The gallery (`npm run gallery`): every web screen by its number, at its
// frame (390×803 for a phone's M, 1280×754 for a desktop's D), drawn against
// the fake machine and written to gallery/<ID>.png; Toile's `weft` holds each
// as phone/<n> or desktop/<n>. A screen the browser cannot draw (a
// notification the system shows) is written as gallery/<ID>.txt, saying why.
import { mkdirSync, writeFileSync } from 'node:fs';
import { card } from './card';
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { FakeMachine, atlas, project, sessionOf, step as toolStep, type Agent, type Served, type Detail, type Project, type Step, type UnitDetail, type WorkRow, reportOf } from './fake-machine';
import { pull, swipeLeft } from './touch';
import { drawWithDom, openAgent } from './open';
import { person, signIn } from './seed';
import * as files from './viewer-files';
import { CLAUDE, CODEX, CODEX_NEW, DETAILS, RULED, RUNNING, SESSIONS, STILL, VIEW, at, large } from './atlas-fixtures';

const OUT = 'gallery';

/** The Seal's five questions, as 17.4 and 17.5 draw them. */
const SEAL_QUESTIONS = [
  { id: 'q1', ask: 'did_you_want', behaviour: 'A failed sign-in now writes the typed email address into the server log.',
    why: 'You said no to this before, and this change brings it back.', against: { decision: 'sel_0/d1', seal: 'sel_0', date: '2026-11-03' } },
  { id: 'q2', ask: 'did_you_want', behaviour: 'The sign-in page remembers the last email address typed on this device.',
    why: 'You weren’t sure last time, so it’s asked again.', asked_before: { decision: 'sel_1/d1', seal: 'sel_1', date: '2026-11-10' } },
  { id: 'q3', ask: 'did_you_want', behaviour: 'Signed-in sessions now end after 1 hour instead of 24 hours.', why: 'No request asked for it.' },
  { id: 'q4', ask: 'still_want', behaviour: 'Staying signed in on this device after the browser closes.', why: 'You asked for it; the change does not do it yet.' },
  { id: 'q5', ask: 'what_did_you_mean', behaviour: 'What you meant by “show an error”.', why: 'It can be read two ways.' },
];
/** 17.29, 17.30: the same five, the third against a rule of the project and the fourth a decision asked again since its file changed. */
const RULED_QUESTIONS = [
  SEAL_QUESTIONS[0], SEAL_QUESTIONS[1],
  { id: 'q3', ask: 'did_you_want', behaviour: 'The email typed at sign-in is written to the server log.', why: 'Nothing you asked for says to.',
    rules: [{ source: './AGENTS.md@3f2a9c1', quote: 'Never write a person’s email or password to a log.' }] },
  { id: 'q4', ask: 'did_you_want', behaviour: 'A session ends after 1 hour without activity.', why: 'You decided this before.',
    asked_before: { decision: 'sel_1/d2', seal: 'sel_1', date: '2026-11-03', answer: 'wanted', stale: true, changed: ['src/session.rs'] } },
  SEAL_QUESTIONS[4],
];
/** 17.37, 17.38: the same five, the fifth with the two ways it can be read. */
const MEANT_QUESTIONS = [
  ...SEAL_QUESTIONS.slice(0, 4),
  { ...SEAL_QUESTIONS[4], readings: ['A short message under the field, in red.', 'A banner across the top of the page.'] },
];
/** 9.15: the person's decisions in weft, newest first, one asked again. */
const decision = (id: string, behaviour: string, answer: string, answer_words: string, tone: string, day: string, files: string[], stale_line: string | null = null) =>
  ({ id, behaviour, answer, answer_words, tone, day, files, stale: stale_line !== null, stale_line });
const DECISIONS = {
  title: 'YOUR DECISIONS', count: '4 · 1 to ask again', changed: 'changed since',
  list: [
    decision('sel_2/d1', 'The sign-in button is off while it sends.', 'wanted', 'Wanted', 'teal', '10 Nov', ['src/login.rs']),
    decision('sel_1/d1', 'Emails are written to the server log.', 'not_wanted', 'Not wanted', 'amber', '3 Nov', ['src/log.rs', 'AGENTS.md']),
    decision('sel_1/d2', 'A session ends after 1 hour without activity.', 'wanted', 'Wanted', 'teal', '3 Nov', ['src/session.rs'],
      'src/session.rs has changed since; the next Eval that touches it asks again'),
    decision('sel_0/d1', 'The health page shows the build number.', 'wanted', 'Wanted', 'teal', '1 Nov', ['plans/weft/plan.md']),
  ],
};
mkdirSync(OUT, { recursive: true });
/** What the read check found in fab7, as 9.13 and 17.28 draw it. */
const SKIP_OUTPUT = { kind: 'untracked_bulk', path: 'output/', files: 329, bytes: 4_000_000, commits: 0, kinds_of_files: [['png', 329]], fix: { file: '.gitignore', line: '/output/' } };
const SKIP_EVIDENCE = {
  kind: 'data_bulk', path: 'research/papers/to-err-is-agentic/evidence/', files: 13708, bytes: 52_000_000, commits: 0, kinds_of_files: [['json', 13708]],
  fix: { file: '.gitattributes', line: 'research/papers/*/evidence/** linguist-generated=true' },
};
const SKIP_MEDIA = { kind: 'committed_media', path: 'marketing/weft/assets/final/', files: 24, bytes: 0, commits: 0, kinds_of_files: [['png', 20], ['mp4', 4]], fix: { file: '.gitattributes', line: 'marketing/weft/assets/final/** linguist-generated=true' } };
const SKIP_DUMP = { kind: 'large_text', path: 'data/dump.sql', files: 1, bytes: 48_000_000, commits: 0, kinds_of_files: [['sql', 1]], fix: { file: '.gitattributes', line: 'data/dump.sql linguist-generated=true' } };


interface At {
  page: Page;
  context: BrowserContext;
  wide: boolean;
  /** The fake machine, started with the Atlas's sample unless a screen says otherwise. */
  machine: FakeMachine;
}

/** Sign in with studio (and these other machines), and open the app. */
async function open(at: At, others: { name: string; address?: string }[] = []) {
  await signIn(at.context, person('octo', [{ name: 'studio', address: at.machine.address }, ...others]));
  await at.page.goto('/');
}

/** Settings' cards: signed in as 0xnairb, the tree of studio open. */
async function settingsOpen(at: At, others: { name: string; address?: string }[] = []) {
  await signIn(at.context, person('0xnairb', [{ name: 'studio', address: at.machine.address }, ...others]));
  await at.page.goto('/');
  if (others.length > 0) await at.page.getByRole('button', { name: /studio/ }).click();
  await expect(at.page.getByRole('tree', { name: 'Work' })).toBeVisible();
}

/** Settings at one of its sections: a desktop through ☰ › Settings… and its list, a phone
 * through ☰ and its list; Advanced settings turned on first when asked. */
async function settingsAt(at: At, section?: string, advanced = false) {
  await button(at, 'Menu').click();
  if (at.wide) await at.page.getByRole('menu').getByRole('button', { name: 'Settings…' }).click();
  if (advanced) await at.page.getByLabel('Advanced settings').click({ force: true });
  if (!section) return;
  const list = at.wide ? at.page.getByRole('navigation', { name: 'Settings' }) : at.page.locator('.set-list');
  await list.getByRole('button', { name: new RegExp(`^${section}`) }).click();
}

/** What this browser keeps, as the card shows it: the device's name, notifications on. */
async function kept(at: At, { name, push }: { name?: string; push?: boolean }) {
  await at.page.evaluate(
    async ({ name, push }) => {
      const db = await new Promise<IDBDatabase>((done, fail) => {
        const r = indexedDB.open('weft', 1);
        r.onsuccess = () => done(r.result);
        r.onerror = () => fail(r.error);
      });
      const asked = <T,>(r: IDBRequest<T>) => new Promise<T>((done, fail) => ((r.onsuccess = () => done(r.result)), (r.onerror = () => fail(r.error))));
      const devices = db.transaction('devices', 'readwrite').objectStore('devices');
      const me = await asked(devices.get('this'));
      if (name && me) await asked(db.transaction('devices', 'readwrite').objectStore('devices').put({ ...me, name }, 'this'));
      if (push) {
        const macs = db.transaction('macs', 'readwrite').objectStore('macs');
        const keys = await asked(macs.getAllKeys());
        for (const k of keys) {
          const s = db.transaction('macs', 'readwrite').objectStore('macs');
          const v = await asked(s.get(k));
          await asked(db.transaction('macs', 'readwrite').objectStore('macs').put({ ...v, push: true }, k));
        }
      }
    },
    { name, push },
  );
}

/** What this browser has folded, before the app opens: docs, as the cards draw it. */
async function folded(at: At, keys: string[] = ['docs']) {
  await at.page.addInitScript((k) => localStorage.setItem('weft.folded', k), JSON.stringify(keys));
}

/** A session's row selected, as the cards draw it: on a desktop its agent opens beside the tree. */
async function selected(at: At, name: string) {
  await item(at, name).click();
  if (at.wide) await expect(at.page.getByLabel("The agent's screen")).toBeVisible();
}

async function tree(at: At) {
  await open(at);
  await expect(at.page.getByRole('tree', { name: 'Work' })).toBeVisible();
}

const item = (at: At, name: string) => at.page.getByRole('treeitem', { name, exact: true }).first();
const button = (at: At, name: string) => at.page.getByRole('button', { name, exact: true }).first();

/** An agent open: on a desktop its row clicked; on a phone, as › and Go to its agent would. */
async function agentOpen(at: At, harness: 'claude' | 'codex') {
  await tree(at);
  await openAgent(at.page, harness === 'claude' ? 'claude · fix login' : 'codex · health endpoint');
}

async function activate(at: At) {
  const pane = at.page.getByLabel('The agent', { exact: true });
  if (at.wide) await pane.click();
  else {
    await pane.tap();
    await pane.tap();
  }
}

/** Scroll the active pane back by `by` pixels. */
async function scrollBack(at: At, by: number) {
  const screen = at.page.getByLabel("The agent's screen");
  if (at.wide) {
    await screen.hover();
    await at.page.mouse.wheel(0, -by);
    return;
  }
  await pull(screen, by);
}

/** The agent's history, as `read history` answers it; any other read as the sample. */
const history = (lines: number) => (m: Record<string, unknown>) => (m.what === 'history' ? { type: 'ok', req: m.req, text: Array.from({ length: lines }, (_, i) => `line ${i + 1}`).join('\n') } : null);

/** A pending the machine stages for an act, as the bar shows it. */
const staging = (agent: string, what: string, why: string, text: string, sends: string | null = null) => (m: Record<string, unknown>) => [
  { type: 'pending', id: 'pnd_1', agent, what, why, text, sends },
  { type: 'ok', req: m.req, pending: 'pnd_1' },
];

/** Eval on fix login, or Seal on health endpoint, from the tree's bar. */
async function roundAct(at: At, act: 'Eval' | 'Seal' = 'Eval') {
  await tree(at);
  await item(at, act === 'Eval' ? 'fix login' : 'health endpoint').click();
  await at.page.locator('.tree-acts').getByRole('button', { name: act, exact: true }).click();
}

/** A unit of work's Details, from the tree: › on a phone, a click on a desktop. */
async function workOpen(at: At, title: string) {
  await tree(at);
  if (at.wide) await item(at, title).click();
  else await item(at, title).getByRole('button', { name: `Details of ${title}` }).click();
  await expect(at.page.locator('.workflow')).toBeVisible();
}

/** A step of the open unit's workflow, by its name. */
const step = (at: At, name: string) => at.page.locator('.workflow').getByRole('button', { name, exact: true });

/** An Ask's Details, read as this payload, from its step in its unit's workflow. */
async function details(at: At, unit: string, d: Detail = DETAILS[unit]) {
  at.machine.reads.details[unit] = d;
  const units = at.machine.reads.units;
  const owner = Object.values(units).find((u) => u.steps.some((x) => x.step === 'ask' && x.unit === unit))
    ?? (units[unit] = { unit, title: d.title, harness: d.harness, status: { state: 'asked' }, aside: '', steps: [{ step: 'ask', unit, title: d.title, follow_up: false, aside: '' }], follows: unit, eval: null, seal: null });
  await workOpen(at, owner.title);
  await step(at, d.title).click();
  await expect(at.page.getByRole('region', { name: d.title }).locator('.crumbs')).toBeVisible();
}

/** Eval 3's Details, from health endpoint's breadcrumb. */
async function roundOpen(at: At) {
  await details(at, 'ask_3');
  await at.page.locator('.crumbs').first().getByRole('button', { name: /^Eval 3/ }).click();
  await expect(at.page.getByRole('region', { name: 'Eval 3' })).toBeVisible();
}

async function evalView(at: At, view: Record<string, unknown> = VIEW) {
  at.machine.reads.views.evl_3 = view;
  await roundOpen(at);
  await button(at, 'Eval view').click();
  await expect(at.page.getByRole('region', { name: 'Eval view' }).locator('.ev-row').first()).toBeVisible();
}

/** An item of the Eval view, by its line. */
const itemOf = (at: At, text: string) => at.page.locator('.ev-row', { hasText: text }).first();

const BUILD = 'Read the build number from the environment and show it on /health';
const sheet = (at: At) => at.page.getByRole('dialog', { name: 'What do you want done?' });

/** Behind the area-4 cards: claude's view on a phone; claude open and selected on a desktop. */
async function behind(at: At) {
  await folded(at);
  await agentOpen(at, 'claude');
}

/** Ask, over claude's view: the header's Ask on a phone, the bar's on a desktop. */
async function askOpen(at: At) {
  await behind(at);
  if (at.wide) await at.page.locator('.tree-acts').getByRole('button', { name: 'Ask', exact: true }).click();
  else await at.page.locator('.appbar').getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(sheet(at)).toBeVisible();
}

/** Pick an agent in SEND TO. */
/** Pick an agent of weft in SEND TO, by its harness: rows are named as tabs. */
async function sendTo(at: At, harness: string) {
  await sheet(at).getByRole('button', { name: /^SEND TO/ }).click();
  await sheet(at).getByRole('option', { name: `weft · ${harness}`, exact: true }).first().click();
}

/** Eval on fix login (or Seal on health endpoint) from the tree's bar; on a desktop with claude open beside it. */
async function barOn(at: At, act: 'Eval' | 'Seal' = 'Eval') {
  await folded(at);
  if (at.wide) {
    await agentOpen(at, 'claude');
    await item(at, act === 'Eval' ? 'fix login' : 'health endpoint').click();
    await at.page.locator('.tree-acts').getByRole('button', { name: act, exact: true }).click();
  } else await roundAct(at, act);
}


const withTree = (edit: (t: Project[], a: Agent[]) => void) => {
  const s = atlas();
  edit(s.tree, s.agents);
  return s;
};

/** The agent cards' moment: claude open and at work, beside codex; docs folded. */
const calm = () => withTree((t, a) => {
  a.splice(2);
  a[0].turn = 'working';
  t[0].needs = 0;
  t[0].agents.rows[1].turn = 'working';
});

/** The 13 cards' machine: weft alone, claude and codex running in it. */
const weftOnly = () => {
  const s = atlas();
  const tree = s.tree.filter((p) => p.project === 'weft');
  // codex at work with no Ask yet is not on these cards.
  tree[0].agents.rows = tree[0].agents.rows.filter((r) => r.agent !== CODEX_NEW);
  tree[0].agents.running = 2;
  return { ...s, agents: s.agents.filter((a) => a.agent !== CODEX_NEW && a.project === 'weft'), tree };
};

/** M13.5's: weft reopened at 07:58 after Weft ended uncleanly, every agent ended. */
const reopened = () => {
  const s = weftOnly();
  // In the machine's time, as the tree shows its times.
  s.tree[0].reopened = at(7, 58);
  s.tree[0].needs = 0;
  for (const a of s.agents) Object.assign(a, { running: false, turn: 'ended' });
  s.tree[0].agents.running = 0;
  s.tree[0].agents.ended += s.tree[0].agents.rows.filter((r) => r.state === 'running').length;
  s.tree[0].agents.rows = s.tree[0].agents.rows.map((r) => (r.state === 'running' ? { ...r, state: 'ended', turn: null, agent: null, at: at(7, 41), ask: { key: 'why.ended', harness: r.harness } } : r));
  // What each read says of those sessions: ended at 07:41, resumable.
  s.reads = { ...s.reads, sessions: { ...s.reads.sessions } };
  for (const r of s.tree[0].agents.rows) {
    const d = s.reads.sessions[r.session];
    if (d && d.state === 'running') s.reads.sessions[r.session] = { ...d, state: 'ended', turn: null, agent: null, resume: true, last: at(7, 41) };
  }
  return s;
};

/** What the cards draw in claude's pane: the desktop's lines, and the phone's as its narrower screen wraps them. */
const WORKING = {
  wide: ['● Read(src/login.rs)', '● Update(src/login.rs)', '  ⎿ Updated src/login.rs with 12 additions and 3 removals', '● Running cargo test…', '  test login::rejects_expired ... ok', '  test login::refreshes_token ... ok', '', '✻ Thinking… (esc to interrupt)', '', '❯'],
  phone: ['● Read(src/login.rs)', '● Update(src/login.rs)', '  ⎿ Updated src/login.rs with', '    12 additions and 3 removals', '● Running cargo test…', '  test login::rejects_expired ok', '  test login::refreshes_token ok', '', '✻ Thinking… (esc to interrupt)', '', '❯'],
};
/** claude's turn ended: the same work, its reply done. */
const DONE = {
  wide: ['● Read(src/login.rs)', '● Update(src/login.rs)', '  ⎿ Updated src/login.rs with 12 additions and 3 removals', '● Running cargo test…', '  test login::rejects_expired ... ok', '  test login::refreshes_token ... ok', '', '● Done. Both login tests pass.', '', '❯'],
  phone: ['● Read(src/login.rs)', '● Update(src/login.rs)', '  ⎿ Updated src/login.rs with', '    12 additions and 3 removals', '● Running cargo test…', '  test login::rejects_expired ok', '  test login::refreshes_token ok', '', '● Done. Both login tests pass.', '', '❯'],
};
/** The agent cards' moment with claude's turn ended, its work going on to Eval. */
const done = () => withTree((t, a) => {
  a.splice(2);
  a[0].turn = 'ended';
  a[0].next = 'eval';
  t[0].needs = 0;
  t[0].agents.rows[1].turn = 'turn_ended';
});
const BLUE = (s: string) => `\x1b[38;2;88;166;255m${s}\x1b[0m`;
const ASKING = {
  wide: ['● Write(src/login.rs)', 'Do you want to make this edit to login.rs?', BLUE('❯ 1. Yes'), "  2. Yes, and don't ask again this session (shift+tab)", '  3. No, and tell Claude what to do differently (esc)'],
  phone: ['● Write(src/login.rs)', 'Do you want to make this edit', 'to login.rs?', BLUE('❯ 1. Yes'), "  2. Yes, and don't ask again", '     this session (shift+tab)', '  3. No, and tell Claude what to', '     do differently (esc)'],
};

/** Open claude (docs folded, as every screen has it), and draw these lines on its screen as the machine would. */
async function onClaude(at: At, lines: { wide: string[]; phone: string[] } = WORKING) {
  await agentOpen(at, 'claude');
  const bytes = Buffer.from((at.wide ? lines.wide : lines.phone).join('\r\n')).toString('base64');
  await expect.poll(() => at.machine.of('watch').some((m) => m.agent === CLAUDE)).toBe(true);
  at.machine.send({ type: 'screen', agent: CLAUDE, seq: 1, full: true, rows: 30, cols: at.wide ? 117 : 47, bytes });
}

/** The 12 cards' machine: claude waiting on its question, and codex. */
const twelve = () => ({ ...atlas(), agents: atlas().agents.slice(0, 2) });

/** claude's screen at the 12 cards' moment: the same turn, as its terminal draws it. */
const TWELVE = {
  wide: ['> Refresh the token before it expires, not after', '', "● I'll update src/login.rs so the session token refreshes 60 s before expiry, then run", '  the login tests.', '', '● Read(src/login.rs)', '  ⎿ Read 84 lines', '● Update(src/login.rs)', '  ⎿ Updated src/login.rs with 12 additions and 3 removals', '● Bash(cargo test -p app-core)', '  ⎿ test result: ok. 12 passed; 0 failed', '● Bash(cargo clippy)', '  ⎿ Finished `dev` profile', '', '● Done. The token now refreshes 60 s early; cargo test passes (12 tests). One question:', '  should a failed refresh retry, or sign the person out?', '', '─'.repeat(94), '❯ '],
  phone: ['● Read(src/login.rs)', '● Update(src/login.rs)', '  ⎿ Updated src/login.rs with', '    12 additions and 3 removals', '● Running cargo test…', '  test login::rejects_expired ok', '  test login::refreshes_token ok', '● Bash(cargo clippy)', '', '● Done. The token now refreshes 60 s', '  early; cargo test passes (12', '  tests). One question: should a', '  failed refresh retry, or sign the', '  person out?', '', '❯'],
};

/** claude's agent, in Conversation. */
async function conversing(at: At) {
  await agentOpen(at, 'claude');
  await at.page.getByRole('tab', { name: 'Conversation' }).first().click();
  await expect(at.page.getByText('Refresh the token before it expires, not after')).toBeVisible();
}

/** The sample of the cards of agents across projects: gl with codex at work and
 * claude ready, openbox with claude waiting for you. */
const GL_CODEX = 'a0c1d2e3f4a5-0';
const OPENBOX_CLAUDE = 'b0c1d2e3f4a5-0';
function across(): ReturnType<typeof atlas> {
  const since = Date.now() - 120_000;
  const agents: Agent[] = [
    { agent: GL_CODEX, project: 'gl', harness: 'codex', title: 'Codex', turn: 'working', running: true, since },
    { agent: 'a0c1d2e3f4a5-1', project: 'gl', harness: 'claude', title: 'Claude Code', turn: 'ready', running: true, since },
    { agent: OPENBOX_CLAUDE, project: 'openbox', harness: 'claude', title: 'Claude Code', turn: 'waiting', running: true, since },
  ];
  const rows = [{ ...sessionOf(agents[0], 'health endpoint'), at: at(11, 31) }, { ...sessionOf(agents[1]), at: at(11, 2) }, { ...sessionOf(agents[2], 'billing export'), at: at(11, 29) }];
  const tree = [project('gl', rows.slice(0, 2), {}, { open: 1 }), project('openbox', rows.slice(2), {}, { open: 2 })];
  return { ...atlas(), agents, tree, harnesses: [] };
}
/** The across sample as cards 14.1 and 14.2 draw it: gl's agents named by what they were asked, and its team
 * genre-watch at a test round, its lead and its researcher each in a pane. */
function acrossTeams(): ReturnType<typeof atlas> {
  const a = across();
  const since = Date.now() - 120_000;
  const gl = a.tree.find((t) => t.project === 'gl')!;
  gl.agents.rows[0].title = 'add a retry with backoff to the uploader';
  gl.agents.rows[1] = { ...gl.agents.rows[1], title: 'why does CI fail on main', at: at(10, 52) };
  const team: Agent[] = [
    { agent: 'a0c1d2e3f4a5-2', project: 'gl', harness: 'claude', title: 'Claude Code', turn: 'ready', running: true, since },
    { agent: 'a0c1d2e3f4a5-3', project: 'gl', harness: 'claude', title: 'Claude Code', turn: 'working', running: true, since },
  ];
  a.agents.push(...team);
  gl.agents.rows.push(...team.map((t) => ({ ...sessionOf(t, 'Do the day’s round.'), at: at(10, 31) })));
  const view = {
    weave: 'genre-watch', running: true, trial: true, files: [], problems: [], making: null,
    team: { does: 'Looks at what other games in our genre ship', on: [] },
    agents: [{ ...teamAgent('lead', 'Claude Code', 'idle', [2]), role: 'lead' }, teamAgent('researcher', 'Claude Code', 'working', [3])],
    rows: { rows: [teamRow('lead', 'lead', { app: 'Claude Code', pane: 2 }), teamRow('step', 'researcher', { app: 'Claude Code', mark: 'working', pane: 3 }), ...runEnd()], edges: [line(1, 2), line(2, 3)], lanes: 1 },
    items: {}, staged: [], queued: [], triggers: [], cards: [],
  };
  return { ...a, weaves: { gl: [view] } };
}
const ACROSS: Record<string, string[]> = {
  [GL_CODEX]: ['● Running cargo test…', '  test health::answers_200 ... ok', '  test health::reports_version ... ok', '', '✻ Working… (esc to interrupt)', '', '›'],
  [OPENBOX_CLAUDE]: ['● Write(src/billing.rs)', '  Do you want to make this edit to billing.rs?', BLUE('  ❯ 1. Yes'), "    2. Yes, and don't ask again this session", '    3. No, and tell Claude what to do differently'],
};
/** The across sample with twelve agents, a tab strip that overflows: each project runs every harness once. */
function many(): ReturnType<typeof atlas> {
  const a = across();
  const since = Date.now() - 120_000;
  const more: [string, string, string][] = [['gl', 'agy', 'Antigravity'], ['gl', 'grok', 'Grok'],
    ['openbox', 'codex', 'Codex'], ['openbox', 'agy', 'Antigravity'], ['openbox', 'grok', 'Grok'],
    ['docs', 'claude', 'Claude Code'], ['docs', 'codex', 'Codex'], ['docs', 'agy', 'Antigravity'], ['docs', 'grok', 'Grok']];
  a.tree.push(project('docs', [], {}, { open: 0 }));
  more.forEach(([name, harness, title], n) => {
    const agent: Agent = { agent: `d0c1d2e3f4a5-${n}`, project: name, harness, title, turn: 'ready', running: true, since };
    a.agents.push(agent);
    const p = a.tree.find((t) => t.project === name)!;
    p.agents.rows.push({ ...sessionOf(agent), at: at(11, 40 + n) });
    p.agents.running += 1;
  });
  return a;
}
/** The across sample with docs' codex and claude running too. */
function withDocs(): ReturnType<typeof atlas> {
  const a = across();
  const since = Date.now() - 120_000;
  a.agents.push(
    { agent: 'c0c1d2e3f4a5-0', project: 'docs', harness: 'codex', title: 'Codex', turn: 'ready', running: true, since },
    { agent: 'c0c1d2e3f4a5-1', project: 'docs', harness: 'claude', title: 'Claude Code', turn: 'ready', running: true, since },
  );
  return a;
}
const tab = (at: At, name: string) => at.page.getByRole('navigation', { name: 'Tabs' }).getByRole('button', { name: new RegExp(`^${name}`) });
/** Pick an item of the layout menu of the pane holding that tab. */
async function layout(at: At, item: string, holding: string) {
  // Split, the layout is for the pane you are in, from the bar above the panes.
  await tab(at, holding).click();
  await at.page.getByRole('button', { name: 'Layout', exact: true }).first().click();
  await at.page.getByRole('menuitem', { name: item, exact: true }).click();
}
/** The pane you are in, active, as the cards draw it: the bar reads Ask · Keys. */
const inPane = (at: At) => at.page.locator('.pane-box--current, .panes:not(.panes--many) .pane-box').first().getByLabel('The agent', { exact: true }).click();
/** As the two-pane card lays them out: gl's two on the left, gl · codex shown; openbox · claude on the right, the pane you are in. */
async function twoPanes(at: At) {
  await tree(at);
  await item(at, 'claude · billing export').click();
  await layout(at, 'Split right', 'openbox · claude');
  await tab(at, 'gl · codex').click();
  await tab(at, 'openbox · claude').click();
  await drawn(at, GL_CODEX);
  await drawn(at, OPENBOX_CLAUDE);
  await inPane(at);
}
/** Draw the cards' lines on an agent's screen, once it is watched. */
async function drawn(at: At, agent: string) {
  const beside = (m?: Record<string, unknown>) => [m?.also ?? []].flat() as { agent?: string }[];
  const watched = (m?: Record<string, unknown>) => m?.agent === agent || beside(m).some((a) => a.agent === agent);
  await expect.poll(() => watched(at.machine.of('watch').at(-1))).toBe(true);
  at.machine.send({ type: 'screen', agent, seq: 1, full: true, rows: 30, cols: 60, bytes: Buffer.from(ACROSS[agent].join('\r\n')).toString('base64') });
}

/** The 17 cards' Ask sheet: a rule or practice as the machine offers it. */
const rule = (id: string, label: string, text: string) => ({ id, label, text, family: null, layer: 'practice' });
const PLAN = { slug: 'build-number', path: 'plans/build-number/plan.md', title: 'Build number' };
const ROUTES = ['native_goal', 'native_plan', 'native_direct'];
const PRACTICES = [
  rule('practice.yagni', 'YAGNI', 'Add a capability only when a present requirement needs it; leave out options, parameters, and extension points that nobody has asked for.'),
  rule('practice.testing_pyramid', 'Testing Pyramid', 'Write the failing test from the requirement first and make it pass with the smallest change.'),
  rule('practice.knuth', 'Knuth', 'Do not optimize on suspicion; measure first, and optimize the measured bottleneck only.'),
  rule('practice.kiss', 'KISS', 'Write readable code: choose clear names and short functions.'),
  rule('practice.dry', 'DRY', 'Keep one source for each piece of knowledge.'),
];
/** 17.1: the route, plan and practices picked for the words. */
const SHEET = {
  routes: ROUTES, route: 'native_goal', tasks: ['implement'], task: 'implement', plan: PLAN, plans: [PLAN],
  route_rules: [
    rule('claude.step_loop', 'Step Loop', 'Work the plan’s steps one at a time, in its order.'),
    rule('claude.done_check', 'Done Check', 'Show each check as you run it: the command and its result.'),
  ],
  practices: PRACTICES, proposed: null, senses: false,
};
/** 17.22: no route picked for the words; two practices proposed of nine. */
const UNSURE = {
  ...SHEET, route: null, plan: null, route_rules: [], senses: true, proposed: ['practice.root_cause', 'practice.testing_pyramid'],
  practices: [rule('practice.root_cause', 'Root Cause', 'Prove the failing mechanism and remove it; no retries, watchdogs or restarts that hide it.'), ...PRACTICES,
    rule('practice.postel', 'Postel', 'Be strict in what you produce.'), rule('practice.hyrum', 'Hyrum', 'Treat every observable behaviour as relied on.'), rule('practice.gall', 'Gall', 'Grow a working simple system.')],
};
/** 17.13: a fix's sheet, for codex. */
const FIX_SHEET = {
  ...SHEET, plan: null, plans: [], route_rules: [], proposed: null,
  practices: [rule('practice.minimal_diff', 'Minimal diff', 'For a fix, change only what the fix needs.'), rule('practice.verify', 'Verify', 'Run the checks before you say it is done.')],
};
const UNKNOWN = 'The health check sometimes says the build is unknown. Can you look at it?';
/** 17.2: the exact prompt RingFrame composed. */
const PROMPT = `/goal ${BUILD}\n\nPlan: plans/build-number/plan.md\n\nRules:\nWhile implementing:\n- YAGNI: Add a capability only when a present requirement needs it; leave out options, parameters, and extension points that nobody has asked for, and remove code that no current path uses.\n- Testing Pyramid: Write the failing test from the requirement first and make it pass with the smallest change.\n- Knuth: Do not optimize on suspicion; measure first, and optimize the measured bottleneck only.\nFor this route:\n- Step Loop: Work the plan's steps one at a time, in its order.\n- Done Check: Show each check as you run it: the command and its result.`;

/** Ask, over claude's view, with these words, to claude. */
async function asked(at: At, words: string) {
  await askOpen(at);
  await sheet(at).getByRole('textbox').fill(words);
  if (at.wide) await sendTo(at, 'claude');
}

/** A dialog the machine stages for an act, which types nothing; its yes as it names it. */
const staged = (agent: string, what: string, why: string, go: { word: string; warn: boolean }) => (m: Record<string, unknown>) => [
  { type: 'pending', id: 'pnd_1', agent, what, why, text: '', sends: null, go },
  { type: 'ok', req: m.req, pending: 'pnd_1' },
];

/** The Eval dialog of a large change (17.32, 17.33): most of it committed data. */
const largeEval = (m: Record<string, unknown>) => staged(CODEX, 'Eval this work?', 'health endpoint · 2 Asks\nClaude Code reads the whole change against what you asked, and reads again only where it is unsure.\nNothing is typed into the agent’s pane.', { word: 'act.eval', warn: false })(m)
  .map((o) => (o.type === 'pending' ? { ...o, reads: {
    since: 'ask', when: '2026-11-08T10:00:00Z', commits: 52, files: 13852, skipped: {},
    folder: 'research/papers/to-err-is-agentic/evidence/', folder_files: 13708, large: true,
  } } : o));

/** health endpoint's Details, as 17.4–17.17 draw it: two Asks, Eval 2, and its Seal or none. */
const ALIGNED = { step: 'eval', eval: 'evl_2', n: 2, report: reportOf('nothing'), aside: 'read 11:20 · Nothing to look at · 5 settled' } as const;
const DRIFTED = { step: 'eval', eval: 'evl_2', n: 2, report: reportOf('found'), aside: 'read 11:20 · 1 thing to look at · 4 settled' } as const;
const health = (status: WorkRow['status'], judged: Step, sealed: Step | null, offers?: ('follow_up' | 'undo')[]): UnitDetail => ({
  unit: 'ask_3', title: 'health endpoint', harness: 'codex', status, aside: '2 Asks · codex · since 10:52',
  steps: [
    { step: 'ask', unit: 'ask_3', title: 'Add a health endpoint that reports the build number', follow_up: false, aside: 'codex · sent 10:52' },
    { step: 'ask', unit: 'ask_5', title: 'Return 503 while the database is down', follow_up: true, aside: 'codex · sent 11:04' },
    judged, sealed ?? { step: 'not_sealed' },
  ],
  follows: 'evl_2', eval: null, seal: null, ...(offers ? { offers } : {}),
});
/** 17.25, 17.26: weft alone, codex at work on health endpoint, and the two works the cards draw. */
const waiting = () => {
  const s = withTree((t) => {
    t.splice(1);
    t[0].needs = 0;
    t[0].agents = { ...t[0].agents, running: 1, ended: 0, earlier: 0, rows: t[0].agents.rows.filter((r) => r.agent === CODEX) };
    t[0].work = { units: t[0].work.units.filter((u) => u.unit === 'ask_3' || u.unit === 'ask_4'), earlier: 0 };
  });
  return { ...s, agents: s.agents.filter((a) => a.agent === CODEX) };
};
/** The sample with health endpoint sealed. */
const sealedAs = (decision: string) => () => withTree((t) => (t[0].work.units[1].status = { state: 'sealed', decision }));
/** 17.13: a follow-up's words, from what Eval 2 found. */
const REMEDY = { words: 'Fix what the last Eval found:\n- not met: Return 503 while the database is down\n- unexplained change: src/db/pool.rs rewrites the retry loop', eval: 'evl_2', n: 2 };
/** 17.17: the commits Undo offers, newest first, down to where the work started. */
const COMMITS = ([
  ['e81b7c2', 'Return 503 while the database is down', '11:18'],
  ['a40c9f3', "Fix the probe's timeout", '11:17'],
  ['2d8e6b1', 'Retry the database probe once before answering 503, with a short back-off so a blip does not page anyone', '11:16'],
  ['c03f5aa', "Log the health check's database probe", '11:15'],
  ['91d4e07', 'Wire the build number into the release script', '11:11'],
  ['5be2a19', "Test the health endpoint's JSON", '11:07'],
  ['7ab3d10', 'Add a health endpoint that reports the build number', '11:02'],
  ['4f2a9c1', 'Tidy the router before the health work', '10:49'],
] as const).map(([short, subject, when]) => ({ id: `${short}${'0'.repeat(33)}`, short, subject, when, start: short === '4f2a9c1' }));
/** 17.18: the Done list, parked first. */
const DONE_ROWS = ([
  ['readme fix', 'claude', 'parked', 'waiting on something', 'aligned', '2026-10-24T09:40:00Z', true],
  ['health endpoint', 'codex', 'rejected', 'broke something', 'drifted', '2026-10-25T11:32:00Z', false],
  ['build number', 'codex', 'accepted', null, 'aligned', '2026-10-25T10:40:00Z', false],
  ['login redirect', 'claude', 'dropped', 'superseded', 'incomplete', '2026-10-24T16:10:00Z', false],
  ['rate limit headers', 'codex', 'rejected', 'not what I asked', 'drifted', '2026-10-23T15:02:00Z', false],
  ['telemetry opt-out', 'claude', 'accepted', null, 'aligned', '2026-10-23T10:12:00Z', false],
  ['session timeout', 'codex', 'accepted', null, 'aligned', '2026-10-22T14:30:00Z', false],
  ['dark mode tokens', 'claude', 'rejected', 'wrong approach', 'drifted', '2026-10-21T11:05:00Z', false],
  ['retry the upload', 'codex', 'accepted', null, 'aligned', '2026-10-20T09:15:00Z', false],
] as const).map(([title, harness, decision, reason, verdict, when, parked], i) => ({
  unit: title === 'health endpoint' ? 'ask_3' : `ask_d${i}`, title, harness, decision, reason,
  report: reportOf(({ aligned: 'nothing', drifted: 'found', incomplete: 'unsettled' } as const)[verdict]), at: when, parked,
}));
/** 17.6, 6.7: the Eval's one judge at work. */
const judging = () => {
  const s = atlas();
  const since = Date.now() - 60_000;
  s.agents.push({ agent: 'j0b1c2d3e4f5-1', project: 'weft', harness: 'claude', title: 'Claude', turn: 'working', running: true, since, judge: 'evl_3' } as Agent);
  return s;
};

// 20 · Teams. The sample's work: each item by its root Ask, named in WORK.
const unitRow = (unit: string, title: string, state: 'asked' | 'asking' = 'asked'): WorkRow =>
  ({ unit, title, harness: 'claude', status: { state }, asks: 1, eval: null, seal: null });
const TEAM_UNITS = [unitRow('ask_t1', 'Missing PROD stop'), unitRow('ask_t2', 'Fill check skip'), unitRow('ask_t3', 'Retention job'), unitRow('ask_t4', 'Cache warmup')];
const GAME_UNITS = [unitRow('ask_g3', 'Battle-pass prices'), unitRow('ask_g1', 'Round · Nov 30'), unitRow('ask_g4', 'Patch notes digest'), unitRow('ask_g2', 'Round · Nov 29'), unitRow('ask_g0', 'Round · Nov 28')];
const NOTES_UNITS = [unitRow('ask_n1', 'Notes for #412'), unitRow('ask_n2', 'Notes for #409')];
const teamAgent = (name: string, title: string, state: string, panes: number[], more: Record<string, unknown> = {}) => ({
  name, role: null, state, panes, file: `agents/${name}.md`, does: '',
  execution: { harness: title === 'Codex' ? 'codex' : 'claude', title, model: null, effort: null, route: null, repos: ['.'], needs_me: false },
  ...more,
});
/** The next 09:00 where the browser is, as the machine says a trigger's next time. */
function nextAt(hour: number): number {
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/** When something was issued, where the browser is: `back` days ago at `hour`:`minute`. */
function today(hour: number, minute = 0, back = 0): number {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  d.setDate(d.getDate() - back);
  return d.getTime();
}
/** A team row as the machine lays it out (weft-core `weave::rows`). */
const teamRow = (kind: string, agent: string | null, more: Record<string, unknown> = {}) => ({
  kind, agent, app: null, mark: null, pane: null, lane: kind === 'lead' ? null : 0, for_each: null, back: null, after: [], changed: false, missing: false, auto: false, ...more,
});
/** The run's end after row `last`: Eval, then Seal. */
const runEnd = (eval_ = false) => [teamRow('eval', null, { auto: eval_ }), teamRow('seal', null)];
const line = (from: number, to: number, back = false) => ({ from, to, back });
/** 20.1: game research at work — scout, then an analyst for each rival, a pricer and a listener side by side, a
 * designer who waits for the three, a critic whose findings go back to it, and its coach; four runs at once, one of
 * them ready for your review. */
function gameView(): Record<string, any> {
  const agents = [
    { ...teamAgent('lead', 'Claude Code', 'working', [1]), role: 'lead' },
    teamAgent('scout', 'Codex', 'working', [2]),
    teamAgent('analyst', 'Antigravity', 'working', [3]),
    teamAgent('pricer', 'Grok Build', 'idle', [4]),
    teamAgent('listener', 'Claude Code', 'working', [5]),
    teamAgent('designer', 'Claude Code', 'idle', []),
    teamAgent('critic', 'Codex', 'idle', []),
    { ...teamAgent('coach', 'Claude Code', 'idle', []), role: 'coach', execution: { ...teamAgent('coach', 'Claude Code', 'idle', []).execution, effort: 'high' } },
  ];
  const ago = (minutes: number) => Date.now() - minutes * 60_000;
  const done = (agent: string, copies = 1) => ({ agent, mark: 'done', copies });
  const working = (agent: string, copies = 1) => ({ agent, mark: 'working', copies });
  return {
    weave: 'game-research', running: true, trial: false, folder: '.fab7/weaves/game-research', problems: [], files: [],
    team: {
      does: 'Looks at what rival games ship each day and proposes features for ours', you_decide: 'within_limits', starts_work: true,
      on: [{ every: '1d', say: 'Do the day’s round.', next: nextAt(9) }, { at: '15:00', zone: 'Europe/Paris', days: ['mon', 'tue', 'wed', 'thu', 'fri'], say: 'Check the patch notes.' }],
      steps: [{ agent: 'scout' }, { agent: 'analyst', after: ['scout'], for_each: 'rival' }, { agent: 'pricer', after: ['scout'] }, { agent: 'listener', after: ['scout'] }, { agent: 'designer', after: ['analyst', 'pricer', 'listener'] }, { agent: 'critic', after: ['designer'], back: 'designer' }],
      auto_eval: false, auto_coach: false,
    },
    agents,
    rows: {
      rows: [
        teamRow('lead', 'lead', { app: 'Claude Code', mark: 'working', pane: 1, items: ['ask_g3'] }),
        teamRow('step', 'scout', { app: 'Codex', mark: 'working', pane: 2, at_work: 1, items: ['ask_g3'] }),
        teamRow('step', 'analyst', { app: 'Antigravity', mark: 'working', pane: 3, for_each: 'rival', after: ['scout'], at_work: 3, items: ['ask_g1'] }),
        teamRow('step', 'pricer', { app: 'Grok Build', mark: 'idle', pane: 4, lane: 1, after: ['scout'] }),
        teamRow('step', 'listener', { app: 'Claude Code', mark: 'working', pane: 5, lane: 2, after: ['scout'], at_work: 1, items: ['ask_g1'] }),
        teamRow('step', 'designer', { app: 'Claude Code', after: ['analyst', 'pricer', 'listener'], queued: [{ item: 'ask_g1', why: 'after', after: ['analyst'] }] }),
        teamRow('step', 'critic', { app: 'Codex', mark: 'idle', after: ['designer'], back: 'designer' }),
        teamRow('eval', null, { waiting: 1, items: ['ask_g2'] }),
        teamRow('seal', null),
        teamRow('coach', 'coach', { app: 'Claude Code', mark: 'idle' }),
      ],
      edges: [line(1, 2), line(1, 3), line(1, 4), line(2, 5), line(3, 5), line(4, 5), line(5, 6), line(6, 5, true), line(6, 7), line(7, 8)],
      lanes: 3,
    },
    // Oldest first: WORK lists the newest first.
    items: {
      ask_g2: { from: 'every', state: 'ready', said: 'ready, critic found nothing to send back', at: today(9, 0, 1), ready_at: today(18, 2, 1), steps: [{ ask: 'ask_g2', agent: 'critic', pane: 6, state: 'reported', why: null, reply: null }] },
      ask_g4: { from: 'at', state: 'working', said: 'the patch is announced, not live; scout checks again at 15:00', at: today(8, 10), steps: [{ ask: 'ask_g4', agent: 'scout', pane: 2, state: 'reported', why: null, reply: null }] },
      ask_g1: { from: 'every', state: 'working', said: 'three rivals shipped, one analyst each; pricer and listener alongside', at: today(9), steps: [{ ask: 'ask_g5', agent: 'analyst', pane: 3, state: 'delivered', sent_at: ago(12), why: null, reply: null }, { ask: 'ask_g6', agent: 'listener', pane: 5, state: 'delivered', sent_at: ago(8), why: null, reply: null }] },
      ask_g3: { from: 'person', state: 'working', said: "scout finds the three rivals' current passes, then pricer compares", at: today(12, 40), steps: [{ ask: 'ask_g3', agent: 'scout', pane: 2, state: 'delivered', sent_at: ago(4), why: null, reply: null }] },
    },
    // Newest first, as the machine says them.
    work: [
      { item: 'ask_g3', state: 'working', at_work: 1, needs: 0, stage: [[working('scout')]], next: { agent: 'pricer', after: [], why: null }, wake: null },
      { item: 'ask_g1', state: 'working', at_work: 4, needs: 0, stage: [[done('scout')], [working('analyst', 3), done('pricer'), working('listener')]], next: { agent: 'designer', after: ['analyst'], why: 'after' }, wake: null },
      { item: 'ask_g4', state: 'pending', at_work: 0, needs: 0, stage: [[done('scout')]], next: null, wake: today(15) },
      { item: 'ask_g2', state: 'review', at_work: 0, needs: 0, stage: [[done('scout')], [done('analyst', 3), done('pricer'), done('listener')], [done('designer')], [done('critic')]], next: null, wake: null },
    ],
    wakes: [{ item: 'ask_g4', at: today(15), text: "waits for the store's 15:00 update" }],
    coach: { pane: null, round: false, at: today(10, 0, 2), reads_from: 0, issues: [], changes: [{ commit: 'c3', line: 'analyst reads the patch notes first', at: today(10, 0, 2), undone: false, before: { stall: 4 }, after: { stall: 1 } }] },
    went_wrong: [],
    staged: [], queued: [], triggers: [], cards: [],
    making: null,
  };
}
/** game research as cards 20.5, 20.9 and 20.10 draw it: a lead, a researcher, and a checker whose findings go
 * back to the researcher. `marks`: the lead's, the researcher's and the checker's. */
function smallGame(marks: (string | null)[] = [null, null, null], more: Record<string, unknown>[] = [{}, {}, {}]): Record<string, any> {
  return {
    ...gameView(),
    team: { ...gameView().team, steps: [{ agent: 'researcher' }, { agent: 'checker', after: ['researcher'], back: 'researcher' }] },
    agents: [{ ...teamAgent('lead', 'Claude Code', 'working', [1]), role: 'lead' }, teamAgent('researcher', 'Claude Code', 'working', [2]), teamAgent('checker', 'Codex', 'idle', [])],
    rows: {
      rows: [
        teamRow('lead', 'lead', { app: 'Claude Code', mark: marks[0], ...more[0] }),
        teamRow('step', 'researcher', { app: 'Claude Code', mark: marks[1], ...more[1] }),
        teamRow('step', 'checker', { app: 'Codex', mark: marks[2], after: ['researcher'], back: 'researcher', ...more[2] }),
        ...runEnd(),
      ],
      edges: [line(1, 2), line(2, 1, true), line(2, 3), line(3, 4)],
      lanes: 1,
    },
    items: {}, cards: [],
  };
}
/** delivery at work, with no lead running: what the daemon still puts in front of you. Its lead picks who works. */
function deliveryView(): Record<string, any> {
  const now = Date.now();
  const names = ['builder', 'reviewer', 'observer', 'promoter'];
  const apps = ['Claude Code', 'Codex', 'Codex', 'Claude Code'];
  return {
    weave: 'delivery', running: true, trial: false, folder: '.fab7/weaves/delivery', problems: [], files: [],
    team: {
      does: 'Fixes the bugs assigned to you on your board · you decide each step', you_decide: 'each_step', starts_work: true,
      on: [{ watch: 'your board', every: '10m', next: now + 2 * 60_000 }, { every: '30m', say: 'observation round', next: now + 12 * 60_000 }],
      limits: { agents_at_once: 2, steps_per_item: 4, silent_after: '10m' },
      auto_eval: true, learn: true,
    },
    agents: [
      { ...teamAgent('lead', 'Claude Code', 'working', [11]), role: 'lead' },
      teamAgent('builder', 'Claude Code', 'working', [12, 13]),
      teamAgent('reviewer', 'Codex', 'idle', []),
      teamAgent('observer', 'Codex', 'idle', []),
      teamAgent('promoter', 'Claude Code', 'idle', []),
    ],
    rows: {
      rows: [
        teamRow('lead', 'lead', { app: 'Claude Code', mark: 'working', pane: 11 }),
        ...names.map((n, i) => teamRow('step', n, { app: apps[i], mark: i === 0 ? 'working' : 'idle', pane: i === 0 ? 13 : null })),
        ...runEnd(true),
      ],
      edges: [line(5, 6)],
      lanes: 1,
    },
    items: {
      ask_t3: { from: 'board', state: 'working', said: null, at: today(12, 10), steps: [{ ask: 'ask_t3', agent: 'builder', pane: 13, state: 'reported', why: null, reply: null }] },
      ask_t2: { from: 'board', state: 'ready', said: 'ready, the reviewer found nothing wrong', at: today(11, 40), steps: [{ ask: 'ask_t2', agent: 'reviewer', pane: 4, state: 'reported', why: null, reply: null }] },
      ask_t1: { from: 'board', state: 'working', said: null, at: today(11, 5), steps: [{ ask: 'ask_t1', agent: 'builder', pane: 12, state: 'reported', why: null, reply: null }] },
    },
    staged: [], queued: [], triggers: [], cards: [], making: null,
  };
}
/** 20.7: a step waiting for your yes, the lead gone, and every healing card, newest first. */
function healingView(): Record<string, any> {
  const v = deliveryView();
  v.agents[0].state = 'stopped';
  v.agents[0].panes = [];
  v.agents[1].state = 'stopped_twice';
  v.agents[3].state = 'silent';
  v.rows.rows[0] = { ...v.rows.rows[0], mark: 'needs_you', pane: null };
  v.rows.rows[1] = { ...v.rows.rows[1], mark: 'needs_you', pane: 12 };
  v.rows.rows[2] = { ...v.rows.rows[2], mark: 'needs_you', pane: 4 };
  v.rows.rows[3] = { ...v.rows.rows[3], mark: 'needs_you', pane: 6 };
  v.items.ask_t4 = { from: 'board', state: 'working', said: null, at: today(11, 50), steps: [{ ask: 'ask_t4', agent: 'reviewer', pane: 4, state: 'unproven', why: null, reply: null }] };
  v.staged = [{ id: 'delivery/st-1', agent: 'builder', item: 'ask_t3', text: 'A plan for Retention job\n1. Add the job…', why: 'you_decide', at: today(12, 40) }];
  v.cards = [
    { id: 'delivery/c-3', kind: 'lead_gone', at: today(12, 22) },
    { id: 'delivery/c-4', kind: 'exited', item: 'ask_t1', pane: 12, last: '…', at: today(12, 20) },
    { id: 'delivery/c-5', kind: 'stalled', item: 'ask_t2', step: 'ask_t2', pane: 6, at: today(12, 2) },
    { id: 'delivery/c-7', kind: 'watch_failed', watch: 'your board', why: 'gh: not logged in to github.com', at: today(11, 30) },
  ];
  return v;
}
/** 20.7: game research held: one analyst's step failed, listener's agent app asks, Battle-pass prices held behind
 * them, the patch notes pending, a round waiting for review; delivery stopping. */
function heldView(): Record<string, any> {
  const v = gameView();
  v.held = true;
  v.agents[0].state = 'idle';
  v.agents[1].state = 'idle';
  v.rows.rows[0] = { ...v.rows.rows[0], mark: null, items: [] };
  v.rows.rows[1] = { ...v.rows.rows[1], mark: 'idle', at_work: 0, items: [] };
  v.rows.rows[2] = { ...v.rows.rows[2], mark: 'needs_you', at_work: 0 };
  v.rows.rows[5] = { ...v.rows.rows[5], queued: [{ item: 'ask_g1', why: 'held', after: [] }] };
  v.items.ask_g1.steps = [
    { ask: 'ask_g5', agent: 'analyst', pane: 3, state: 'failed', cause: 'API error 529, overloaded', sent_at: today(12, 19), why: null, reply: null },
    { ask: 'ask_g6', agent: 'listener', pane: 5, state: 'delivered', sent_at: today(12, 26), why: null, reply: null },
  ];
  v.items.ask_g3.steps[0].state = 'reported';
  v.work[0] = { ...v.work[0], state: 'held', at_work: 0, stage: [[{ agent: 'scout', mark: 'done', copies: 1 }]], next: { agent: 'pricer', after: [], why: 'held' } };
  v.work[1] = { ...v.work[1], state: 'held', at_work: 0, needs: 2, stage: [[{ agent: 'scout', mark: 'done', copies: 1 }], [{ agent: 'analyst', mark: 'done', copies: 2 }, { agent: 'analyst', mark: 'failed', copies: 1 }, { agent: 'pricer', mark: 'done', copies: 1 }, { agent: 'listener', mark: 'working', copies: 1 }]], next: { agent: 'designer', after: [], why: 'held' } };
  v.cards = [
    { id: 'game-research/c-11', kind: 'asks_you', agent: 'listener', item: 'ask_g1', pane: 5, text: 'Allow it to fetch the store pages?', at: today(12, 34) },
    { id: 'game-research/c-10', kind: 'failed', item: 'ask_g1', step: 'ask_g5', pane: 3, why: 'exited', at: today(12, 31) },
  ];
  return v;
}
const RESEARCH_VIEW = { weave: 'research', running: false, team: { does: 'Answers from sources', on: [] }, agents: [], rows: { rows: [], edges: [], lanes: 1 }, items: {}, staged: [], cards: [], files: [], problems: [], making: null };
/** 20.8: one agent, no lead, its decisions in WORK; its Eval runs on its own. */
function notesView(): Record<string, any> {
  const now = Date.now();
  return {
    weave: 'release-notes', running: true, trial: false, files: [], problems: [],
    team: { does: 'Drafts the notes for each merged change', on: [{ watch: 'merges', every: '5m', next: now + 5 * 60_000 }, { every: '7d', say: 'Do the week’s round.', next: now + 3 * 86_400_000 - 60_000 }], auto_eval: true },
    agents: [teamAgent('writer', 'Codex', 'working', [7])],
    rows: { rows: [teamRow('step', 'writer', { app: 'Codex', mark: 'working', pane: 7 }), ...runEnd(true)], edges: [line(0, 1), line(1, 2)], lanes: 1 },
    items: {
      ask_n2: { from: 'merges', state: 'ready', said: 'left out the internal refactor, users see no change', at: today(16, 40, 1), steps: [{ ask: 'ask_n2', agent: 'writer', pane: 7, state: 'reported', why: null, reply: null }] },
      ask_n1: { from: 'merges', state: 'working', said: null, at: today(9, 2), steps: [{ ask: 'ask_n1', agent: 'writer', pane: 7, state: 'delivered', why: null, reply: null }] },
    },
    staged: [], queued: [], triggers: [], cards: [], making: null,
  };
}
/** 20.10: game research made in a pane and never saved: a draft, which never runs. */
function draftView(): Record<string, any> {
  const agents = [{ ...teamAgent('lead', 'Claude Code', 'stopped', []), role: 'lead' }, teamAgent('researcher', 'Claude Code', 'stopped', []), teamAgent('checker', 'Codex', 'stopped', [])];
  return { ...smallGame(), running: false, draft: true, agents };
}
/** 20.9: the draft in its test round: the lead decided, the researcher at work, the checker not asked yet. */
function roundView(pane: number): Record<string, any> {
  const v = smallGame(['working', 'working', 'not_asked'], [{ pane: 1 }, { pane: 2 }, {}]);
  const started = new Date();
  started.setHours(10, 31, 0, 0);
  return {
    ...v, draft: true, trial: true, cards: [],
    lead: { pane: 1, since: started.getTime(), received: true },
    items: { ask_r1: { from: 'test', state: 'working', said: 'research first, then the check', at: started.getTime(), steps: [{ ask: 'ask_r1', agent: 'researcher', pane: 2, state: 'delivered', why: null, reply: null }] } },
    making: { pane, kind: 'new', files: { 'team.md': 'new', 'agents/lead.md': 'new', 'agents/researcher.md': 'new', 'agents/checker.md': 'new' }, ready: true, testing: true },
  };
}
/** 20.12: the bell's Notifications: claude and delivery's reviewer waiting, a step staged, the lead gone, a round
 * ready; read, an older round, the healing cards and codex's wait. */
function noticesSample() {
  const s = withTeams(() => {
    const v = healingView();
    v.agents[2].panes = [14];
    for (const c of v.cards) if (c.kind !== 'lead_gone') c.read = true;
    const game = gameView();
    game.cards = [{ id: 'game-research/c-4', kind: 'coach_off', at: today(11, 50) }];
    return [game, v];
  }, GAME_UNITS)();
  const codex = s.agents.find((a) => a.harness === 'codex' && a.turn === 'ended')!;
  Object.assign(codex, { turn: 'waiting', read: true, since: today(16, 10, 3) });
  s.agents.push({ agent: '3f9a1c07b2de-14', project: 'weft', harness: 'codex', title: 'Codex', turn: 'waiting', running: true, since: today(12, 31) });
  return s;
}
/** The machine with these teams in weft, their work in its tree, and four agent apps to start. */
const withTeams = (weaves: () => Record<string, unknown>[], units: WorkRow[] = TEAM_UNITS) => () => {
  const s = withTree((t) => t[0].work.units.unshift(...units));
  const harnesses = ['claude', 'codex', 'grok', 'agy'].map((harness) => ({ project: 'weft', harness, title: harness }));
  return { ...s, harnesses: [...harnesses, ...s.harnesses.filter((h) => h.project !== 'weft')], weaves: { weft: weaves() } };
};
/** The coach's pane, and what its harness shows: it proposes one change. */
const COACH = 'c4f1e2d3a4b5-8';
const COACHING = {
  wide: ["› Read all the team's work since your last round (Nov 28) and propose one change.", '', '6 runs since Nov 28. The largest group of what went wrong: critic sent', 'pricer back 3 times, each for a price with no source.', '', 'I propose: pricer cites the store page for every price', '(agents/pricer.md). Save applies it; the team picks it up at its next step.'],
  phone: ["› Read all the team's work since your last", '  round (Nov 28) and propose one change.', '', '6 runs since Nov 28. The largest group:', 'critic sent pricer back 3 times, each for', 'a price with no source.', '', 'I propose: pricer cites the store page for', 'every price. Save applies it.'],
};
/** 20.6: game research's coach proposing, after what went wrong since its last round, with its earlier changes. */
const coachSample = () => {
  const s = withTeams(() => {
    const v = gameView();
    v.agents[7].panes = [8];
    v.rows.rows[9].pane = 8;
    v.coach = {
      pane: 8, round: true, at: today(10, 0, 2), reads_from: today(10, 0, 2), issues: [],
      changes: [
        { commit: 'c1', line: 'listener reads Discord too', at: today(10, 0, 8), undone: true, undone_at: today(10, 0, 6), before: {}, after: { stall: 2 } },
        { commit: 'c2', line: 'critic checks one rival at a time', at: today(10, 0, 5), undone: false, before: { send_back: 5 }, after: { send_back: 2 } },
        { commit: 'c3', line: 'analyst reads the patch notes first', at: today(10, 0, 2), undone: false, before: { stall: 4 }, after: { stall: 1 } },
      ],
    };
    v.went_wrong = [
      { kind: 'send_back', count: 3, cases: [{ item: 'ask_g1', agent: 'critic', step: 'ask_g6', text: 'a price with no source', at: today(10) }] },
      { kind: 'stall', count: 1, cases: [{ item: 'ask_g1', agent: 'analyst', step: null, text: null, at: today(9, 40) }] },
      { kind: 'typed', count: 1, cases: [{ item: 'ask_g3', agent: 'scout', step: null, text: null, at: today(12, 50) }] },
    ];
    v.cards = [{ id: 'game-research/c-9', kind: 'proposal', line: 'pricer cites the store page for every price', files: ['agents/pricer.md', 'team.md'], diff: '', at: today(12, 55) }];
    return [v, deliveryView()];
  }, GAME_UNITS)();
  s.agents.push({ agent: COACH, project: 'weft', harness: 'claude', title: 'Claude Code', turn: 'working', running: true, since: today(12, 50) });
  return { ...s, agents: s.agents.map((a) => ({ ...a, read: true })) };
};
/** 20.14: four rounds waiting for review, two whose Eval found nothing, one that found one thing, one with no Eval yet. */
const reviewSample = () => {
  const evaluated = (unit: string, title: string, faults: number): WorkRow => ({ ...unitRow(unit, title), status: { state: 'evaluated', report: { faults, cannot_settle: 0, declared: 0, against_decisions: 0 } } });
  const s = withTeams(() => {
    const v = gameView();
    const ready = (id: string, back: number, said: string) => {
      v.items[id] = { from: 'every', state: 'ready', said, at: today(9, 0, back), ready_at: today(17, 40 + back, back), steps: [{ ask: id, agent: 'critic', pane: 6, state: 'reported', reported_at: today(17, 40 + back, back), why: null, reply: null }] };
      v.work.push({ item: id, state: 'review', at_work: 0, needs: 0, stage: v.work[3].stage, next: null, wake: null });
    };
    ready('ask_g0', 2, 'Two features worth copying: a season-pass preview and a weekly free item. Prices compared for three rivals.');
    ready('ask_g8', 3, 'One feature worth copying.');
    ready('ask_g7', 4, 'Nothing new shipped.');
    v.rows.rows[7] = { ...v.rows.rows[7], waiting: 4, items: ['ask_g7', 'ask_g8', 'ask_g0', 'ask_g2'] };
    return [v, deliveryView()];
  }, [...GAME_UNITS.filter((u) => u.unit !== 'ask_g0'), evaluated('ask_g0', 'Round · Nov 28', 1), evaluated('ask_g8', 'Round · Nov 27', 0), evaluated('ask_g7', 'Round · Nov 26', 0)])();
  return { ...s, agents: s.agents.map((a) => ({ ...a, read: true })) };
};
/** A team's screen: on a desktop its row in TEAMS beside the tree, on a phone its own page. */
async function teamOpen(at: At, name: string) {
  await tree(at);
  await item(at, name).click();
  await expect(at.page.locator('.team-rows')).toBeVisible();
}
/** A screen as tall as its card, so the whole of it is in the picture. */
const tall = (at: At, height: number) => at.page.setViewportSize({ width: at.wide ? 1280 : 390, height });

/** The pane the weave skill runs in, and what its harness shows: one question at a time. */
const MAKER = 'c4f1e2d3a4b5-9';
const INTERVIEW = {
  wide: ['› Use the skill weave.', '', "I'll set the team up with you, one question at a time. What", 'should it do?', '', '› Every day, look at what other games in our genre ship and', '  propose features for ours.', '', 'Got it: a daily round of research, with proposals at the end.', 'Sources first.', '', BLUE('Where should it look each day?'), '  1. Store pages and patch notes of named rivals', BLUE('› 2. Store pages, patch notes, and community threads'), '  3. Something else'],
  phone: ['› Use the skill weave.', '', "I'll set the team up with you, one", 'question at a time. What should it do?', '', '› Every day, look at what other games in', '  our genre ship and propose features', '  for ours.', '', 'Got it: a daily round of research, with', 'proposals at the end. Sources first.', '', BLUE('Where should it look each day?'), '  1. Store pages and patch notes of', '     named rivals', BLUE('› 2. Store pages, patch notes, and'), BLUE('     community threads'), '  3. Something else'],
};
/** The pane making the team once Test started a round of it. */
const TESTING = {
  wide: ['The team reads. Press Test beside this pane to run one round, or', 'Save to keep it.', '', '› Weft: you pressed Test. A round of game-research started with', '  "Do the day’s round." Read it with weft weave status', '  game-research.', '', 'Watching the round. The lead sent the research step first; the', 'checker follows once the report is written.'],
  phone: ['The team reads. Press Test to run one', 'round, or Save to keep it.', '', '› Weft: you pressed Test. A round of', '  game-research started with "Do the', '  day’s round." Read it with weft weave', '  status game-research.', '', 'Watching the round. The lead sent the', 'research step first; the checker follows', 'once the report is written.'],
};
/** New team (20.4): pick claude; at 20.5 Start opens its pane, and the machine names it in the team's view as the
 * weave skill writes the folder; at 20.9 a test round of it runs. */
async function makeTeamAt(at: At, step: 'pick' | 'pane' | 'round') {
  const [agent, first, lines] = [MAKER, 'Every day, look at what other games in our genre ship and propose features for ours.', INTERVIEW];
  const pane = Number(agent.split('-')[1]);
  at.machine.onWeave = (m) => {
    const verb = m.verb as Record<string, unknown>;
    if (verb.verb !== 'make') return [{ type: 'ok', req: m.req, answer: {} }];
    // The harness starts in a new pane, named in the tree by the first line typed in it.
    const a = { agent, project: 'weft', harness: 'claude', title: 'Claude Code', turn: 'working' as const, running: true, since: Date.now() };
    at.machine.agents.push(a);
    at.machine.tree![0].agents.rows.unshift({ ...sessionOf(a, first), at: Date.now() });
    at.machine.send({ type: 'agents', agents: at.machine.agents });
    at.machine.send({ type: 'tree', tree: at.machine.tree });
    const view: Record<string, any> = { ...draftView(), agents: draftView().agents.slice(0, 2) };
    view.rows.rows[2] = { ...view.rows.rows[2], app: null, missing: true, back: null };
    view.rows.edges = [line(1, 2), line(2, 3), line(3, 4)];
    view.making = { pane, kind: 'new', files: { 'team.md': 'new', 'agents/lead.md': 'new', 'agents/researcher.md': 'new' }, ready: false, testing: false };
    setTimeout(() => at.machine.weaveChanged('weft', view), 50);
    return [{ type: 'ok', req: m.req, answer: { pane, change: null } }];
  };
  // Drawn with the DOM: a phone's WebGL screen of a pane opened this late stays blank in the headless browser.
  await drawWithDom(at.page);
  await tree(at);
  await item(at, '+ New team').click();
  await expect(at.page.getByRole('radio', { name: 'claude' })).toBeVisible();
  if (step === 'pick') return;
  await at.page.locator(at.wide ? '.start-bar' : '.tree-bar').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(at.page.locator(at.wide ? '.making-side' : '.making-row')).toBeVisible();
  await expect(at.page.locator(at.wide ? '.making-file' : '.making-row-line').first()).toContainText(at.wide ? 'team.md' : 'lead');
  const shown = step === 'round' ? TESTING : lines;
  const bytes = Buffer.from((at.wide ? shown.wide : shown.phone).join('\r\n')).toString('base64');
  await expect.poll(() => at.machine.of('watch').some((m) => m.agent === agent || (Array.isArray(m.also) && m.also.some((x: { agent: string }) => x.agent === agent)))).toBe(true);
  at.machine.send({ type: 'screen', agent, seq: 1, full: true, rows: at.wide ? 30 : 24, cols: at.wide ? 66 : 47, bytes });
  if (step !== 'round') return;
  at.machine.weaveChanged('weft', roundView(pane));
  await expect(at.page.getByText(at.wide ? 'TEAM · TEST ROUND' : 'researcher working')).toBeVisible();
}

/** Draw these lines on an agent's screen, once it is watched: the desktop's, or the phone's as its narrower screen wraps them. */
async function onScreen(at: At, agent: string, lines: { wide: string[]; phone: string[] }) {
  const watched = (m: Record<string, unknown>) => m.agent === agent || (Array.isArray(m.also) && m.also.some((x: { agent: string }) => x.agent === agent));
  await expect.poll(() => at.machine.of('watch').some(watched)).toBe(true);
  const bytes = Buffer.from((at.wide ? lines.wide : lines.phone).join('\r\n')).toString('base64');
  at.machine.send({ type: 'screen', agent, seq: 1, full: true, rows: 30, cols: at.wide ? 80 : 47, bytes });
}

/** A pane Weft opens: its four steps, those before `now` done; `count` of them for one with no prompt to type. */
function opening(harness: string, now: number, { stuck = false, count = 4 } = {}): NonNullable<Agent['opening']> {
  const steps = [
    { key: 'step.starting', args: { harness } },
    { key: 'step.waiting_ready', args: { agent: harness } },
    { key: 'step.typing_prompt' },
    { key: 'step.waiting_received', args: { agent: harness } },
  ].slice(0, count);
  return { since: Date.now(), stuck, steps: steps.map((s, i) => ({ ...s, state: i < now ? 'done' : i === now ? 'now' : 'next' })) };
}

/** The opening begun `seconds` before the picture is taken, as the card's time reads. */
async function openedFor(at: At, agent: string, seconds: number) {
  const a = at.machine.agents.find((x) => x.agent === agent)!;
  a.opening = { ...a.opening!, since: Date.now() - seconds * 1000 + 400 };
  at.machine.send({ type: 'agents', agents: at.machine.agents });
  await expect(at.page.locator('.pane-opening .wait-time')).toHaveText(`0:${String(seconds).padStart(2, '0')}`);
}

/** 3.15, 3.16: + New team with codex: its pane opens, the weave skill not taken yet, nothing written yet. */
async function teamPaneOpening(at: At, open: NonNullable<Agent['opening']>, lines: { wide: string[]; phone: string[] }) {
  at.machine.onWeave = (m) => {
    if ((m.verb as Record<string, unknown>).verb !== 'make') return [{ type: 'ok', req: m.req, answer: {} }];
    const a: Agent = { agent: MAKER, project: 'weft', harness: 'codex', title: 'Codex', turn: 'ready', running: true, since: Date.now(), opening: open };
    at.machine.agents.push(a);
    at.machine.tree![0].agents.rows.unshift({ ...sessionOf(a), at: Date.now() });
    at.machine.send({ type: 'agents', agents: at.machine.agents });
    at.machine.send({ type: 'tree', tree: at.machine.tree });
    return [{ type: 'ok', req: m.req, answer: { pane: 9, change: null } }];
  };
  // Drawn with the DOM: a phone's WebGL screen of a pane opened this late stays blank in the headless browser.
  await drawWithDom(at.page);
  await tree(at);
  await item(at, '+ New team').click();
  await at.page.getByRole('radio', { name: 'codex' }).click();
  await at.page.locator(at.wide ? '.start-bar' : '.tree-bar').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(at.page.locator(at.wide ? '.making-side' : '.making-row')).toBeVisible();
  await onScreen(at, MAKER, lines);
}

// 18 · Files an agent named: codex in gl, on the Q3 report, waiting on its question.
const GL_Q3 = 'e0c1d2e3f4a5-0';
type Named = { path: string; kind: string; size: number; modified: number };
const named = (path: string, kind: string, size: number, modified: number): Named => ({ path, kind, size, modified });
const Q2 = named('~/Downloads/q2-final.xlsx', 'sheet', 41_000, today(17, 40, 1));
const REPORT = named('out/report.md', 'markdown', 4_600, today(9, 20));
const Q3 = named('out/q3.xlsx', 'sheet', 38_000, today(9, 12));
const SCRIPT = named('scripts/q3.py', 'text', 2_100, today(9, 18));
const HTML_PAGE = named('out/report.html', 'html', 61_000, today(9, 21));
const CHARTS = ([['north', 88], ['south', 84], ['west', 79], ['east', 76], ['central', 81], ['total', 92], ['margin', 70], ['costs', 74], ['forecast', 86]] as const)
  .map(([n, kb]) => named(`out/charts/${n}.png`, 'image', kb * 1000, today(9, 21)));
// Named later, for the cards that open them: hidden under the viewer.
const BOARD = named('/tmp/codex-board/board-pack.pdf', 'pdf', 1_200_000, today(9, 30));
const ORDERS = named('out/orders-2026.csv', 'csv', 184_000_000, today(9, 40));
const VIDEO = named('out/e2e/checkout-flow.mp4', 'video', 8_300_000, today(9, 42));
const DECK = named('out/deck.pptx', 'other', 3_400_000, today(9, 44));
const PROPOSAL = named('out/proposal.docx', 'document', 88_000, today(9, 50));
const NOTEBOOK_FILE = named('notebooks/q3-analysis.ipynb', 'notebook', 212_000, today(9, 55));
const q3Items = (more: boolean) => [
  { id: '0.0', kind: 'agent' as const, at: at(9, 12), text: 'The Q3 numbers are in, checked against `~/Downloads/q2-final.xlsx`. I built them with `scripts/q3.py`, wrote the summary to `out/report.md` and the figures to `out/q3.xlsx`.', refs: [Q2, REPORT, Q3, SCRIPT] },
  { id: '1.0', kind: 'person' as const, at: at(9, 15), text: 'Add a chart of revenue by region, and a page I can send to the team' },
  ...toolStep('2.0', 'Ran', 'python3 scripts/chart.py', at(9, 16), false),
  ...toolStep('3.0', 'Update', 'out/report.md', at(9, 17), false),
  ...toolStep('4.0', 'Write', 'out/revenue.png', at(9, 18), false),
  ...toolStep('5.0', 'Write', 'out/report.html', at(9, 19), false),
  ...toolStep('6.0', 'Write', 'out/charts/north.png', at(9, 20), false),
  ...toolStep('7.0', 'Ran', 'open out/report.html', at(9, 20), false),
  { id: '8.0', kind: 'agent' as const, at: at(9, 21), text: "Chart added. Please review `out/report.html`; the charts are `out/charts/north.png`, `south.png`, `west.png`, `east.png`, `central.png`, `total.png`, `margin.png`, `costs.png` and `forecast.png`. Should the forecast use last year's growth, or the plan's?", refs: [HTML_PAGE, ...CHARTS] },
  ...(more ? [
    { id: '9.0', kind: 'agent' as const, at: at(9, 44), text: 'The board pack, the orders export and the deck are ready.', refs: [BOARD, ORDERS, DECK] },
    { id: '10.0', kind: 'agent' as const, at: at(9, 55), text: 'The checkout recording, the proposal and the notebook are ready.', refs: [VIDEO, PROPOSAL, NOTEBOOK_FILE] },
  ] : []),
];
/** gl with codex waiting on its question about the Q3 report, and claude ready; `more` names the other files too. */
const glQ3 = (more = false) => (): ReturnType<typeof atlas> => {
  const since = Date.now() - 120_000;
  const agents: Agent[] = [
    { agent: GL_Q3, project: 'gl', harness: 'codex', title: 'Codex', turn: 'waiting', running: true, since },
    { agent: 'e0c1d2e3f4a5-1', project: 'gl', harness: 'claude', title: 'Claude Code', turn: 'ready', running: true, since },
  ];
  const rows = [{ ...sessionOf(agents[0], 'Q3 report'), at: at(9, 21) }, { ...sessionOf(agents[1]), at: at(9, 2) }];
  return { ...atlas(), agents, tree: [project('gl', rows)], harnesses: [], conversations: { [GL_Q3]: q3Items(more) } };
};
/** What the machine serves of each file; report.md gone when it is said to be. */
async function served(gone: string[] = []): Promise<Record<string, Served>> {
  const file = (n: Named, type: string, bytes: Buffer, held?: number): [string, Served] => [n.path, { ...n, type, bytes, ...(held === undefined ? {} : { held }) }];
  const text = (s: string) => Buffer.from(s, 'utf8');
  const sheetBytes = await files.sheet();
  const all = Object.fromEntries([
    file(Q2, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', sheetBytes),
    file(Q3, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', sheetBytes),
    file(REPORT, 'text/markdown', text(files.REPORT_MD)),
    file(SCRIPT, 'text/x-python', text(files.Q3_PY)),
    file(HTML_PAGE, 'text/html', text(files.REPORT_HTML)),
    file(BOARD, 'application/pdf', files.boardPack(BOARD.size)),
    // A large export: 61 MB of it sent, the rest still coming.
    file(ORDERS, 'text/csv', Buffer.alloc(0), 61_000_000),
    file(VIDEO, 'video/webm', files.checkout()),
    file(DECK, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', Buffer.from('PK')),
    file(PROPOSAL, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', await files.proposal()),
    file(NOTEBOOK_FILE, 'application/x-ipynb+json', text(files.NOTEBOOK)),
  ]);
  for (const g of gone) delete all[g];
  return all;
}
/** codex's Conversation in gl. */
async function q3Conversation(at: At) {
  await tree(at);
  await openAgent(at.page, 'codex · Q3 report');
  await at.page.getByRole('tab', { name: 'Conversation' }).first().click();
  await expect(at.page.getByText('Add a chart of revenue by region, and a page I can send to the team')).toBeVisible();
}
/** A file opened from its chip in the Conversation, and drawn; `drawn` says when it is, else the viewer's cover goes. */
async function fileOpen(at: At, n: Named, gone: string[] = [], drawn?: (viewer: Locator) => Promise<void>) {
  at.machine.files = await served(gone);
  await q3Conversation(at);
  const name = n.path.split('/').pop()!;
  await at.page.locator('.convo-file', { has: at.page.locator('.convo-file-name').getByText(name, { exact: true }) }).click();
  const viewer = at.page.getByRole('dialog', { name });
  await expect(viewer).toBeVisible();
  if (drawn) await drawn(viewer);
  else await expect(viewer.locator('.viewer-cover')).toHaveCount(0);
}

interface Screen {
  ids: string[];
  /** The machine's sample, when not the Atlas's. */
  sample?: () => ReturnType<typeof atlas>;
  run?: (at: At) => Promise<void>;
  /** Not a page: what the gallery writes in its place. */
  note?: string;
}

const SCREENS: Screen[] = [
  // 01 · Start
  { ids: ['M1.1', 'D1.1'], run: async (at) => {
    await at.page.route('**/api/me', () => {});
    await open(at);
  } },
  { ids: ['M1.2', 'D1.2'], run: async (at) => {
    await at.page.route('**/api/me', (r) => r.abort());
    await open(at);
    await expect(at.page.getByRole('heading', { name: 'No connection' })).toBeVisible();
  } },
  { ids: ['M1.3', 'D1.3'], run: async (at) => {
    await at.page.goto('/');
    await expect(at.page.getByRole('link', { name: 'Sign in with GitHub' })).toBeVisible();
  } },
  { ids: ['M1.4', 'D1.4'], run: async (at) => void (await at.page.goto('/privacy')) },
  { ids: ['M1.5', 'D1.5'], run: async (at) => {
    await signIn(at.context, person('octo', []));
    await at.page.goto('/');
    await expect(at.page.getByRole('heading', { name: 'Add a machine' })).toBeVisible();
  } },
  { ids: ['M1.6', 'D1.6'], run: async (at) => {
    await open(at, [{ name: 'laptop' }]);
    await expect(at.page.getByRole('heading', { name: 'Your machines' })).toBeVisible();
    // The cards draw the confirmation for laptop open; on the phone, over its swiped row.
    const laptop = at.page.getByRole('listitem').filter({ hasText: 'laptop' });
    if (!at.wide) {
      await swipeLeft(laptop);
    }
    await laptop.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(at.page.getByRole('dialog')).toBeVisible();
  } },
  { ids: ['M1.7', 'D1.7'], run: async (at) => {
    at.machine.down = true;
    await open(at);
    await expect(at.page.locator('.tree-skeleton')).toBeVisible();
  } },
  { ids: ['M1.8'], sample: () => withTree((t, a) => {
    t.splice(1);
    Object.assign(t[0], { needs: 0 });
    t[0].agents.rows[1].turn = 'ready';
    for (const x of a) x.turn = 'ready';
  }), run: async (at) => {
    await tree(at);
    await item(at, 'fix login').click();
    at.machine.down = true;
    at.machine.drop();
    await expect(at.page.getByText('Reconnecting')).toBeVisible();
  } },
  { ids: ['D1.8'], run: async (at) => {
    await folded(at, ['docs']);
    await tree(at);
    await openAgent(at.page, 'claude · fix login');
    await expect(at.page.getByLabel("The agent's screen")).toBeVisible();
    at.machine.down = true;
    at.machine.drop();
    await expect(at.page.getByText('Reconnecting')).toBeVisible();
  } },

  // 02 · The tree. M2.6–M2.9 and their D twins are superseded by M11.1, D11.1.
  { ids: ['M2.1', 'D2.1'], sample: () => ({ ...atlas(), agents: [], tree: [{ ...project('weft', []), ask: { key: 'why.start_an_agent' } }] }), run: async (at) => {
    await open(at);
    await expect(at.page.getByText('Nothing asked for yet.')).toBeVisible();
  } },
  // No agent runs, and the harness the project routes to is not set up (as T2.3).
  { ids: ['M2.3', 'D2.3'], sample: () => ({ ...atlas(), agents: [], tree: [{ ...project('weft', []), ask: { key: 'why.not_set_up', harness: 'claude' } }] }), run: async (at) => {
    await open(at);
    await expect(at.page.getByText('claude is not set up for RingFrame.')).toBeVisible();
  } },
  { ids: ['M2.4', 'D2.4'], sample: () => ({ ...atlas(), agents: [], tree: [{ ...project('weft', []), ask: { key: 'why.start_an_agent' }, setup: { ringframe: true, git: false, commit: false } }] }), run: tree },
  // 2.6: a folder with no Git, Weft preparing it: the tree says so in the checklist's place, the sheet its steps.
  { ids: ['M2.6', 'D2.6'], sample: () => ({ ...atlas(), agents: [], tree: [{ ...project('studio', []), ask: { key: 'why.start_an_agent' }, setup: { ringframe: true, git: false, commit: false } }] }), run: async (at) => {
    await tree(at);
    at.machine.send({ type: 'progress', project: 'studio', job: {
      id: 'job_p', kind: 'prepare', on: {}, age_ms: 3_000, share: 0.4,
      steps: [
        { key: 'step.prep_checking', state: 'done', ms: 1_000 },
        { key: 'step.prep_git', state: 'done', ms: 0 },
        { key: 'step.prep_ignore', state: 'now', ms: 2_000 },
        { key: 'step.prep_commit', state: 'next' },
        { key: 'step.prep_ringframe', state: 'next' },
      ],
    } });
    await expect(at.page.getByRole('dialog', { name: 'Preparing studio…' })).toBeVisible();
    await expect(at.page.getByText('Preparing this folder…')).toBeVisible();
  } },
  { ids: ['M2.5'], sample: () => {
    const s = atlas();
    return { ...s, agents: [{ ...s.agents[0], turn: 'ready' }], tree: [project('weft', [{ ...SESSIONS[1], turn: 'ready', title: null, asks: 0 }])] };
  }, run: async (at) => {
    await tree(at);
    await selected(at, 'claude · no Ask yet');
  } },

  // 03 · The agent
  { ids: ['M3.1', 'D3.1'], sample: calm, run: (at) => onClaude(at) },
  // The Mac's 104 columns on a phone: smaller to fit, down to 9 px, then sideways.
  { ids: ['M3.14'], sample: calm, run: async (at) => {
    await agentOpen(at, 'claude');
    await expect.poll(() => at.machine.of('watch').some((m) => m.agent === CLAUDE)).toBe(true);
    const wide = ['● Read(src/login.rs)', '● Update(src/login.rs)', "  ⎿ Updated src/login.rs with 12 additions and 3 removals; the expiry check now reads the token's own clock", '● Running cargo test -p auth -- login::rejects_expired login::refreshes_token --nocapture', '  test login::rejects_expired ... ok', '  test login::refreshes_token ... ok', '', '✻ Thinking… (esc to interrupt) · 1m 12s · ↓ 2.4k tokens', '', '❯'];
    at.machine.send({ type: 'screen', agent: CLAUDE, seq: 1, full: true, rows: 30, cols: 104, bytes: Buffer.from(wide.join('\r\n')).toString('base64') });
    await expect(at.page.locator('.pane-bar--h')).toBeVisible();
  } },
  { ids: ['M3.3', 'D3.3'], sample: calm, run: async (at) => {
    await onClaude(at);
    await activate(at);
  } },
  { ids: ['M3.4', 'D3.4'], sample: () => ({ ...calm(), agents: atlas().agents.slice(0, 2) }), run: (at) => onClaude(at, ASKING) },

  // 16 · The next act.
  { ids: ['D16.3'], sample: done, run: async (at) => {
    await onClaude(at, DONE);
    await expect(at.page.locator('.tree-act--put-eval')).toBeVisible();
  } },
  { ids: ['M16.3'], sample: done, run: async (at) => {
    await tree(at);
    await item(at, 'claude · fix login').click();
    await expect(at.page.locator('.tree-act--put-eval')).toBeVisible();
  } },
  { ids: ['M3.5', 'D3.5'], sample: calm, run: async (at) => {
    at.machine.onRead = history(200);
    await onClaude(at);
    await activate(at);
    await scrollBack(at, 300);
  } },
  { ids: ['M3.6'], sample: calm, run: async (at) => {
    at.machine.onRead = (m) => (m.what === 'history' ? { ...history(3)(m), transcript: 'Ctrl+O' } : null);
    await onClaude(at);
    await activate(at);
    await scrollBack(at, 600);
    await expect(at.page.getByText('claude keeps its own history: press Ctrl+O in the agent to read it.')).toBeVisible();
  } },
  { ids: ['M3.7', 'D3.7'], sample: calm, run: async (at) => {
    await onClaude(at);
    const s = calm();
    s.agents[0].running = false;
    Object.assign(s.tree[0].agents.rows[1], { state: 'ended', agent: null, turn: null });
    at.machine.send({ type: 'agents', agents: s.agents });
    at.machine.send({ type: 'tree', tree: s.tree });
    await expect(at.page.getByText('claude has ended. Its work is still on the list.')).toBeVisible();
  } },
  { ids: ['M3.8'], sample: () => withTree((t, a) => {
    t[0].ask = { key: 'why.not_set_up', harness: 'claude' };
    a.splice(1);
    a[0].turn = 'ready';
  }), run: (at) => onClaude(at, { wide: ['❯'], phone: ['❯'] }) },
  { ids: ['M3.10'], sample: calm, run: async (at) => {
    await onClaude(at);
    await at.page.getByPlaceholder('Message claude…').fill('yes, run the migration first');
    await at.page.getByRole('button', { name: 'Fn', exact: true }).click();
  } },
  { ids: ['M3.11'], sample: calm, run: async (at) => {
    await onClaude(at);
    await button(at, 'Fn').click();
    await button(at, 'Ctrl').click();
  } },
  { ids: ['M3.12', 'D3.12'], sample: calm, run: async (at) => {
    await onClaude(at);
    at.machine.down = true;
    at.machine.drop();
    await expect(at.page.getByText('Reconnecting')).toBeVisible();
  } },
  // A pane Weft opens: what it waits for, its time and its steps over the agent's screen.
  { ids: ['M3.15', 'D3.15'], sample: withTeams(() => [deliveryView()]), run: async (at) => {
    await teamPaneOpening(at, opening('Codex', 1), {
      wide: ['>_ OpenAI Codex (v0.167.0)', '', 'model: gpt-6.1-terra   directory: ~/weft', '', 'Loading…'],
      phone: ['>_ OpenAI Codex (v0.167.0)', '', 'model: gpt-6.1-terra', 'directory: ~/weft', '', 'Loading…'],
    });
    await openedFor(at, MAKER, 4);
  } },
  // Its app showed something of its own, and never took what Weft typed.
  { ids: ['M3.16', 'D3.16'], sample: withTeams(() => [deliveryView()]), run: async (at) => {
    await teamPaneOpening(at, opening('Codex', 3, { stuck: true }), {
      wide: ['>_ OpenAI Codex (v0.167.0)', '', '✨ Update available! 0.167.0 → 0.168.0', 'Release notes: github.com/openai/codex/releases', '', 'Press enter to continue', '', '› $rf:weave'],
      phone: ['>_ OpenAI Codex (v0.167.0)', '', '✨ Update available!', '0.167.0 → 0.168.0', '', 'Press enter to continue', '', '› $rf:weave'],
    });
    await expect(at.page.locator('.pane-opening--stuck')).toBeVisible();
    await openedFor(at, MAKER, 14);
  } },
  // One you start: no prompt to type, only until it is ready.
  { ids: ['M3.17', 'D3.17'], sample: () => withTree((t, a) => {
    a.splice(2);
    const started: Agent = { agent: `${CLAUDE.split('-')[0]}-3`, project: 'weft', harness: 'claude', title: 'Claude Code', turn: 'ready', running: true, since: Date.now(), opening: opening('Claude Code', 1, { count: 2 }) };
    a.push(started);
    t[0].needs = 0;
    t[0].agents.rows[1].turn = 'working';
    t[0].agents.rows.unshift({ ...sessionOf(started), at: at(11, 40) });
  }), run: async (at) => {
    const agent = `${CLAUDE.split('-')[0]}-3`;
    await drawWithDom(at.page);
    await tree(at);
    await openAgent(at.page, 'claude · no Ask yet');
    await onScreen(at, agent, { wide: ['✻ Welcome to Claude Code', '', '  cwd: ~/weft'], phone: ['✻ Welcome to Claude Code', '', '  cwd: ~/weft'] });
    await openedFor(at, agent, 2);
  } },
  // A reader the Eval started, watched from its Eval: it has the prompt, and has not said it got it.
  { ids: ['M3.18', 'D3.18'], sample: () => {
    const s = judging();
    Object.assign(s.agents.at(-1)!, { harness: 'agy', title: 'Antigravity', opening: opening('Antigravity', 3) });
    return s;
  }, run: async (at) => {
    await drawWithDom(at.page);
    await evalView(at, RUNNING);
    await at.page.locator('.ev-watch').first().click();
    await onScreen(at, 'j0b1c2d3e4f5-1', {
      wide: ['Antigravity · gemini-4-hydrogen · ~/weft', '', '› Read the change of "health endpoint" as RingFrame asks: ringframe eval task evl_7 …'],
      phone: ['Antigravity · gemini-4-hydrogen · ~/weft', '', '› Read the change of "health endpoint" as', '  RingFrame asks: ringframe eval task', '  evl_7 …'],
    });
    await openedFor(at, 'j0b1c2d3e4f5-1', 9);
  } },
  // A team's agent: genre-watch's checker, while Weft types its step in.
  { ids: ['M3.19', 'D3.19'], sample: () => {
    const s = acrossTeams();
    const checker: Agent = { agent: 'a0c1d2e3f4a5-4', project: 'gl', harness: 'codex', title: 'Codex', turn: 'ready', running: true, since: Date.now(), opening: opening('Codex', 2) };
    s.agents.push(checker);
    s.tree.find((t) => t.project === 'gl')!.agents.rows.push({ ...sessionOf(checker, 'Do the day’s round.'), at: at(10, 43) });
    const view = (s as unknown as { weaves: Record<string, Record<string, any>[]> }).weaves.gl[0];
    view.agents.push(teamAgent('checker', 'Codex', 'working', [4]));
    view.rows.rows[1] = { ...view.rows.rows[1], mark: 'reported' };
    view.rows.rows.splice(2, 0, teamRow('step', 'checker', { app: 'Codex', mark: 'working', pane: 4, after: ['researcher'] }));
    view.rows.edges = [line(1, 2), line(2, 3), line(3, 4)];
    return s;
  }, run: async (at) => {
    await drawWithDom(at.page);
    await tree(at);
    await item(at, 'genre-watch · checker').click();
    await onScreen(at, 'a0c1d2e3f4a5-4', {
      wide: ['>_ OpenAI Codex (v0.168.0)', '', 'model: gpt-6.1-terra   directory: ~/gl', '', "› You are genre-watch's checker. Check reports/2026-12-03.md against"],
      phone: ['>_ OpenAI Codex (v0.168.0)', '', 'model: gpt-6.1-terra', 'directory: ~/gl', '', "› You are genre-watch's checker. Check", '  reports/2026-12-03.md against'],
    });
    await openedFor(at, 'a0c1d2e3f4a5-4', 6);
  } },

  // 04 · Ask and the bar
  // Behind each card: on a phone claude's view (or the tree with health
  // endpoint picked); on a desktop claude open with health endpoint picked.
  { ids: ['M4.1', 'D4.1'], run: async (at) => {
    await askOpen(at);
    if (at.wide) {
      await sheet(at).getByRole('textbox').fill(BUILD);
      await sendTo(at, 'claude');
      await sheet(at).getByRole('textbox').focus();
    }
  } },
  { ids: ['M4.2'], run: async (at) => {
    await askOpen(at);
    await sheet(at).getByRole('textbox').fill(BUILD);
  } },
  { ids: ['M4.3', 'D4.3'], run: async (at) => {
    await askOpen(at);
    await sheet(at).getByRole('textbox').fill(BUILD);
    await sendTo(at, 'codex');
    await sheet(at).getByRole('button', { name: /^SEND TO/ }).click();
  } },
  { ids: ['M4.4', 'D4.4'], run: async (at) => {
    await folded(at);
    await details(at, 'ask_3', { ...DETAILS.ask_3, follows: 'evl_2' });
    await button(at, 'Follow up').click();
    await sheet(at).getByRole('textbox').fill('Read the build number from the environment, not a literal');
  } },
  ...([
    ['M4.6', 'D4.6', CODEX, 'Ready to send', 'This is the exact wording. Weft will not change it.', 'Implement /health: read BUILD_NUMBER from the environment at startup; fall back to "unknown". Add a test …'],
    ['M4.7', '', CODEX, 'Ready to send', 'This is the exact wording. Weft will not change it.\ncodex asked you about this and never got an answer, so it is still waiting. Sending it records your yes first.', 'Implement /health: read BUILD_NUMBER …'],
  ] as const).map(([m, d, agent, what, why, text]): Screen => ({
    ids: [m, d].filter(Boolean),
    run: async (at) => {
      // A send's bar has SEND TO; the card shows it open.
      const sends = what === 'Ready to send' ? 'ask_3' : null;
      at.machine.onAct = staging(agent, what, why, text, sends);
      await barOn(at, what.startsWith('Seal') ? 'Seal' : 'Eval');
      const bar = at.page.getByRole('dialog', { name: what });
      await expect(bar).toBeVisible();
      if (m === 'M4.6') await bar.getByRole('button', { name: /^SEND TO/ }).click();
    },
  })),
  // No agent runs where the act goes: the machine names the session to resume, by its id.
  { ids: ['M4.12', 'D4.12'], run: async (at) => {
    const ended = { ...SESSIONS[2], state: 'ended' as const, turn: null, agent: null };
    at.machine.onAct = (m) => [{ type: 'error', req: m.req, code: 'not_running', message: 'codex is not running.', harness: 'codex', session: ended }];
    await barOn(at);
  } },
  { ids: ['M4.13'], run: async (at) => {
    at.machine.onAct = (m) => [{ type: 'error', req: m.req, code: 'not_running', message: 'codex is not running.', harness: 'codex', session: null }];
    await barOn(at);
  } },
  { ids: ['M4.14', 'D4.14'], run: async (at) => {
    at.machine.onAct = staging(CLAUDE, 'Ready to ask claude', 'The agent will ask you which approach to take, in its own pane.', BUILD);
    await askOpen(at);
    await sheet(at).getByRole('textbox').fill(BUILD);
    await sendTo(at, 'claude');
    await sheet(at).getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(at.page.getByRole('dialog', { name: 'Ready to ask claude' })).toBeVisible();
    at.machine.send({ type: 'resolved', id: 'pnd_1', yes: true });
    await expect(at.page.getByText('Answered on the machine')).toBeVisible();
  } },

  // 05 · Details: a work's Ask in each of its states, as M11.2 draws it now. M5.5–M5.8 and
  // their D twins (the Eval and Seal sections) are superseded by M11.3, M11.4.
  { ids: ['M5.1'], run: (at) => details(at, 'ask_2') },
  { ids: ['M5.2', 'D5.2'], run: (at) => details(at, 'ask_1') },
  { ids: ['M5.3'], run: (at) => details(at, 'ask_3', { ...DETAILS.ask_3, crumb: { eval: null, seal: null }, proceed: true,
    ask: { ...DETAILS.ask_3.ask, aside: 'asked 2026-10-08 10:31 · ready to send', lines: [...DETAILS.ask_3.ask.lines.slice(0, 5), 'not sent yet · ready to send'] } }) },
  { ids: ['M5.4', 'D5.4'], run: (at) => details(at, 'ask_3') },
  { ids: ['M5.9'], sample: () => withTree((t) => t[0].work.units.push({ unit: 'ask_9', title: 'old idea', harness: 'claude', status: { state: 'asked' }, asks: 1, eval: null, seal: null })),
    run: (at) => details(at, 'ask_9', { ...DETAILS.ask_1, unit: 'ask_9', title: 'old idea', proceed: false, follows: 'ask_9',
      ask: { state: 'DONE', aside: 'asked 2026-10-08 08:30 · cancelled', lines: ['You asked:', 'Try a second login provider', 'How it was sent:', 'cancelled'] } }) },
  { ids: ['M5.10'], run: (at) => details(at, 'ask_3', { ...DETAILS.ask_3, ask: { state: 'DONE', aside: '', lines: ['what you asked is not on disk', 'the prompt is not on disk'] } }) },

  // 06 · The Eval view: the items, one chosen; an item's detail; its lines; what each read said; still reading.
  { ids: ['M6.1', 'D6.1'], run: async (at) => {
    await evalView(at);
    // A phone marks the item last opened.
    if (!at.wide) {
      await itemOf(at, 'Asked before · remembers the last email').click();
      await button(at, '‹ Items').click();
    }
  } },
  { ids: ['M6.3'], run: async (at) => {
    await evalView(at);
    await itemOf(at, 'Asked before · remembers the last email').click();
  } },
  { ids: ['M6.4', 'D6.4'], run: async (at) => {
    await evalView(at);
    await itemOf(at, 'The typed email goes into the server log').click();
  } },
  { ids: ['M6.5', 'D6.5'], run: async (at) => {
    await evalView(at);
    await itemOf(at, 'Sessions end after 1 hour, not 24').click();
    await button(at, 'The lines that show it ›').click();
    await expect(at.page.locator('.ev-code').first()).toBeVisible();
  } },
  { ids: ['M6.6'], run: async (at) => {
    await evalView(at);
    await itemOf(at, '“Show an error” — the reads differ').click();
    await button(at, 'What each read said ›').click();
  } },
  { ids: ['M6.7', 'D6.7'], sample: judging, run: (at) => evalView(at, STILL) },
  // 6.8: a change against a rule of the project; 6.9: one a rule settled before, that rule changed since.
  ...([['6.8', 'Against a rule · the typed email is logged'], ['6.9', 'Failed sign-ins kept 90 days · its rule has changed']] as const).map(([n, line]): Screen => ({
    ids: [`M${n}`, `D${n}`],
    run: async (at) => {
      await evalView(at, RULED);
      await itemOf(at, line).click();
      await expect(at.page.locator('.ev-detail .rule-block')).toBeVisible();
    },
  })),

  // 07 · A harness not set up: it broke after its agent started (as T3.8).
  { ids: ['M7.1', 'D7.1'], sample: () => {
    const s = atlas();
    const claude = { ...SESSIONS[1], turn: 'ready' as const, title: null, asks: 0, ask: { key: 'why.not_set_up', harness: 'claude' } };
    return { ...s, agents: [{ ...s.agents[0], turn: 'ready' }], tree: [{ ...project('weft', [claude]), ask: { key: 'why.not_set_up', harness: 'claude' } }] };
  }, run: async (at) => {
    await tree(at);
    await selected(at, 'claude · no Ask yet');
    // On the phone the Ask sheet says it, and asks anyway; on a desktop the agent beside the tree does.
    if (!at.wide) {
      await at.page.locator('.tree-acts').getByRole('button', { name: 'Ask', exact: true }).click();
      await expect(at.page.getByText('claude is not set up for RingFrame. Set it up on studio, in Settings › Agent apps.')).toBeVisible();
    }
  } },

  // 08 · Allowing a device
  ...([['M8.1', 'D8.1', null], ['M8.2', 'D8.2', 'denied'], ['M8.3', '', 'expired'], ['M8.4', '', 'not_owner']] as const).map(([m, d, code]): Screen => ({
    ids: [m, d].filter(Boolean),
    run: async (at) => {
      at.machine.allowAtOnce = false;
      await open(at);
      await expect.poll(() => at.machine.of('pair').length).toBe(1);
      at.machine.send({ type: 'asking' });
      if (code) at.machine.send({ type: 'refused', code });
      await expect(at.page.getByRole('heading', { name: code ? 'Not allowed' : /^Allow this/ })).toBeVisible();
    },
  })),

  // 09 · Settings: a project's own (9.12–9.15), starting an agent (9.7), why this device
  // cannot be notified (9.2, 9.3, under General's Notify me), and leaving (9.4–9.6, in
  // Settings › Account and its detail).
  { ids: ['M9.12', 'D9.12'], run: async (at) => {
    await settingsOpen(at);
    await at.page.getByRole('button', { name: "weft's settings" }).first().click();
    await expect(at.page.getByText('RingFrame · Hyrum')).toBeVisible();
  } },
  // 9.13, 9.14: weft's settings, with what an Eval there should skip, and with nothing to.
  ...([['9.13', [SKIP_OUTPUT, SKIP_EVIDENCE, SKIP_MEDIA, SKIP_DUMP]], ['9.14', []]] as const).map(([n, findings]): Screen => ({
    ids: [`M${n}`, `D${n}`],
    run: async (at) => {
      at.machine.skip = { weft: [...findings] };
      await settingsOpen(at);
      await at.page.getByRole('button', { name: "weft's settings" }).first().click();
      await expect(at.page.getByRole('region', { name: 'FILES AN EVAL SHOULD SKIP' })).toBeVisible();
      await at.page.getByRole('region', { name: 'FILES AN EVAL SHOULD SKIP' }).scrollIntoViewIfNeeded();
    },
  })),
  // 9.15: weft's settings, with the person's decisions.
  { ids: ['M9.15', 'D9.15'], run: async (at) => {
    at.machine.decisions = { weft: DECISIONS };
    await settingsOpen(at);
    await at.page.getByRole('button', { name: "weft's settings" }).first().click();
    const section = at.page.getByRole('region', { name: 'YOUR DECISIONS' });
    await expect(section.locator('.dec-changed')).toBeVisible();
    await section.scrollIntoViewIfNeeded();
  } },
  { ids: ['M9.2'], run: async (at) => {
    at.machine.vapid = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
    await settingsOpen(at);
    await settingsAt(at, 'General');
    await at.page.getByLabel(/^Notify me/).click();
    await expect(at.page.getByText('Add Weft to your Home Screen first')).toBeVisible();
  } },
  { ids: ['M9.3', 'D9.3'], run: async (at) => {
    // On the phone, as the app on the Home Screen; notifications are blocked for Weft.
    at.machine.vapid = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
    await at.page.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true });
      Notification.requestPermission = async () => 'denied';
    });
    await settingsOpen(at);
    await settingsAt(at, 'General');
    await at.page.getByLabel(/^Notify me/).click();
    await expect(at.page.getByText('Notifications are turned off for Weft in this browser.')).toBeVisible();
  } },
  ...([['M9.4', 'Delete my account'], ['M9.5', 'Sign out'], ['M9.6', 'Forget this device'], ['D9.4', 'Delete my account']] as const).map(([id, act]) => ({
    ids: [id],
    run: async (at: At) => {
      await settingsOpen(at, at.wide ? [] : [{ name: 'laptop' }]);
      await kept(at, at.wide ? { name: 'Mac · Chrome' } : { push: true });
      await settingsAt(at, 'Account');
      if (act === 'Delete my account') await at.page.getByRole('button', { name: /^Account detail/ }).click();
      await button(at, act).click();
      await expect(at.page.getByRole('dialog')).toBeVisible();
    },
  })),
  { ids: ['M9.7', 'D9.7'], run: async (at) => {
    await tree(at);
    await button(at, 'Start an agent in weft').click();
    await expect(at.page.getByRole('radiogroup', { name: 'Start an agent' })).toBeVisible();
  } },

  // 19 · Settings for everyone: ☰, then a section; Advanced settings shows the rest in place.
  { ids: ['M19.1'], run: async (at) => {
    await settingsOpen(at);
    await settingsAt(at);
  } },
  { ids: ['D19.1'], run: async (at) => {
    await settingsOpen(at, [{ name: 'laptop' }]);
    await item(at, 'claude · fix login').click();
    await button(at, 'Menu').click();
  } },
  { ids: ['M19.11'], run: async (at) => {
    await settingsOpen(at);
    await settingsAt(at, undefined, true);
  } },
  ...([['19.2', 'General', false], ['19.3', 'Eval', false], ['19.4', 'Eval', true], ['19.5', 'Rules', false], ['19.7', 'Agent apps', false]] as const).map(([n, section, advanced]): Screen => ({
    ids: [`M${n}`, `D${n}`],
    run: async (at) => {
      await settingsOpen(at);
      await settingsAt(at, section, advanced);
    },
  })),
  { ids: ['M19.6'], run: async (at) => {
    await settingsOpen(at);
    await settingsAt(at, 'Rules');
    await at.page.getByRole('button', { name: /^Software development/ }).click();
  } },
  ...([['D19.6', 'Rules'], ['D19.8', 'Agent apps']] as const).map(([id, section]): Screen => ({
    ids: [id],
    run: async (at) => {
      await settingsOpen(at);
      await settingsAt(at, section, true);
    },
  })),
  { ids: ['M19.9', 'D19.9'], run: async (at) => {
    await settingsOpen(at, at.wide ? [] : [{ name: 'laptop' }]);
    await settingsAt(at, 'Account');
  } },
  { ids: ['M19.12', 'D19.12'], run: async (at) => {
    await settingsOpen(at, [{ name: 'clef' }]);
    await kept(at, { name: at.wide ? 'Mac · Chrome' : 'iPhone' });
    await settingsAt(at, 'Account');
    await at.page.getByRole('button', { name: /^Account detail/ }).click();
  } },
  { ids: ['M19.10', 'D19.10'], run: async (at) => {
    at.machine.settings = { ...at.machine.settings, effective: { ...(at.machine.settings.effective as object), keep_days: 10 } };
    await settingsOpen(at);
    await settingsAt(at, 'General');
    await expect(at.page.getByRole('textbox', { name: 'days' })).toHaveValue('10');
  } },

  // 11 · Agents and rounds: the cards' moment, docs folded.
  // M11.1: claude selected; the phone's tree from its top.
  { ids: ['M11.1'], run: async (at) => {
    await tree(at);
    await item(at, 'claude · fix login').click();
  } },
  // D11.1: claude open beside the tree, asking. The card's machine has
  // one project, so its tabs are weft's three agents.
  { ids: ['D11.1'], sample: () => { const s = atlas(); return { ...s, agents: s.agents.filter((a) => a.project === 'weft'), tree: s.tree.filter((p) => p.project === 'weft') }; }, run: async (at) => {
    await folded(at, []);
    await onClaude(at, ASKING);
  } },
  { ids: ['M11.2'], run: (at) => details(at, 'ask_1') },
  // WORK as units of work, and a unit's workflow.
  { ids: ['M11.10'], run: async (at) => {
    await folded(at, ['docs']);
    await tree(at);
  } },
  // Each agent's row on two lines: its name, then its harness, state and time.
  { ids: ['M11.12'], run: async (at) => {
    await folded(at, ['docs']);
    await tree(at);
  } },
  { ids: ['D11.12'], run: async (at) => {
    await folded(at, ['docs']);
    await agentOpen(at, 'codex');
  } },
  { ids: ['D11.10'], run: async (at) => {
    await folded(at, ['docs']);
    await agentOpen(at, 'codex');
  } },
  ...(['M11.11', 'D11.11'] as const).map((id): Screen => ({
    ids: [id],
    run: async (at) => {
      await folded(at, ['docs']);
      await workOpen(at, 'health endpoint');
    },
  })),
  { ids: ['D11.2'], run: async (at) => {
    await folded(at, ['docs']);
    await details(at, 'ask_1');
  } },
  { ids: ['M11.3'], run: roundOpen },
  { ids: ['D11.3'], run: async (at) => {
    await folded(at, ['docs']);
    await roundOpen(at);
  } },
  // 11.16: Eval 3's Details with what its readers counted and did not read.
  ...(['M11.16', 'D11.16'] as const).map((id): Screen => ({
    ids: [id],
    run: async (at) => {
      at.machine.reads.evals.evl_3 = { ...at.machine.reads.evals.evl_3, not_read: [
        { kind: 'generated', folder: 'research/papers/to-err-is-agentic/evidence/', files: 13708 },
        { kind: 'binary', folder: 'marketing/weft/assets/final/', files: 12 },
        { kind: 'binary', folder: 'weft-app/web/public/', files: 4 },
        { kind: 'binary', folder: 'site/', files: 2 },
        { kind: 'binary', folder: 'logo.png', files: 1 },
        { kind: 'lock', folder: 'weft/Cargo.lock', files: 1 },
        { kind: 'lock', folder: 'weft-app/package-lock.json', files: 1 },
      ] } as typeof at.machine.reads.evals.evl_3;
      await folded(at, ['docs']);
      await roundOpen(at);
      await expect(at.page.getByRole('region', { name: 'Not read' })).toBeVisible();
    },
  })),
  ...(['M11.4', 'D11.4'] as const).map((id): Screen => ({
    ids: [id],
    run: async (at) => {
      await folded(at, ['docs']);
      await workOpen(at, 'readme fix');
      await step(at, 'Seal 4').click();
      await expect(at.page.getByRole('region', { name: 'Seal 4' })).toBeVisible();
    },
  })),
  ...(['M11.5', 'D11.5'] as const).map((id): Screen => ({
    ids: [id],
    run: async (at) => {
      await folded(at, ['docs']);
      await tree(at);
      if (at.wide) await item(at, 'claude · readme fix').click();
      else await item(at, 'claude · readme fix').getByRole('button', { name: /^Details of/ }).click();
      await expect(at.page.getByRole('region', { name: 'claude · 3f9c2b71…a21e' })).toBeVisible();
    },
  })),
  // A running codex session no agent of Weft's holds, whose resume joins it.
  ...(['M11.9', 'D11.9'] as const).map((id): Screen => ({
    ids: [id],
    sample: () => withTree((t) => {
      const r = t[0].agents.rows[2];
      Object.assign(r, { agent: null, turn: 'working' });
    }),
    run: async (at) => {
      const r = at.machine.tree![0].agents.rows[2];
      at.machine.reads.sessions[r.session] = { session: r.session, harness: 'codex', state: 'running', turn: 'working', started: r.at - 18 * 60_000, last: r.at, resume: true, joins: true,
        asks: [{ unit: 'ask_h', title: 'health endpoint', harness: 'codex', word: 'asked', eval: null, seal: null }], agent: null };
      await folded(at, ['docs']);
      await tree(at);
      if (at.wide) await item(at, 'codex · health endpoint').click();
      else await item(at, 'codex · health endpoint').getByRole('button', { name: /^Details of/ }).click();
      await expect(at.page.getByText(/^Resume joins codex/)).toBeVisible();
    },
  })),
  ...(['M11.7', 'D11.7'] as const).map((id): Screen => ({
    ids: [id],
    run: async (at) => {
      await folded(at, ['docs']);
      await tree(at);
      await item(at, 'Earlier sessions').click();
      await expect(at.page.locator('.tree-row--past')).toHaveCount(12);
    },
  })),
  // 11.13: earlier sessions a page at a time: the first 50 listed, and Show 50 more under them.
  ...(['M11.13', 'D11.13'] as const).map((id): Screen => ({
    ids: [id],
    sample: () => {
      const s = atlas();
      s.reads.earlier.weft = large().earlier.slice(0, 120);
      s.tree[0].agents.earlier = 120;
      return s;
    },
    run: async (at) => {
      await folded(at, ['docs']);
      await tree(at);
      await item(at, 'Earlier sessions').click();
      await expect(at.page.locator('.tree-row--past')).toHaveCount(50);
      await at.page.locator('.tree-row--show-more').scrollIntoViewIfNeeded();
    },
  })),
  ...(['M11.8', 'D11.8'] as const).map((id): Screen => ({
    ids: [id],
    run: async (at) => {
      await tree(at);
      await at.page.getByRole('searchbox').fill('login');
      await expect(item(at, 'weft')).toContainText('2 match');
    },
  })),

  // 10 · Notices
  { ids: ['M10.1', 'D10.1'], run: async (at) => {
    await folded(at, ['docs']);
    await tree(at);
    if (at.wide) await openAgent(at.page, 'claude · fix login');
    await at.page.locator('.tree-acts').getByRole('button', { name: 'Eval', exact: true }).click();
    await expect(at.page.getByText('Select a work to Eval it.')).toBeVisible();
  } },
  { ids: ['M10.2', 'D10.2'], sample: calm, run: async (at) => {
    at.machine.onText = (m) => ({ type: 'error', req: m.req, code: 'in_flight', message: 'still typing' });
    await onClaude(at);
    // A desktop's one row names the agent's tab (D15.1).
    const box = at.page.getByPlaceholder(at.page.viewportSize()!.width >= 768 ? 'Message weft · claude…' : 'Message claude…');
    await box.fill('try again');
    // ▶: on a touch screen Enter adds a line (M3.13).
    await at.page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(at.page.getByText('Weft did not type it: it is still typing the last one.')).toBeVisible();
    // The card's moment: the keyboard put away.
    await box.blur();
  } },
  { ids: ['M10.3'], run: async (at) => {
    await folded(at, ['docs']);
    await tree(at);
    // Turbo on, then docs' claude ends: the notice at the foot of the tree.
    const s = atlas();
    s.tree[0].turbo = true;
    s.agents[3].running = false;
    at.machine.send({ type: 'agents', agents: s.agents });
    at.machine.send({ type: 'tree', tree: s.tree });
    await expect(at.page.getByText('claude has ended. Its work is still on the list.')).toBeVisible();
  } },
  // 13 · Remote that survives: weft alone, as the cards draw it.
  ...(['M13.1', 'D13.1'] as const).map((id): Screen => ({
    ids: [id],
    sample: weftOnly,
    run: async (at) => {
      // Last heard today at 14:02; the machine stops answering.
      const heard = new Date();
      heard.setHours(14, 2, 0, 0);
      await signIn(at.context, person('octo', [{ name: 'studio', address: at.machine.address, seenAt: heard.getTime() }]));
      await at.page.goto('/');
      await expect(at.page.getByRole('tree', { name: 'Work' })).toBeVisible();
      // claude open beside the tree, as the card has it (not `onClaude`, which signs in afresh).
      if (at.wide) {
        await openAgent(at.page, 'claude · fix login');
        await expect.poll(() => at.machine.of('watch').some((m) => m.agent === CLAUDE)).toBe(true);
        const bytes = Buffer.from(WORKING.wide.join('\r\n')).toString('base64');
        at.machine.send({ type: 'screen', agent: CLAUDE, seq: 1, full: true, rows: 30, cols: 117, bytes });
      }
      at.machine.down = true;
      at.machine.drop();
      await expect(at.page.getByRole('status', { name: 'Waiting for the machine' })).toBeVisible({ timeout: 15_000 });
    },
  })),
  ...([['M13.2', 'D13.2', -1], ['M13.3', 'D13.3', 1]] as const).flatMap(([m, d, by]) => [m, d].map((id): Screen => ({
    ids: [id],
    run: async (at) => {
      at.machine.version = FakeMachine.VERSION + by;
      await open(at);
      await expect(at.page.getByRole('heading', { name: by < 0 ? 'Update Weft on studio' : 'Reload this page' })).toBeVisible();
    },
  }))),
  ...(['M13.4', 'D13.4'] as const).map((id): Screen => ({
    ids: [id],
    run: async (at) => {
      at.machine.signedOut = true;
      await open(at);
      await expect(at.page.getByRole('heading', { name: 'Sign in again on studio' })).toBeVisible();
    },
  })),
  ...(['M13.5', 'D13.5'] as const).map((id): Screen => ({
    ids: [id],
    sample: reopened,
    run: async (at) => {
      await tree(at);
      if (at.wide) await item(at, 'claude · fix login').click();
      await expect(at.page.getByRole('note')).toBeVisible();
    },
  })),
  ...(['M13.6', 'D13.6'] as const).map((id): Screen => ({
    ids: [id],
    sample: weftOnly,
    run: async (at) => {
      at.machine.update = '0.2.1';
      // The desktop card has claude open beside the tree.
      if (at.wide) await onClaude(at);
      else await tree(at);
      await expect(at.page.getByRole('status', { name: 'An update waiting' })).toBeVisible();
    },
  })),

  // 14 · Agents across projects
  { ids: ['D14.1'], sample: across, run: async (at) => {
    await tree(at);
    await openAgent(at.page, 'codex · health endpoint');
    await drawn(at, GL_CODEX);
    await activate(at);
  } },
  // 15 · Panes and tabs like an editor
  { ids: ['D15.1'], sample: across, run: async (at) => {
    await twoPanes(at);
  } },
  // Twelve agents: every tab has its ✕, the strip scrolls, the tab in front is in view.
  { ids: ['D15.5'], sample: many, run: async (at) => {
    await tree(at);
    await item(at, 'claude · billing export').click();
    await drawn(at, OPENBOX_CLAUDE);
    await inPane(at);
  } },
  { ids: ['D15.6'], sample: many, run: async (at) => {
    await twoPanes(at);
  } },
  { ids: ['D15.7'], sample: across, run: async (at) => {
    await twoPanes(at);
    await button(at, 'Hide the list').click();
  } },
  // The Mac shows openbox · claude in a narrow pane: the agent is 46 columns, drawn at its own size.
  { ids: ['D3.14'], sample: across, run: async (at) => {
    // Its wait reads the agent's text, which WebGL draws in a canvas.
    await drawWithDom(at.page);
    await twoPanes(at);
    const narrow = ['● Write(src/billing.rs)', '  Do you want to make this edit', '  to billing.rs?', '  ❯ 1. Yes', "    2. Yes, and don't ask again", '       this session', '    3. No, and tell Claude what', '       to do differently'];
    at.machine.send({ type: 'screen', agent: OPENBOX_CLAUDE, seq: 2, full: true, rows: 24, cols: 46, bytes: Buffer.from(narrow.join('\r\n')).toString('base64') });
    await expect(at.page.getByText('to do differently')).toBeVisible();
  } },
  { ids: ['D15.2'], sample: across, run: async (at) => {
    await tree(at);
    await openAgent(at.page, 'codex · health endpoint');
    await drawn(at, GL_CODEX);
    await inPane(at);
    await button(at, 'Layout').click();
    await expect(at.page.getByRole('menu', { name: 'Layout' })).toBeVisible();
  } },
  { ids: ['D15.3'], sample: withDocs, run: async (at) => {
    await tree(at);
    await item(at, 'claude · billing export').click();
    await layout(at, 'Split right', 'openbox · claude');
    // gl · claude below gl · codex; docs' two to the right, docs · codex below openbox · claude.
    const moves: [string, string][] = [
      ['gl · claude', 'Split down'],
      ['docs · codex', 'Move tab to the next pane'],
      ['docs · claude', 'Move tab to the next pane'],
      ['docs · codex', 'Split down'],
      ['docs · claude', 'Move tab to the next pane'],
      ['docs · claude', 'Move tab to the next pane'],
    ];
    for (const [name, item] of moves) {
      await tab(at, name).click();
      await layout(at, item, name);
    }
    await expect(at.page.locator('.pane-box')).toHaveCount(4);
    await tab(at, 'docs · codex').click();
    await drawn(at, GL_CODEX);
    await drawn(at, OPENBOX_CLAUDE);
    await inPane(at);
    await layout(at, 'Split right', 'docs · codex');
    await expect(at.page.getByText('Four panes at most.', { exact: false })).toBeVisible();
  } },
  { ids: ['D15.4'], sample: across, run: async (at) => {
    await twoPanes(at);
    // gl · codex shown from its row, selected in the tree as the card draws it.
    await item(at, 'codex · health endpoint').click();
    await inPane(at);
    // gl · claude held over the right pane's lower fifth, not yet let go.
    const from = (await tab(at, 'gl · claude').boundingBox())!;
    const to = (await at.page.locator('.pane-box').nth(1).boundingBox())!;
    await at.page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await at.page.mouse.down();
    await at.page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 6);
    await at.page.mouse.move(to.x + to.width / 2, to.y + to.height * 0.85, { steps: 8 });
    await at.page.mouse.move(to.x + to.width / 2, to.y + to.height * 0.86);
    await expect(at.page.locator('.drop-zone--down')).toBeVisible();
  } },
  // 12 · Terminal and Conversation: claude in weft waits on its question.
  { ids: ['M12.1', 'D12.1', 'M12.4'], sample: twelve, run: conversing },
  { ids: ['M12.2', 'D12.2'], sample: twelve, run: async (at) => {
    await conversing(at);
    await at.page.getByRole('button', { name: /^▸ 4 tool steps/ }).click();
    await expect(at.page.getByText('cargo clippy')).toBeVisible();
  } },
  { ids: ['M12.3', 'D12.3'], sample: twelve, run: (at) => onClaude(at, TWELVE) },
  // The header names the agent by what it was asked; the list has gl's team, its agents in panes under it.
  { ids: ['M14.1'], sample: acrossTeams, run: async (at) => {
    await tree(at);
    await openAgent(at.page, 'codex · add a retry with backoff to the uploader');
    await drawn(at, GL_CODEX);
    await expect(at.page.locator('.agent-name-text')).toHaveText('add a retry with backoff to the uploader');
  } },
  { ids: ['M14.2'], sample: acrossTeams, run: async (at) => {
    await tree(at);
    await openAgent(at.page, 'codex · add a retry with backoff to the uploader');
    await drawn(at, GL_CODEX);
    await at.page.locator('.agent-name').click();
    const list = at.page.getByRole('dialog', { name: 'Agents' });
    await expect(list.getByRole('button', { name: 'genre-watch · researcher' })).toBeVisible();
    await expect(list.getByRole('button', { name: /Do the day/ })).toHaveCount(0);
  } },
  // A team's pane, from the list: its header names it `<team> · <agent>`.
  { ids: ['M14.team'], sample: acrossTeams, run: async (at) => {
    await tree(at);
    await openAgent(at.page, 'codex · add a retry with backoff to the uploader');
    await drawn(at, GL_CODEX);
    await at.page.locator('.agent-name').click();
    await at.page.getByRole('dialog', { name: 'Agents' }).getByRole('button', { name: 'genre-watch · lead' }).click();
    await expect(at.page.locator('.agent-name-text')).toHaveText('genre-watch · lead');
  } },

  // 17 · Ask with a route, plan and rules; Eval and Seal in one dialog each; after a Seal.
  ...(['M17.1', 'D17.1'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    at.machine.sheet = () => SHEET;
    await asked(at, BUILD);
    await expect(sheet(at).getByText('Step Loop')).toBeVisible();
  } })),
  ...(['M17.2', 'D17.2'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    at.machine.sheet = () => SHEET;
    at.machine.onAct = staging(CLAUDE, 'Ask claude?', 'This is exactly what claude will receive.', PROMPT);
    await asked(at, BUILD);
    await expect(sheet(at).getByText('Step Loop')).toBeVisible();
    await sheet(at).getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(at.page.getByRole('dialog', { name: 'Ask claude?' })).toBeVisible();
  } })),
  ...(['M17.3', 'D17.3'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    // What it reads: 3 commits and 14 files since its first Ask this morning.
    const reads = { since: 'ask', when: new Date(new Date().setHours(9, 12, 0, 0)).toISOString(), commits: 3, files: 14, skipped: { generated: 1, binary: 1 }, large: false };
    const stage = staged(CODEX, 'Eval this work?', 'health endpoint · 2 Asks\nClaude Code reads the whole change against what you asked, and reads again only where it is unsure.\nNothing is typed into the agent’s pane.', { word: 'act.eval', warn: false });
    at.machine.onAct = (m) => stage(m).map((o) => (o.type === 'pending' ? { ...o, reads } : o));
    await folded(at);
    if (at.wide) await agentOpen(at, 'codex');
    else await tree(at);
    await item(at, 'health endpoint').click();
    await at.page.locator('.tree-acts').getByRole('button', { name: 'Eval', exact: true }).click();
    await expect(at.page.getByRole('dialog', { name: 'Eval this work?' })).toBeVisible();
  } })),
  // 17.28: the dialog once output/ was ignored, the evidence still to mark and a nested repository said.
  ...(['M17.28', 'D17.28'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    const reads = {
      since: 'ask', when: '2026-11-08T10:00:00Z', commits: 52, files: 13852, files_before: 14181, skipped: { generated: 0, vendored: 0, binary: 19, lock: 2 },
      folder: 'research/papers/to-err-is-agentic/evidence/', folder_files: 13708, large: true,
      findings: [{ ...SKIP_OUTPUT, added: true }, SKIP_EVIDENCE, { kind: 'sub_repo', path: 'homepage/', files: 12, bytes: 0, commits: 0, kinds_of_files: [], fix: null }],
    };
    const stage = staged(CODEX, 'Eval this work?', 'health endpoint · 2 Asks\nClaude Code reads the whole change against what you asked, and reads again only where it is unsure.\nNothing is typed into the agent’s pane.', { word: 'act.eval', warn: false });
    at.machine.onAct = (m) => stage(m).map((o) => (o.type === 'pending' ? { ...o, reads } : o));
    await folded(at);
    if (at.wide) await agentOpen(at, 'codex');
    else await tree(at);
    await item(at, 'health endpoint').click();
    await at.page.locator('.tree-acts').getByRole('button', { name: 'Eval', exact: true }).click();
    await expect(at.page.getByRole('dialog', { name: 'Eval this work?' }).locator('.skip-row--added')).toBeVisible();
  } })),
  // 17.31: the Eval dialog of fix login, with health endpoint begun on top of it: it reads fix login's own change.
  ...(['M17.31', 'D17.31'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    const today = (h: number, m: number) => new Date(new Date().setHours(h, m, 0, 0)).toISOString();
    const reads = { since: 'ask', when: today(9, 12), commits: 2, files: 6, skipped: {}, large: false, until: { ask: 'ask_3', title: 'health endpoint', time: today(10, 40) } };
    const stage = staged(CLAUDE, 'Eval this work?', 'fix login · 2 Asks\nClaude Code reads the whole change against what you asked, and reads again only where it is unsure.\nNothing is typed into the agent’s pane.', { word: 'act.eval', warn: false });
    at.machine.onAct = (m) => stage(m).map((o) => (o.type === 'pending' ? { ...o, reads } : o));
    await barOn(at);
    const dialog = at.page.getByRole('dialog', { name: 'Eval this work?' });
    await expect(dialog.getByText('Claude Code reads this work’s own change', { exact: false })).toBeVisible();
    await expect(dialog.getByText('health endpoint', { exact: false }).first()).toBeVisible();
  } })),
  // 17.25: Eval's yes, still opening: its steps, the files read so far and the bar filled by the share done.
  ...(['M17.25', 'D17.25'] as const).map((id): Screen => ({ ids: [id], sample: waiting, run: async (at) => {
    const stage = staged(CODEX, 'Eval this work?', 'health endpoint · 2 Asks\nClaude Code reads the whole change against what you asked, and reads again only where it is unsure.\nNothing is typed into the agent’s pane.', { word: 'act.eval', warn: false });
    at.machine.onAct = (m) => stage(m).map((o) => (o.type === 'pending' ? { ...o, reads: { since: 'ask', when: new Date(new Date().setHours(9, 12, 0, 0)).toISOString(), commits: 3, files: 14, skipped: {}, large: false } } : o));
    // The yes is never answered: the Eval is still opening.
    let req: unknown = null;
    at.machine.onResolve = (m) => ((req = m.yes ? m.req : req), []);
    await folded(at);
    if (at.wide) await agentOpen(at, 'codex');
    else await tree(at);
    await item(at, 'health endpoint').click();
    await at.page.locator('.tree-acts').getByRole('button', { name: 'Eval', exact: true }).click();
    await at.page.getByRole('dialog', { name: 'Eval this work?' }).getByRole('button', { name: 'Eval', exact: true }).click();
    await expect.poll(() => req).not.toBeNull();
    at.machine.send({ type: 'progress', project: 'weft', req, job: {
      id: 'job_5', kind: 'eval_open', on: { work: 'ask_3' }, age_ms: 18_000, share: 0.2,
      steps: [
        { key: 'step.reading_change', state: 'now', ms: 18_000, done: 38, total: 103, unit: 'files', args: { new: '9' } },
        { key: 'step.dividing', state: 'next' },
        { key: 'step.preparing_readers', state: 'next' },
        { key: 'step.starting_readers', state: 'next', args: { harness: 'Claude Code' } },
        { key: 'step.waiting_ready', state: 'next', args: { agent: 'Claude Code' } },
      ],
    } });
    await expect(at.page.getByRole('dialog', { name: 'Opening the Eval…' }).locator('.wait-step-count')).toHaveText('38 of 103 files · 9 of them new');
  } })),
  // 17.26: Seal's yes, still sealing: its steps, the files read as they are now, and the bar.
  ...(['M17.26', 'D17.26'] as const).map((id): Screen => ({ ids: [id], sample: waiting, run: async (at) => {
    // The act is never answered: the Seal is still under way.
    let req: unknown = null;
    at.machine.onAct = (m) => ((req = m.req), []);
    await folded(at);
    if (at.wide) await agentOpen(at, 'codex');
    else await tree(at);
    await item(at, 'health endpoint').click();
    await at.page.locator('.tree-acts').getByRole('button', { name: 'Seal', exact: true }).click();
    await at.page.getByRole('dialog', { name: 'Seal this work?' }).getByRole('button', { name: 'Seal', exact: true }).click();
    await expect.poll(() => req).not.toBeNull();
    at.machine.send({ type: 'progress', project: 'weft', req, job: {
      id: 'job_7', kind: 'seal', on: { work: 'ask_3' }, age_ms: 9_000, share: 0.4,
      steps: [
        { key: 'step.checking_work', state: 'done', ms: 2_000 },
        { key: 'step.reading_files_now', state: 'now', ms: 7_000, done: 8412, total: 15902, unit: 'files' },
        { key: 'step.writing_decision', state: 'next' },
        { key: 'step.noting_git', state: 'next' },
      ],
    } });
    await expect(at.page.getByRole('dialog', { name: 'Sealing…' }).locator('.wait-step-count')).toHaveText('8,412 of 15,902 files');
  } })),
  // 11.14: a Seal's Details while its receipt is checked, the files counted, the rest still coming.
  ...(['M11.14', 'D11.14'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    // Its facts come at once; RingFrame's check of its receipt is never answered.
    at.machine.onRead = (m) => (m.what === 'receipt' ? { type: 'noop' } : null);
    await tree(at);
    const unit = item(at, 'readme fix');
    if (at.wide) await unit.click();
    else await unit.getByRole('button', { name: 'Details of readme fix' }).click();
    await at.page.locator('.workflow').getByRole('button', { name: 'Seal 4', exact: true }).click();
    at.machine.send({ type: 'progress', project: 'weft', job: {
      id: 'job_8', kind: 'seal_check', on: { seal: 'rcp_7f3a2c' }, age_ms: 3_000, share: 0.53,
      steps: [{ key: 'step.reading_files_now', state: 'now', ms: 3_000, done: 8412, total: 15902, unit: 'files' }],
    } });
    await expect(at.page.locator('.wait-fact .wait-fact-count')).toHaveText('8,412 of 15,902 files');
  } })),
  // 11.15: the same Seal's receipt could not be checked: why, in amber, and Try again.
  ...(['M11.15', 'D11.15'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    at.machine.onRead = (m) => (m.what === 'receipt' ? { type: 'error', req: m.req, code: 'refused', message: "RingFrame could not read the Seal's record (seals/seal_01M7….json is missing)" } : null);
    await tree(at);
    const unit = item(at, 'readme fix');
    if (at.wide) await unit.click();
    else await unit.getByRole('button', { name: 'Details of readme fix' }).click();
    await at.page.locator('.workflow').getByRole('button', { name: 'Seal 4', exact: true }).click();
    await expect(at.page.getByRole('alert').getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
  } })),
  // 17.32: the Eval dialog of a large change: what it reads, the amber note, and its choice, handled with the Eval picked.
  ...(['M17.32', 'D17.32'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    at.machine.onAct = (m) => largeEval(m);
    await folded(at);
    if (at.wide) await agentOpen(at, 'codex');
    else await tree(at);
    await item(at, 'health endpoint').click();
    await at.page.locator('.tree-acts').getByRole('button', { name: 'Eval', exact: true }).click();
    const dialog = at.page.getByRole('dialog', { name: 'Eval this work?' });
    await expect(dialog.getByRole('radio', { name: /Handle with the Eval/ })).toBeChecked();
    await expect(dialog.getByRole('button', { name: 'Eval', exact: true })).toBeVisible();
  } })),
  // 17.33: handled with the Eval: the work's agent marks data and output, and the Eval starts when it is done.
  ...(['M17.33', 'D17.33'] as const).map((id): Screen => ({ ids: [id], sample: waiting, run: async (at) => {
    at.machine.onAct = (m) => largeEval(m);
    let req: unknown = null;
    let mark: unknown = null;
    at.machine.onResolve = (m) => ((req = m.yes ? m.req : req), (mark = m.mark ?? false), []);
    await folded(at);
    if (at.wide) await agentOpen(at, 'codex');
    else await tree(at);
    await item(at, 'health endpoint').click();
    await at.page.locator('.tree-acts').getByRole('button', { name: 'Eval', exact: true }).click();
    await at.page.getByRole('dialog', { name: 'Eval this work?' }).getByRole('button', { name: 'Eval', exact: true }).click();
    await expect.poll(() => req).not.toBeNull();
    expect(mark).toBe(true);
    at.machine.send({ type: 'progress', project: 'weft', req, job: {
      id: 'job_6', kind: 'eval_open', on: { work: 'ask_3', harness: 'claude' }, age_ms: 41_000,
      steps: [
        { key: 'step.asked_agent', state: 'done', ms: 2_000, args: { agent: 'Claude Code' } },
        { key: 'step.marking', state: 'now', ms: 39_000 },
        { key: 'step.reading_change', state: 'next', unit: 'files' },
        { key: 'step.dividing', state: 'next' },
        { key: 'step.preparing_readers', state: 'next' },
        { key: 'step.starting_readers', state: 'next', args: { harness: 'Claude Code' } },
        { key: 'step.waiting_ready', state: 'next', args: { agent: 'Claude Code' } },
      ],
    } });
    const bar = at.page.getByRole('dialog', { name: 'Marking data and output…' });
    await expect(bar).toContainText('health endpoint · Claude Code · the Eval starts when it is done');
    await expect(bar.getByRole('button', { name: 'Cancel the Eval', exact: true })).toBeVisible();
  } })),
  ...([['M17.4', false], ['D17.4', false], ['M17.5', true], ['D17.5', true]] as const).map(([id, why]): Screen => ({
    ids: [id],
    sample: () => withTree((t) => (t[0].work.units[1].status = { state: 'evaluated', report: reportOf('found') })),
    run: async (at) => {
      at.machine.reads.units.ask_3 = health({ state: 'evaluated', report: reportOf('found') }, DRIFTED, null);
      at.machine.reads.questions = { ask_3: SEAL_QUESTIONS };
      if (at.wide) {
        await workOpen(at, 'health endpoint');
        await at.page.locator('.detail-acts').getByRole('button', { name: 'Seal', exact: true }).click();
      } else {
        await tree(at);
        await item(at, 'health endpoint').click();
        await at.page.locator('.tree-acts').getByRole('button', { name: 'Seal', exact: true }).click();
      }
      // 17.4 is the second of five questions, answered; 17.5 the review of all five with the decision.
      const dialog = at.page.getByRole('dialog', { name: 'Seal health endpoint' });
      await expect(dialog).toBeVisible();
      const next = dialog.getByRole('button', { name: 'Next', exact: true });
      const pick = async (label: string) => {
        await dialog.locator('.seal-label').waitFor();
        await dialog.getByRole('radio', { name: label, exact: true }).click();
      };
      await pick('Not wanted');
      await next.click();
      await pick('Not wanted');
      if (!why) return;
      await next.click();
      await pick('I wanted this');
      await next.click();
      await pick('Later');
      await next.click();
      await pick('Not sure');
      await next.click();
      await expect(dialog.getByRole('heading', { name: 'Your answers' })).toBeVisible();
      await dialog.getByRole('radiogroup', { name: 'Decision' }).getByRole('radio', { name: 'Rejected' }).click();
      await dialog.getByRole('radiogroup', { name: 'Why' }).getByRole('radio', { name: 'Not what I asked' }).click();
    },
  })),
  // 17.29: the third question, against a rule of the project, answered; 17.30: the fourth, a decision asked again since its file changed.
  ...([['M17.29', 3], ['D17.29', 3], ['M17.30', 4], ['D17.30', 4]] as const).map(([id, n]): Screen => ({
    ids: [id],
    sample: () => withTree((t) => (t[0].work.units[1].status = { state: 'evaluated', report: reportOf('found') })),
    run: async (at) => {
      at.machine.reads.units.ask_3 = health({ state: 'evaluated', report: reportOf('found') }, DRIFTED, null);
      at.machine.reads.questions = { ask_3: RULED_QUESTIONS };
      if (at.wide) {
        await workOpen(at, 'health endpoint');
        await at.page.locator('.detail-acts').getByRole('button', { name: 'Seal', exact: true }).click();
      } else {
        await tree(at);
        await item(at, 'health endpoint').click();
        await at.page.locator('.tree-acts').getByRole('button', { name: 'Seal', exact: true }).click();
      }
      const dialog = at.page.getByRole('dialog', { name: 'Seal health endpoint' });
      await expect(dialog).toBeVisible();
      const next = dialog.getByRole('button', { name: 'Next', exact: true });
      const pick = async (label: string) => {
        await dialog.locator('.seal-label').waitFor();
        await dialog.getByRole('radio', { name: label, exact: true }).click();
      };
      await pick('Not wanted');
      await next.click();
      await pick('Not wanted');
      await next.click();
      await expect(dialog.locator('.seal-rule')).toBeVisible();
      await pick('Not wanted');
      if (n === 3) return;
      await next.click();
      await expect(dialog.locator('.seal-file')).toHaveText('src/session.rs');
      await pick('I wanted this');
    },
  })),
  // 17.38: the fourth question, Still want it?, answered Later; 17.37: the fifth, What did you mean?, a reading picked.
  ...([['M17.38', 4], ['D17.38', 4], ['M17.37', 5], ['D17.37', 5]] as const).map(([id, n]): Screen => ({
    ids: [id],
    sample: () => withTree((t) => (t[0].work.units[1].status = { state: 'evaluated', report: reportOf('found') })),
    run: async (at) => {
      at.machine.reads.units.ask_3 = health({ state: 'evaluated', report: reportOf('found') }, DRIFTED, null);
      at.machine.reads.questions = { ask_3: MEANT_QUESTIONS };
      if (at.wide) {
        await workOpen(at, 'health endpoint');
        await at.page.locator('.detail-acts').getByRole('button', { name: 'Seal', exact: true }).click();
      } else {
        await tree(at);
        await item(at, 'health endpoint').click();
        await at.page.locator('.tree-acts').getByRole('button', { name: 'Seal', exact: true }).click();
      }
      const dialog = at.page.getByRole('dialog', { name: 'Seal health endpoint' });
      await expect(dialog).toBeVisible();
      const next = dialog.getByRole('button', { name: 'Next', exact: true });
      const pick = async (label: string) => {
        await dialog.locator('.seal-label').waitFor();
        await dialog.getByRole('radio', { name: label, exact: true }).click();
      };
      for (const answer of ['Not wanted', 'Not wanted', 'I wanted this']) {
        await pick(answer);
        await next.click();
      }
      await pick('Later');
      if (n === 4) return;
      await next.click();
      await pick(MEANT_QUESTIONS[4].readings[0]);
    },
  })),
  ...(['M17.6', 'D17.6'] as const).map((id): Screen => ({ ids: [id], sample: judging, run: async (at) => {
    await evalView(at, RUNNING);
    // Its readers' job: each step's time, and the reads counted on the one under way.
    at.machine.send({ type: 'progress', project: 'weft', job: { id: 'job_r', kind: 'readers', on: { work: 'ask_3', eval: 'evl_3' }, age_ms: 271_000, steps: [
      { key: 'step.a', state: 'done', ms: 6_000 }, { key: 'step.b', state: 'now', ms: 265_000, done: 3, total: 7, unit: 'reads' }, { key: 'step.c', state: 'next' }, { key: 'step.d', state: 'next' },
    ] } });
    await expect(at.page.locator('.wait-step-count')).toHaveText('3 of 7 read');
  } })),
  ...(['M17.10', 'D17.10'] as const).map((id): Screen => ({ ids: [id], sample: judging, run: async (at) => {
    at.machine.onAct = staged(CODEX, 'Stop this Eval?', 'The judges of Build account erasure stop, and the Eval is voided.', { word: 'dialog.stop_eval.go', warn: true });
    await evalView(at, RUNNING);
    await button(at, 'Stop Eval').click();
    await expect(at.page.getByRole('dialog', { name: 'Stop this Eval?' })).toBeVisible();
  } })),
  ...(['M17.11', 'D17.11'] as const).map((id): Screen => ({ ids: [id], sample: sealedAs('accepted'), run: async (at) => {
    at.machine.reads.units.ask_3 = health({ state: 'sealed', decision: 'accepted' }, ALIGNED, { step: 'seal', seal: 'sel_8k2', n: 2, decision: 'accepted', aside: '11:32 · by you' }, []);
    await workOpen(at, 'health endpoint');
  } })),
  ...(['M17.12', 'D17.12', 'M17.13', 'D17.13', 'M17.17', 'D17.17'] as const).map((id): Screen => ({ ids: [id], sample: sealedAs('rejected'), run: async (at) => {
    at.machine.reads.units.ask_3 = health({ state: 'sealed', decision: 'rejected' }, DRIFTED, { step: 'seal', seal: 'sel_8k2', n: 2, decision: 'rejected', reason: 'broke something', aside: '11:32 · by you' }, ['follow_up', 'undo']);
    at.machine.onRead = (m) => (m.what === 'remedy' ? { type: 'ok', req: m.req, remedy: REMEDY } : m.what === 'commits' ? { type: 'ok', req: m.req, commits: { commits: COMMITS } } : null);
    at.machine.sheet = () => FIX_SHEET;
    await workOpen(at, 'health endpoint');
    if (id.endsWith('17.13')) {
      await button(at, 'Follow up').click();
      await expect(sheet(at).getByText('Minimal diff')).toBeVisible();
    }
    if (id.endsWith('17.17')) {
      await button(at, 'Undo').click();
      await expect(at.page.getByRole('dialog', { name: 'Undo this work?' })).toBeVisible();
    }
  } })),
  ...(['M17.18', 'D17.18'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    at.machine.onRead = (m) => (m.what === 'done' ? { type: 'ok', req: m.req, done: { total: DONE_ROWS.length, rows: DONE_ROWS, next: null } } : null);
    await tree(at);
    await at.page.getByRole('treeitem', { name: /sealed earlier/ }).click();
    await expect(at.page.getByRole('tree', { name: 'Done' })).toBeVisible();
    // The desktop card has the first sealed row's work open beside the list.
    if (at.wide) {
      at.machine.reads.units.ask_3 = health({ state: 'sealed', decision: 'rejected' }, DRIFTED, { step: 'seal', seal: 'sel_8k2', n: 2, decision: 'rejected', reason: 'broke something', aside: '11:32 · by you' }, ['follow_up', 'undo']);
      await item(at, 'health endpoint').click();
      await expect(at.page.locator('.workflow')).toBeVisible();
    }
  } })),
  ...(['M17.19', 'D17.19'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    await settingsOpen(at);
    await at.page.getByRole('button', { name: "weft's settings" }).first().click();
    await at.page.getByText('Git note', { exact: true }).click();
    await expect(at.page.getByRole('dialog', { name: 'Record Seals as Git notes?' })).toBeVisible();
  } })),
  ...(['M17.22', 'D17.22'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    at.machine.sheet = () => UNSURE;
    await asked(at, UNKNOWN);
    await expect(sheet(at).getByText('Pick a route to ask.')).toBeVisible();
  } })),
  ...(['M17.23', 'D17.23'] as const).map((id): Screen => ({ ids: [id], run: async (at) => {
    // Sense answers the empty sheet, then reads the words and has not answered yet.
    at.machine.sheet = (q) => (q.words ? null : UNSURE);
    await askOpen(at);
    if (at.wide) await sendTo(at, 'claude');
    await expect.poll(() => at.machine.of('settings').some((m) => m.what === 'ask' && String(m.unit).includes('"claude"'))).toBe(true);
    await expect(sheet(at).getByText('Pick a route to ask.')).toBeVisible();
    await sheet(at).getByRole('textbox').fill(UNKNOWN);
    await expect(sheet(at).getByText('Sensing your best fit…')).toBeVisible();
  } })),
  // 17.24: one amber line beside the acts, never a stop. Weft reads codex as not set up
  // (as the card), or RingFrame alone will not draft its Ask; and the same line in 17.3 and 17.4.
  ...(['M17.24', 'D17.24', 'M17.24-refused', 'D17.24-refused'] as const).map((id): Screen => ({ ids: [id],
    sample: () => withTree((t) => {
      if (id.endsWith('refused')) return;
      t[0].agents.rows.filter((r) => r.harness === 'codex').forEach((r) => (r.ask = { key: 'why.not_set_up', harness: 'codex' }));
    }),
    run: async (at) => {
      at.machine.sheetRefused = { codex: 'codex has no RingFrame plugin.' };
      await folded(at);
      await agentOpen(at, 'codex');
      if (at.wide) await at.page.locator('.tree-acts').getByRole('button', { name: 'Ask', exact: true }).click();
      else await at.page.locator('.appbar').getByRole('button', { name: 'Ask', exact: true }).click();
      await sheet(at).getByRole('textbox').fill(UNKNOWN);
      await expect(sheet(at).locator('.ask-hint')).toHaveText(id.endsWith('refused')
        ? 'This agent may not take an Ask: codex has no RingFrame plugin.'
        : 'codex is not set up for RingFrame. Set it up on studio, in Settings › Agent apps.');
    },
  })),
  ...(['M17.24-eval', 'D17.24-eval', 'M17.24-seal', 'D17.24-seal'] as const).map((id): Screen => ({ ids: [id],
    sample: () => withTree((t) => {
      const u = t[0].work.units[1];
      u.status = { state: 'evaluated', report: reportOf('found') };
      Object.assign(u, { eval: { key: 'why.not_set_up', harness: 'codex' }, seal: { key: 'why.not_set_up', harness: 'codex' } });
    }),
    run: async (at) => {
      const name = id.endsWith('eval') ? 'Eval this work?' : 'Seal this work?';
      at.machine.onAct = staged(CODEX, 'Eval this work?', 'health endpoint · 2 Asks\nClaude Code reads the whole change against what you asked, and reads again only where it is unsure.\nNothing is typed into the agent’s pane.', { word: 'act.eval', warn: false });
      await folded(at);
      if (at.wide) await agentOpen(at, 'codex');
      else await tree(at);
      await item(at, 'health endpoint').click();
      await at.page.locator('.tree-acts').getByRole('button', { name: id.endsWith('eval') ? 'Eval' : 'Seal', exact: true }).click();
      await expect(at.page.getByRole('dialog', { name }).locator('.ask-hint')).toHaveText('codex is not set up for RingFrame. Set it up on studio, in Settings › Agent apps.');
    },
  })),
  // 20 · Teams. Every team card is as tall as its card.
  // Its agents' waits read: the bell counts the round ready alone.
  ...(['M20.1', 'D20.1'] as const).map((id): Screen => ({ ids: [id], sample: () => {
    const s = withTeams(() => [gameView(), deliveryView()], GAME_UNITS)();
    return { ...s, agents: s.agents.map((a) => ({ ...a, read: true })) };
  }, run: async (at) => {
    await tall(at, at.wide ? 1000 : 1390);
    await teamOpen(at, 'game research');
  } })),
  ...(['M20.4', 'D20.4'] as const).map((id): Screen => ({ ids: [id], sample: withTeams(() => [deliveryView()]), run: (at) => makeTeamAt(at, 'pick') })),
  ...(['M20.5', 'D20.5'] as const).map((id): Screen => ({ ids: [id], sample: withTeams(() => [deliveryView()]), run: async (at) => {
    await tall(at, at.wide ? 800 : 803);
    await makeTeamAt(at, 'pane');
  } })),
  ...(['M20.6', 'D20.6'] as const).map((id): Screen => ({ ids: [id], sample: coachSample, run: async (at) => {
    await tall(at, at.wide ? 920 : 1180);
    await drawWithDom(at.page);
    await teamOpen(at, 'game research');
    await button(at, 'Coach').click();
    await expect.poll(() => at.machine.of('act').some((m) => m.act === 'weave.coach' && m.id === 'game-research')).toBe(true);
    await onScreen(at, COACH, COACHING);
  } })),
  ...(['M20.14', 'D20.14'] as const).map((id): Screen => ({ ids: [id], sample: reviewSample, run: async (at) => {
    await tall(at, at.wide ? 754 : 760);
    at.machine.onRead = (m) => (m.what === 'work' ? { type: 'ok', req: m.req, work: { steps: m.unit === 'ask_g0' ? [{ step: 'eval', eval: 'evl_28' }] : [] } }
      : m.what === 'eval' ? { type: 'ok', req: m.req, eval: { eval: 'evl_28', n: 1, judging: false, report: { faults: 1, cannot_settle: 0, declared: 0, against_decisions: 0 }, judged_by: null, at: today(18, 10, 2), headline: null, items: [{ key: 'a', kind: 'look', text: "a rival's price has no source" }, ...['b', 'c', 'd', 'e'].map((key) => ({ key, kind: 'settled', text: key }))], questions: 0, checks: [], asks: [], sealed: null, seal: null } }
      : m.what === 'changes' && m.unit === 'ask_g0' ? { type: 'ok', req: m.req, changes: { repos: [{ repo: 'game-notes', total_added: 142, total_removed: 8, files: [
        { path: 'features/2026-11-28.md', status: 'added', added: 96, removed: 0 },
        { path: 'prices/rivals.csv', status: 'modified', added: 38, removed: 8 },
        { path: 'sources.md', status: 'modified', added: 8, removed: 0 },
      ] }] } }
      : null);
    await teamOpen(at, 'game research');
    await button(at, 'Review').click();
    await at.page.getByRole('button', { name: /Round · Nov 28/ }).click();
    await expect(at.page.getByText('prices/rivals.csv')).toBeVisible();
  } })),
  ...(['M20.9', 'D20.9'] as const).map((id): Screen => ({ ids: [id], sample: withTeams(() => [deliveryView()]), run: async (at) => {
    await tall(at, at.wide ? 800 : 803);
    await makeTeamAt(at, 'round');
  } })),
  ...(['M20.10', 'D20.10'] as const).map((id): Screen => ({ ids: [id], sample: withTeams(() => [deliveryView(), draftView()]), run: (at) => teamOpen(at, 'game research') })),
  ...(['M20.7', 'D20.7'] as const).map((id): Screen => ({ ids: [id], sample: () => {
    const s = withTeams(() => [heldView(), { ...deliveryView(), stopping: true }], GAME_UNITS)();
    return { ...s, agents: s.agents.map((a) => ({ ...a, read: true })) };
  }, run: async (at) => {
    await tall(at, at.wide ? 1080 : 1460);
    await teamOpen(at, 'game research');
  } })),
  ...(['M20.12', 'D20.12'] as const).map((id): Screen => ({ ids: [id], sample: noticesSample, run: async (at) => {
    await tall(at, at.wide ? 640 : 720);
    await tree(at);
    await at.page.locator('.bell').click();
    await expect(at.page.locator('.notice').first()).toBeVisible();
  } })),
  ...(['M20.8', 'D20.8'] as const).map((id): Screen => ({ ids: [id], sample: withTeams(() => [deliveryView(), notesView()], NOTES_UNITS), run: (at) => teamOpen(at, 'release notes') })),
  // Everything read: the bell is grey.
  ...(['M20.11', 'D20.11'] as const).map((id): Screen => ({ ids: [id], sample: () => {
    const s = withTeams(() => {
      const game = gameView();
      for (const c of game.cards) c.read = true;
      return [game, deliveryView()];
    }, GAME_UNITS)();
    return { ...s, agents: s.agents.map((a) => ({ ...a, read: true })) };
  }, run: async (at) => {
    await teamOpen(at, 'game research');
    await button(at, 'Settings').click();
    await expect(at.page.getByRole('checkbox').first()).toBeAttached();
  } })),
  // TEAMS in the phone's tree.
  { ids: ['M20.tree'], sample: withTeams(() => [gameView(), deliveryView(), RESEARCH_VIEW], GAME_UNITS), run: async (at) => {
    await tree(at);
    await expect(at.page.getByText('TEAMS')).toBeVisible();
  } },
  // 18 · Files an agent named, opened from its Conversation in the viewer, over it on every size.
  { ids: ['M18.1', 'D18.1'], sample: glQ3(), run: async (at) => {
    at.machine.files = await served();
    await q3Conversation(at);
  } },
  { ids: ['M18.2', 'D18.2'], sample: glQ3(), run: (at) => fileOpen(at, REPORT) },
  // The phone's card opens the sheet codex wrote, the desktop's the one it checked against.
  { ids: ['M18.3', 'D18.3'], sample: glQ3(), run: (at) => fileOpen(at, at.wide ? Q2 : Q3) },
  { ids: ['M18.4', 'D18.4'], sample: glQ3(), run: (at) => fileOpen(at, HTML_PAGE) },
  { ids: ['M18.5', 'D18.5'], sample: glQ3(true), run: (at) => fileOpen(at, BOARD, [], async (viewer) => {
    await expect(viewer.locator('.viewer-count')).toHaveText('1 / 6');
    await expect(viewer.locator('.viewer-cover')).toHaveCount(0);
  }) },
  { ids: ['M18.6', 'D18.6'], sample: glQ3(), run: (at) => fileOpen(at, REPORT, [REPORT.path], async (viewer) => {
    await expect(viewer.getByText('out/report.md was moved or deleted.')).toBeVisible();
  }) },
  { ids: ['M18.7', 'D18.7'], sample: glQ3(true), run: (at) => fileOpen(at, ORDERS, [], async (viewer) => {
    await expect(viewer.getByText('Loading 61 of 184 MB')).toBeVisible();
  }) },
  { ids: ['M18.8', 'D18.8'], sample: glQ3(true), run: (at) => fileOpen(at, DECK, [], async (viewer) => {
    await expect(viewer.getByText("deck.pptx can't be shown here.")).toBeVisible();
  }) },
  // Paused at 0:14, as the card draws it.
  { ids: ['M18.9', 'D18.9'], sample: glQ3(true), run: (at) => fileOpen(at, VIDEO, [], async (viewer) => {
    await expect(viewer.locator('.viewer-cover')).toHaveCount(0);
    // Played a moment, then paused at 0:14: the player's own loading mark goes.
    await viewer.locator('video').evaluate(async (v: HTMLVideoElement) => {
      v.muted = true;
      await v.play();
      v.pause();
      await new Promise((done) => {
        v.addEventListener('seeked', done, { once: true });
        v.currentTime = 14;
      });
    });
  }) },
  { ids: ['M18.10', 'D18.10'], sample: glQ3(true), run: (at) => fileOpen(at, PROPOSAL) },
  { ids: ['M18.11', 'D18.11'], sample: glQ3(true), run: (at) => fileOpen(at, NOTEBOOK_FILE) },
  { ids: ['M18.12', 'D18.12'], sample: glQ3(), run: (at) => fileOpen(at, SCRIPT) },
  { ids: ['M17.20', 'M17.21'], note: 'A push notification, drawn by the phone itself; e2e/desktop-push.spec.ts checks that a push shows and opens where it says.' },
  { ids: ['M10.4'], note: 'A push notification, drawn by the phone itself; e2e/desktop-push.spec.ts checks that it shows and opens the agent.' },
  { ids: ['D10.3'], note: 'A browser notification, drawn by the system; e2e/desktop-push.spec.ts checks that it shows and opens the agent.' },
];

for (const s of SCREENS) {
  for (const id of s.ids) {
    test(id, async ({ page, context }, info) => {
      const wide = id.startsWith('D');
      test.skip(wide !== (info.project.name === 'gallery-desktop'), 'the other frame');
      if (s.note) return writeFileSync(`${OUT}/${id}.txt`, `${s.note}\n`);
      const machine = await FakeMachine.start();
      Object.assign(machine, s.sample ? s.sample() : atlas());
      const at = { page, context, wide, machine };
      // Every card that draws docs draws it folded; a screen may fold otherwise.
      await folded(at);
      try {
        await s.run!(at);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}/${id}.png` });
        // `CARDS=1 npm run gallery`: each screen as a Toile card too.
        if (process.env.CARDS) {
          mkdirSync(`${OUT}/cards`, { recursive: true });
          writeFileSync(`${OUT}/cards/${id}.html`, await card(page, id));
        }
      } finally {
        await machine.close();
      }
    });
  }
}
