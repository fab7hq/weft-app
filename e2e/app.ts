// The app against a fake machine, as a person comes to it: signed in with the
// machine studio, the sample on it, and the moves every spec makes.
import { test as plain, expect, type BrowserContext, type Page } from '@playwright/test';
import { FakeMachine, step } from './fake-machine';
import { FOUND } from './evals';
import { ASK, CLAUDE, CLAUDE_UNIT, CODEX, NOW, agree, at, sample, told, type Sample } from './sample';
import { person, signIn } from './seed';
import { gameView, resting } from './teams';

export interface At { page: Page; context: BrowserContext; wide: boolean; machine: FakeMachine }

/** A test that begins on a machine holding a sample, closed when it ends. */
export const test = plain.extend<{ begin: (from?: () => Sample, now?: number) => Promise<At> }>({
  timezoneId: 'UTC',
  begin: async ({ page, context }, use) => {
    const made: FakeMachine[] = [];
    await use(async (from = base(), now = NOW) => {
      const machine = await FakeMachine.start();
      made.push(machine);
      Object.assign(machine, agree(from()));
      await page.clock.setFixedTime(now);
      return { page, context, wide: page.viewportSize()!.width >= 768, machine };
    });
    for (const m of made) await m.close();
  },
});
export { expect };

/** The sample with its team at work, none of its agents in a tab. */
export const base = (change: (s: Sample) => void = () => {}) => () => {
  const s = sample();
  s.weaves = { weft: [resting(gameView())] };
  change(s);
  return s;
};
/** claude's answer with code in it, and the steps after it. */
export const refreshed = base((s) => {
  s.conversations[CLAUDE] = [ASK, { id: '1.0', kind: 'agent', at: at(11, 21), text: 'The session now refreshes 60 s before it expires. If that fails it tries once more, then signs the person out.\n\n```\nrefresh_at = expires_at - 60\n```' }, ...step('2.0', 'Read', 'src/login.rs', at(11, 22), false), ...step('3.0', 'Update', 'src/login.rs', at(11, 22), false), { id: '4.0', kind: 'agent', at: at(11, 24), text: 'An hour is the shortest time a token lives, so 60 s is safe.' }];
});
export const claudeIs = (session: Parameters<typeof told>[2], more: Parameters<typeof told>[3] = {}, also: (s: Sample) => void = () => {}) => base((s) => {
  s.sessions[CLAUDE] = told(CLAUDE, 'claude', { unit: CLAUDE_UNIT, eval: { is: 'check', files: 3 }, ...structuredClone(session) }, more);
  also(s);
});
export const codexIs = (session: Parameters<typeof told>[2], more: Parameters<typeof told>[3] = {}) => base((s) => {
  s.sessions[CODEX] = told(CODEX, 'codex', session, more);
  s.tree[0].agents.rows[1].at = at(11, 30);
});
export const needs = (said: string) => ({ stands: { mark: 'needs' as const, said } });

export const button = (at: At, name: string | RegExp) => at.page.getByRole('button', { name, exact: typeof name === 'string' }).first();
export const row = (at: At, name: string | RegExp) => at.page.getByRole('treeitem', { name, exact: typeof name === 'string' }).first();
export const field = (at: At) => at.page.locator('textarea.message-input').first();

/** Signed in with studio, docs folded in the list. */
export async function open(at: At) {
  await at.page.addInitScript(() => localStorage.setItem('weft.folded', '["docs"]'));
  at.page.setDefaultTimeout(4_000);
  await signIn(at.context, person('octo', [{ name: 'studio', address: at.machine.address }]));
  await at.page.goto('/');
  await expect(at.page.locator('.tree:not(.tree-skeleton), .woven-said').first()).toBeVisible();
}
/** Its agent in front: claude's, or another's. */
export async function agent(at: At, name = 'fix login · claude') {
  await open(at);
  await row(at, name).click();
  await expect(at.page.locator('.convo').first()).toBeVisible();
}
export const codex = (at: At) => agent(at, 'health endpoint · codex');
export async function evalPage(at: At, id: string, name: string | RegExp = /Eval 1/) {
  at.machine.sessions[CLAUDE].evals = [{ id, at: globalThis.Date.UTC(2026, 10, 30, 11, 26), found: FOUND }];
  await agent(at);
  await button(at, name).click();
  await expect(at.page.locator('.ev-title')).toBeVisible();
}
export const item = (at: At, name: string | RegExp) => at.page.locator('.ev-items').getByRole('button', { name }).first();
export const team = async (at: At, name = 'game research') => {
  await open(at);
  await row(at, name).click();
  await expect(at.page.locator('.team-rows')).toBeVisible();
};


export const permission = { id: 1, child: null, tool: 'Bash', input: {}, command: 'cargo publish --dry-run', for_session: true };
/** A plan, for the person's yes. */
export const plan = {
  id: 1, child: null,
  plan: '### Refresh the token after a wake\n\nThe timer stops while the laptop sleeps, so the token can be too old when it wakes.\n\n1. `src/clock.rs`: say when more time passed than the timer counted.\n2. `src/login.rs`: on that, refresh before the next request.\n3. A test that moves the clock two hours and sends one request.\n\n**Done means** the new test passes, and fails without step 2.',
};
/** What an agent does not have: one it may have, a team's and the person's not sent, and one that waits. */
export const inbox = [
  { id: 'm2', text: 'Now show it on the account page', at: at(11, 26), state: 'unconfirmed' as const, team: false },
  { id: 'm1', text: 'Use the colours of this picture', at: at(11, 27), state: 'not_sent' as const, team: false, gone: 'colours.png' },
  { id: 'm3', text: 'scout: 3 rivals shipped a patch today, notes attached', at: at(11, 19), state: 'not_sent' as const, team: true },
];
export const waits = { id: 'm4', text: 'Then add a test for the second try', at: at(11, 28), state: 'waiting' as const, team: false };
/** Three messages with files: one that is gone, a picture and a file, and a picture alone. */
export const filesSent = (folder = '/Users/octo/.fab7/weft/files') => {
  const file = (name: string, kind?: string) => ({ path: `${folder}/${name}`, ...(kind && { now: { path: `${folder}/${name}`, kind, size: 401, modified: NOW } }) });
  const day = 24 * 3_600_000;
  return base((s) => {
    s.conversations[CLAUDE] = [
      { id: '0.0', kind: 'person', at: at(16, 40) - 9 * day, text: 'The build stops here. What is missing?', files: [file('build.log')] },
      { id: '1.0', kind: 'agent', at: at(16, 41) - 9 * day, text: 'The OpenSSL headers. Install them, then build again.' },
      { id: '2.0', kind: 'person', at: at(11, 20), text: 'The button is red here. Why?', files: [file('1/screenshot.png', 'image'), file('2/login.log', 'text')] },
      { id: '3.0', kind: 'agent', at: at(11, 21), text: 'The sign-in failed, and the button takes the error colour.' },
      { id: '4.0', kind: 'person', at: at(11, 24), text: '', files: [file('3/login-after.png', 'image')] },
    ];
  });
};
/** Two turns nobody prompted: one as a command ended, one as a timer came. */
export const woken = claudeIs({ eval: { is: 'check' as const, files: 3 }, woken: [
  { at: at(14, 6), kind: 'command', name: 'cargo test --workspace', how: 'finished' },
  { at: at(14, 30), kind: 'wake', name: 'Look at the build again' },
] }, {}, (s) => {
  const said = (id: string, kind: 'person' | 'agent', when: number, text: string) => ({ id, kind, at: when, text });
  s.conversations[CLAUDE] = [
    said('1.0', 'person', at(14, 2), 'Run all the tests, and look at the build again at 14:30'), said('2.0', 'agent', at(14, 2), 'The tests run now. I set a timer for the build.'),
    said('3.0', 'agent', at(14, 6) + 1, 'All 819 tests pass.'), said('4.0', 'agent', at(14, 30) + 1, 'The build is green.'),
  ];
});
export const works = { turn: true, eval: { is: 'works' as const } };

/** claude at work with everything its side pane can show. */
export const busy = claudeIs({
  turn: true,
  doing: { kind: 'writing', since: NOW - 4_000 },
  running: [
    { id: 'toolu_a', kind: 'agent', name: 'Find other callers', since: NOW - 130_000, doing: { kind: 'tool', tool: 'Read', arg: 'src/sync.rs', since: NOW - 2_000 }, stops: true },
    { id: 'toolu_c', kind: 'command', name: 'cargo test --workspace', since: NOW - 245_000, printed: 'test login::refresh ... ok', stops: true },
    { id: 'cron_1', kind: 'wake', name: 'Look at the build again', since: NOW - 60_000, at: Date.UTC(2026, 10, 30, 14, 30) },
  ],
  done: [{ id: 'toolu_b', name: 'Check the sign-out page', since: NOW - 200_000, at: NOW - 130_000, how: 'finished', said: 'Nothing to change' }],
  list: [
    { text: 'Read the login code', is: 'done' }, { text: 'Refresh 60 s earlier', is: 'done' }, { text: 'Try once more', is: 'done' },
    { text: 'Check other callers', is: 'now' }, { text: 'Run the tests', is: 'to_do' },
  ],
}, {}, (s) => {
  s.conversations[`${CLAUDE} toolu_a`] = [
    { id: '0.0', kind: 'person', at: at(11, 22), text: 'Find every place that refreshes a token, and say if it still waits for the token to expire.' },
    { id: '1.0', kind: 'step', at: at(11, 22), tool: 'Search', arg: '“refresh_token”', call: 'a', failed: false },
    { id: '2.0', kind: 'step', at: at(11, 23), tool: 'Read', arg: 'src/api.rs', call: 'b', failed: false },
    { id: '3.0', kind: 'step', at: at(11, 23), tool: 'Read', arg: 'src/cli.rs', call: 'c', failed: false },
    { id: '4.0', kind: 'agent', at: at(11, 24), text: 'Two places are fine. I am reading `src/sync.rs` now.' },
  ];
});
/** A microphone that hears a steady tone, or one the person does not allow. */
export const hears = (page: Page, allowed = true) => page.addInitScript((allowed) => {
  Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { value: async () => {
    if (!allowed) throw new DOMException('denied', 'NotAllowedError');
    const context = new AudioContext();
    const tone = context.createOscillator();
    const to = context.createMediaStreamDestination();
    tone.connect(to);
    tone.start();
    Object.assign(window, { heard: to.stream });
    return to.stream;
  } });
}, allowed);
