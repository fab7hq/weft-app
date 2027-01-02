// `npm run gallery`: every screen at its card's frame, named as its card is,
// to be looked at beside it; `SHEET=light npm run gallery` on the light sheet. Not a check: nothing here says how one looks.
import { mkdirSync } from 'node:fs';
import { agent, base, busy, button, claudeIs, codex, codexIs, evalPage, expect, field, filesSent, hears, inbox, item, needs, open, permission, plan, refreshed, row, team, test, woken, works, type At, waits } from './app';
import { project, sessionOf, step, steps, voice } from './fake-machine';
import { FAILED_VIEW, FOUND, REMOVED_VIEW, headOf } from './evals';
import { person, signIn } from './seed';
import { swipeLeft } from './touch';
import * as files from './viewer-files';
import { AGY, ASK, CLAUDE, CLAUDE_UNIT, CODEX, CHECKS, FIRST, MORE, NOW, TOOLS, USED, WEFT, at, at as clockAt, sample, tab, told, type Sample } from './sample';
import { coaching, readyView, resting, smallGame, stoppedView, waitingView, withTeams } from './teams';

const OUT = process.env.SHEET === 'light' ? 'gallery-light' : 'gallery';
mkdirSync(OUT, { recursive: true });

interface Screen {
  /** A card drawn for one frame only. */
  only?: 'wide' | 'phone';
  /** When it is looked at. */
  now?: number;
  /** How tall, when the card is taller than a screen. */
  tall?: { wide?: number; phone?: number };
  sample?: () => Sample;
  run: (at: At) => Promise<unknown>;
}

const after = [{ id: 'p.0', kind: 'person' as const, at: at(11, 27), text: 'Check the package is ready to publish' }, ...step('p.1', 'Read', 'Cargo.toml', at(11, 27), false), ...step('p.2', 'Bash', 'cargo build', at(11, 28), false), ...step('p.3', 'Read', 'README.md', at(11, 30), false)];

/** Settings, at one of its sections. */
async function settings(at: At, section: RegExp) {
  await open(at);
  await button(at, 'Menu').click();
  if (at.wide) await at.page.getByRole('menu').getByRole('button', { name: 'Settings…' }).click();
  await button(at, section).click();
}

const SCREENS: Record<string, Screen> = {
  workspace: { run: agent },
  'side-pane': { sample: busy, run: async (at) => {
    await agent(at);
    await button(at, 'Side pane, 2 running').click();
  } },
  'sub-agent': { sample: busy, run: async (at) => {
    await agent(at);
    await button(at, 'Side pane, 2 running').click();
    await button(at, 'Find other callers').click();
  } },
  'workspace-empty': { sample: () => ({ ...sample(), agents: [], sessions: {}, tree: [], harnesses: [] }), run: open },
  start: { run: async (at) => {
    const stands = (n: number, state: string, not_ready: string | null) => Object.assign(at.machine.apps[n], { state, not_ready, accounts: [{ id: 'own', name: 'Personal', state, not_ready }] });
    stands(0, 'ready', null);
    stands(1, 'ready', null);
    stands(2, 'signed_out', 'settings.apps.signed_out');
    await (at.wide ? agent(at) : open(at));
    await button(at, 'Start an agent in weft').click();
  } },
  'agent-opening': { sample: base((s) => {
    const a = tab(`${WEFT}-9`, 'weft', 'claude');
    s.agents.unshift(a);
    s.sessions[a.agent] = told(a.agent, 'claude', { runs: 'starting', turn: null }, { stands: { mark: 'works', said: 'starting' } });
    s.tree[0].agents.rows.unshift(sessionOf(a, null, at(11, 31)));
  }), run: async (at) => {
    await open(at);
    await at.page.locator('.tree-row--agent').first().click();
  } },
  'workspace-restored': { sample: claudeIs({ runs: 'ended' }, {}, (s) => {
    for (const a of s.agents) a.running = false;
    for (const [id, t] of Object.entries(s.sessions)) s.sessions[id] = told(id, t.session.harness, { runs: 'ended', eval: null });
    for (const r of s.tree[0].agents.rows) Object.assign(r, { state: 'ended', turn: null });
    s.weaves.weft[0].running = false;
  }), run: agent },
  panes: { only: 'wide', sample: base((s) => {
    s.conversations[CODEX] = [{ id: '0.0', kind: 'person', at: at(11, 20), text: 'Run the health checks and tell me what fails' }, ...step('1.0', 'Bash', 'cargo test health', at(11, 21), false), { id: '2.0', kind: 'agent', at: at(11, 25), text: '9 pass so far, 5 to go.' }];
  }), run: async (at) => {
    await codex(at);
    await row(at, 'fix login · claude').click();
    await button(at, 'Layout').click();
    await at.page.getByRole('menu', { name: 'Layout' }).getByRole('menuitem', { name: /Split right/ }).click();
    await field(at).fill('Now show it on the account page');
  } },
  projects: { only: 'phone', sample: claudeIs({ asks: [permission] }, needs('asks permission'), (s) => {
    s.sessions[AGY] = told(AGY, 'antigravity', { turn: null }, { stands: { mark: 'unknown', said: 'not confirmed' } });
    s.tree[0].agents.rows[0].at = at(11, 31);
    s.tree[0].agents.rows[2].at = at(11, 28);
  }), run: open },
  copy: { sample: refreshed, run: async (at) => {
    await agent(at);
    if (at.wide) await at.page.locator('.convo-agent').first().hover();
  } },
  copied: { sample: refreshed, run: async (at) => {
    await agent(at);
    const theirs = at.page.locator('.convo-agent').first();
    if (at.wide) await theirs.hover();
    await at.page.evaluate(() => void (navigator.clipboard.writeText = async () => {}));
    await theirs.getByRole('button', { name: 'Copy' }).click();
    await expect(theirs.getByRole('button', { name: 'Copied' })).toBeVisible();
  } },
  woken: { sample: woken, run: agent },
  steps: { run: async (at) => {
    await agent(at);
    await button(at, 'Steps').click();
  } },
  attach: { run: async (at) => {
    await agent(at);
    const shot = at.page.locator('.convo-you').first();
    const opened = at.page.waitForEvent('filechooser');
    await button(at, 'Add a file').click();
    await (await opened).setFiles([{ name: 'Screenshot', mimeType: 'image/png', buffer: await shot.screenshot() }, { name: 'login.log', mimeType: 'text/plain', buffer: Buffer.from('401') }]);
    await expect(at.page.locator('.msg-file--going')).toHaveCount(0);
    await field(at).fill('The button is red here. Why?');
  } },
  'files-sent': { sample: filesSent(), run: async (at) => {
    await at.page.goto('about:blank');
    await at.page.setContent('<div style="width:88px;height:60px;background:linear-gradient(#a33 50%,#336 50%)">');
    const bytes = await at.page.locator('div').screenshot();
    for (const f of at.machine.conversations[CLAUDE].flatMap((i) => i.files ?? [])) if (f.now?.kind === 'image') at.machine.files[f.path] = { ...f.now, size: bytes.length, type: 'image/png', bytes };
    await agent(at);
    await expect(at.page.locator('.sent-files img')).toHaveCount(2);
  } },
  'steps-picked': { run: async (at) => {
    await agent(at);
    await button(at, 'Steps').click();
    await at.page.getByRole('menuitem', { name: 'Plan' }).click();
    await field(at).fill('Make a plan for the refresh after a wake');
  } },
  'steps-sent': { sample: base((s) => {
    const plan = steps()[1];
    s.conversations[CLAUDE].push({ id: '90.0', kind: 'person', at: at(11, 31), text: 'Make a plan for the refresh after a wake', sent: { step: 'plan', command: '/plan', rules: plan.rules.map((r) => r.text) } });
  }), run: async (at) => {
    await agent(at);
    await at.page.locator('.step-sent-line').click();
  } },
  'settings-steps': { run: async (at) => {
    const plan = (at.machine.settings.steps as ReturnType<typeof steps>)[1];
    plan.rules[2].on = false;
    plan.changed = true;
    await settings(at, /^Steps/);
    await at.page.getByRole('combobox', { name: 'Agent apps' }).selectOption('grok');
  } },
  'voice-listening': { run: async (at) => {
    at.machine.voice = voice('en-ru-uk');
    await hears(at.page);
    await agent(at);
    await button(at, 'Speak').click();
    await expect.poll(() => at.machine.of('voice').length).toBeGreaterThan(1);
    at.machine.send({ type: 'heard', listening: 1, text: 'Now show it on the account page and add a test', open: 'for the second', done: false, fault: null });
  } },
  'voice-blocked': { run: async (at) => {
    at.machine.voice = voice('en-ru-uk');
    await hears(at.page, false);
    await agent(at);
    await button(at, 'Speak').click();
    await expect(at.page.locator('.no-mic')).toBeVisible();
  } },
  'settings-voice': { run: async (at) => {
    at.machine.voice = voice('en-ru-uk');
    at.machine.pack('vi', { state: 'coming', got: 13 << 20 });
    await settings(at, /^Voice/);
  } },
  'settings-voice-add': { run: async (at) => {
    at.machine.voice = voice('en-ru-uk');
    await settings(at, /^Voice/);
    await button(at, '+ Add').click();
    await at.page.getByRole('textbox', { name: 'Find a language' }).fill('vi');
  } },
  working: { sample: claudeIs(works, {}, (s) => {
    s.conversations[CLAUDE] = [ASK, FIRST, MORE, { id: '3.0', kind: 'agent', at: at(11, 22), text: 'Adding the second try now.' }, ...step('4.0', 'Read', 'src/login.rs', at(11, 22), false), ...step('5.0', 'Update', 'src/login.rs', at(11, 22), null)];
  }), run: agent },
  'question-draft': { sample: claudeIs({ eval: { is: 'works' } }, {}, (s) => (s.conversations[CLAUDE] = [ASK, ...TOOLS.slice(0, 2)])), run: async (at) => {
    await agent(at);
    await field(at).fill('Then show it on the account page');
    const options = [{ label: 'Try once more, then sign out', about: 'A short drop in the network goes unnoticed' }, { label: 'Sign out at once', about: 'Simplest, and nobody stays signed in by mistake' }];
    at.machine.told(CLAUDE, { turn: true, asks: [{ id: 2, child: null, questions: [{ text: 'what should a failed refresh do?', many: false, options }] }] }, needs('asks a question'));
    await at.page.getByRole('radio').first().click();
  } },
  'not-delivered': { sample: claudeIs({ eval: { is: 'check', files: 3 }, inbox: inbox.slice(0, 2) }, {}, (s) => {
    s.conversations[CLAUDE] = [MORE, { id: '3.0', kind: 'agent', at: at(11, 24), text: 'Done. A failed refresh is tried once more, then the person is signed out.' }];
  }), run: agent },
  waits: { sample: claudeIs({ runs: 'terminal', inbox: [inbox[0], waits] }), run: agent },
  trust: { sample: () => {
    const s = sample();
    const a = tab('f0f0f0f0f0f0-0', 'login-theme', 'claude', 'waiting');
    s.agents.unshift(a);
    s.sessions[a.agent] = told(a.agent, 'claude', { runs: 'untrusted', folder: '~/Downloads/login-theme' }, needs('asks to trust the folder'));
    s.conversations[a.agent] = [];
    s.tree.unshift(project('login-theme', [sessionOf(a, null, at(11, 31))]));
    return s;
  }, run: async (at) => {
    await open(at);
    await at.page.locator('.tree-row--agent').first().click();
    await expect(at.page.locator('.req')).toBeVisible();
  } },
  permission: { sample: claudeIs({ asks: [permission], eval: { is: 'works' } }, { ...needs('asks permission'), asks_for: 'asks to run cargo publish --dry-run' }, (s) => (s.conversations[CLAUDE] = after)), run: agent },
  'plan-ready': { sample: claudeIs({ asks: [plan], eval: { is: 'works' } }, { ...needs('has a plan'), asks_for: 'has a plan' }, (s) => (s.conversations[CLAUDE] = [ASK, ...TOOLS.slice(0, 2)])), run: agent },
  question: { sample: claudeIs({ eval: { is: 'works' }, asks: [{ id: 2, child: null, questions: [{ text: 'what should a failed refresh do?', many: false, options: [{ label: 'Try once more, then sign out', about: 'A short drop in the network goes unnoticed' }, { label: 'Sign out at once', about: 'Simplest, and nobody stays signed in by mistake' }] }] }] }, needs('asks a question'), (s) => (s.conversations[CLAUDE] = [ASK, ...TOOLS.slice(0, 2)])), run: async (at) => {
    await agent(at);
    await at.page.locator('.pending-how-opt').first().click();
  } },
  'signed-out': { sample: codexIs({ signed_out: true }, needs('asks to sign in')), run: codex },
  'agent-setup': { sample: codexIs({ hooks_to_review: 2 }, needs('asks about its setup')), run: codex },
  'agent-stopped': { sample: codexIs({ runs: 'ended', stopped: at(11, 31), eval: null }, { stands: { mark: 'ended', said: 'stopped' } }), run: async (at) => {
    at.machine.conversations[CODEX] = CHECKS.slice(0, 3);
    at.machine.agents[1].running = false;
    Object.assign(at.machine.tree![0].agents.rows[1], { state: 'ended', turn: null, at: globalThis.Date.UTC(2026, 10, 30, 11, 31) });
    await codex(at);
  } },
  notifications: { sample: () => {
    const s = withTeams(claudeIs({ asks: [permission], eval: { is: 'works' } }, { ...needs('asks permission'), question: 'Run cargo publish --dry-run?' })(), [waitingView()]);
    s.sessions[CODEX] = told(CODEX, 'codex', { signed_out: true }, { ...needs('asks to sign in'), question: 'Sign in to Codex again?' });
    s.sessions[`${WEFT}-25`] = told(`${WEFT}-25`, 'claude', { asks: [permission] }, { ...needs('asks permission'), question: 'Open store.example.com?' });
    s.away = { before: at(9, 30), ids: {} };
    s.tree[0].ended_evals = [{ eval: 'evl_1', unit: 'session:s', state: 'done', title: '2 to look at', at: at(11, 26), harness: 'antigravity', session: 'readme fix' }];
    return s;
  }, run: async (at) => {
    if (at.wide) await agent(at);
    else await open(at);
    await at.page.locator('.bell').first().click();
    await expect(at.page.locator('.notice').first()).toBeVisible();
  } },
  model: { sample: claudeIs(USED), run: async (at) => {
    await agent(at);
    await button(at, 'Model, effort, context and limits').click();
  } },
  'agent-menu': { run: async (at) => {
    await agent(at);
    if (at.wide) await at.page.locator('.tab-name').first().click({ button: 'right' });
    else await at.page.locator('.agent-more').click();
    await expect(at.page.locator('.layout-menu')).toBeVisible();
  } },
  'project-menu': { run: async (at) => {
    await (at.wide ? agent(at) : open(at));
    await button(at, 'More for weft').click();
  } },
  'project-close': { run: async (at) => {
    await (at.wide ? agent(at) : open(at));
    await button(at, 'More for weft').click();
    await at.page.getByRole('menuitem', { name: 'Close weft…' }).click();
  } },
  'project-close-idle': { only: 'phone', sample: base((s) => {
    s.agents = s.agents.filter((a) => a.project !== 'docs');
    Object.assign(s.tree[1].agents.rows[0], { state: 'ended', turn: null, agent: null });
  }), run: async (at) => {
    await open(at);
    await button(at, 'More for docs').click();
    await at.page.getByRole('menuitem', { name: 'Close docs…' }).click();
  } },
  'quick-list': { only: 'phone', sample: base((s) => void (s.weaves.weft = [readyView()])), run: async (at) => {
    await codex(at);
    await at.page.locator('.agent-name').click();
  } },
  'quick-list-team': { only: 'phone', sample: () => withTeams(sample(), [smallGame()]), run: async (at) => {
    await team(at);
    await at.page.locator('.agent-name').click();
  } },
  'eval-open': { run: async (at) => {
    await agent(at);
    await at.page.locator('.evline .send-key').click();
    await expect(at.page.getByText('3 files', { exact: false }).last()).toBeVisible();
    await button(at, /^Claude Code/).click();
  } },
  'eval-beside': { sample: claudeIs({ eval: { is: 'reading', eval: 'evl_run', files: 3, since: NOW - 78_000 } }), run: async (at) => {
    await agent(at);
    await field(at).fill('While that reads, what else uses this token?');
  } },
  'eval-running': { sample: claudeIs({ eval: { is: 'reading', eval: 'evl_run', files: 3, since: NOW - 78_000 } }), run: async (at) => {
    await agent(at);
    await button(at, /^Eval\b.*reading/).click();
    await expect(at.page.locator('.ev-title')).toBeVisible();
    at.machine.send({ type: 'progress', project: 'weft', job: { id: 'job_r', kind: 'readers', on: { work: CLAUDE_UNIT, eval: 'evl_run' }, age_ms: 271_000, steps: [
      { key: 'step.a', state: 'done', ms: 6_000 }, { key: 'step.b', state: 'now', ms: 265_000, done: 3, total: 7, unit: 'reads' }, { key: 'step.c', state: 'next' }, { key: 'step.d', state: 'next' },
    ] } });
  } },
  'eval-opening': { run: async (at) => {
    at.machine.onEval = () => [];
    await agent(at);
    await at.page.locator('.evline .send-key').click();
    await at.page.getByRole('dialog').getByRole('button', { name: 'Proceed' }).click();
    await expect(at.page.locator('.ev-ring-label')).toHaveText('opening');
  } },
  'eval-checks-removed': { sample: claudeIs({ eval: { is: 'found', eval: 'evl_1', found: FOUND } }, {}, (s) => void (s.reads.evals.evl_1 = { ...s.reads.evals.evl_1, view: REMOVED_VIEW } as never)), run: async (at) => {
    await evalPage(at, 'evl_1');
    if (!at.wide) await item(at, '2 checks removed from uptime.test.js').click();
  } },
  'eval-failed': { sample: claudeIs({ eval: { is: 'failed', eval: 'evl_1', at: at(11, 39), files: 3 } as never }, {}, (s) => void (s.reads.evals.evl_1 = { ...s.reads.evals.evl_1, view: FAILED_VIEW, head: headOf({ eval: 'failed 11:39', failed: true, may_seal: false }) } as never)), run: (at) => evalPage(at, 'evl_1') },
  'team-ready': { now: at(12, 41), sample: base((s) => void (s.weaves.weft = [readyView()])), run: (at) => team(at) },
  'act-not-known': { now: at(12, 41), sample: base((s) => void (s.weaves.weft = [readyView()])), run: async (at) => {
    at.machine.onWeave = () => [];
    await team(at);
    await button(at, 'Start').click();
    await expect.poll(() => at.machine.of('weave')).toHaveLength(1);
    at.machine.drop();
    await expect(at.page.locator('.held--note')).toContainText('not known', { timeout: 15_000 });
  } },
  'eval-stopped': { sample: claudeIs({ eval: { is: 'stopped', at: at(11, 27), files: 3 } }), run: agent },
  'eval-done': { sample: claudeIs({ eval: { is: 'found', eval: 'evl_1', found: FOUND } }), run: agent },
  eval: { sample: claudeIs({ eval: { is: 'found', eval: 'evl_1', found: FOUND } }), run: async (at) => {
    await evalPage(at, 'evl_1');
    if (at.wide) await item(at, 'The typed email goes into the server log').click();
  } },
  'eval-reply': { sample: claudeIs({ eval: { is: 'found', eval: 'evl_1', found: FOUND } }), run: async (at) => {
    await evalPage(at, 'evl_1');
    await item(at, 'The typed email goes into the server log').click();
    await button(at, 'Quote in message').click();
    await field(at).press('End');
    await field(at).pressSequentially('Log the failed attempt without the address.');
  } },
  'eval-again': { sample: claudeIs({ eval: { is: 'more', eval: 'evl_1', files: 2 } }, { evals: [{ id: 'evl_1', at: at(11, 26), found: FOUND }] }, (s) => {
    s.tree[0].agents.rows[0].at = at(11, 52);
    s.conversations[CLAUDE].push({ id: '8.0', kind: 'person', at: at(11, 40), text: 'Log the failed attempt without the address, and keep sign-ins at 24 hours' },
      ...step('9.0', 'Update', 'src/login.rs', at(11, 41), false), ...step('9.1', 'Update', 'src/session.rs', at(11, 44), false), ...step('9.2', 'Bash', 'cargo test', at(11, 50), false),
      { id: '10.0', kind: 'agent', at: at(11, 52), text: 'Both done. The log keeps the time and the reason, not the address.' });
  }), now: at(11, 53), run: agent },
  'eval-outdated': { sample: claudeIs({ eval: { is: 'more', eval: 'evl_1', files: 2 } }, {}, (s) => {
    s.reads.evals.evl_1 = { ...s.reads.evals.evl_1, head: headOf({ agent: 'finished again 11:52', eval: `${FOUND}, as of 11:24` }) };
    s.tree[0].agents.rows[0].at = at(11, 52);
  }), now: at(11, 53), run: async (at) => {
    await evalPage(at, 'evl_1');
    if (at.wide) await item(at, 'The typed email goes into the server log').click();
  } },
  seal: { sample: claudeIs({ eval: { is: 'found', eval: 'evl_1', found: FOUND } }), run: async (at) => {
    await evalPage(at, 'evl_1');
    await button(at, 'Seal').click();
    const pick = (label: string) => at.page.getByRole('radio', { name: label, exact: true }).click();
    for (const answer of ['Not wanted', 'Not wanted', 'I wanted this', 'Later', 'Not sure']) {
      await pick(answer);
      await button(at, 'Next').click();
    }
    await pick('Rejected');
    await pick('Not what I asked');
  } },
  team: { now: at(12, 41), tall: { wide: 1042, phone: 1560 }, sample: () => {
    const s = withTeams(sample(), [waitingView()]);
    s.sessions[`${WEFT}-25`] = told(`${WEFT}-25`, 'claude', { asks: [permission] }, { ...needs('asks permission'), asks_for: 'asks to open store.example.com' });
    return s;
  }, run: team },
  'team-work': { now: at(12, 41), sample: base((s) => void (s.weaves.weft = [resting(waitingView())])), run: async (at) => {
    await team(at);
    await button(at, 'Round · Nov 30').click();
  } },
  ...Object.fromEntries(([['done', 'Round · Nov 29'], ['not-done', 'Store page audit'], ['decided', 'Round · Nov 28']] as const).map(([name, work]): [string, Screen] => [`team-work-${name}`, {
    now: at(12, 41), sample: base((s) => void (s.weaves.weft = [resting(waitingView())])), run: async (at) => {
      await team(at);
      await button(at, work).click();
    },
  }])),
  'team-agent': { run: async (at) => {
    await team(at);
    await button(at, 'pricer').click();
  } },
  'team-draft': { sample: base((s) => {
    const v = smallGame();
    Object.assign(v, { running: false, draft: true, making: null, folder: '.fab7/weaves/game-research', files: ['team.md', 'agents/lead.md', 'agents/researcher.md', 'agents/checker.md'].map((file) => ({ file })),
      agents: v.agents.map((x: object) => ({ ...x, state: 'stopped', panes: [] })) });
    s.weaves.weft = [v];
  }), run: async (at) => {
    await team(at);
  } },
  'team-stopped': { now: at(12, 41), sample: base((s) => void (s.weaves.weft = [stoppedView()])), run: async (at) => {
    await team(at);
  } },
  'team-work-stopped': { now: at(12, 41), sample: base((s) => void (s.weaves.weft = [stoppedView()])), run: async (at) => {
    await team(at);
    await at.page.locator('.team-wk-title').filter({ hasText: 'Dec 24' }).click();
  } },
  'team-delete': { now: at(12, 41), sample: base((s) => void (s.weaves.weft = [resting(waitingView())])), run: async (at) => {
    await team(at);
    await button(at, 'Remove').click();
    await expect(at.page.getByRole('dialog')).toBeVisible();
  } },
  'team-settings': { run: async (at) => {
    await team(at);
    await button(at, 'Settings').click();
  } },
  'team-make': { sample: base((s) => {
    const a = tab(`${WEFT}-29`, 'weft', 'claude', 'waiting');
    s.agents.unshift(a);
    s.sessions[a.agent] = told(a.agent, 'claude', { eval: null, unit: null, asks: [{ id: 3, child: null, questions: [{ text: 'where should it look each day?', many: false, options: [{ label: 'Store pages and patch notes of named rivals', about: '' }, { label: 'Store pages, patch notes and community threads', about: '' }] }] }] }, needs('asks a question'));
    s.tree[0].agents.rows.unshift(sessionOf(a, 'a daily round of research', at(10, 14)));
    s.conversations[a.agent] = [{ id: '0.0', kind: 'person', at: at(10, 12), text: 'Every day, look at what other games in our genre ship and propose features for ours' }, { id: '1.0', kind: 'agent', at: at(10, 13), text: 'A daily round of research, with proposals at the end. Sources first.' }];
    const v = smallGame();
    Object.assign(v, { running: false, draft: true, agents: v.agents.slice(0, 2).map((x: object) => ({ ...x, state: 'stopped', panes: [] })) });
    v.rows.rows[2] = { ...v.rows.rows[2], app: null, missing: true, back: null };
    v.rows.edges = v.rows.edges.filter((e: { back: boolean }) => !e.back);
    v.making = { pane: 29, kind: 'new', files: { 'team.md': 'new', 'agents/lead.md': 'new', 'agents/researcher.md': 'new' }, ready: false, testing: false };
    s.weaves.weft = [v];
  }), run: async (at) => {
    await agent(at, 'a daily round of research · claude');
    await at.page.locator('.pending-how-opt').nth(1).click();
  } },
  coach: { now: at(12, 55), tall: { phone: 1010 }, sample: () => coaching(sample()), run: async (at) => {
    await team(at);
    await button(at, /^Coach/).click();
    await expect(at.page.locator('.coach')).toBeVisible();
  } },
  ...Object.fromEntries(([['wrong', 'critic sent back'], ['change', 'pricer cites the store page for every price']] as const).map(([name, line]): [string, Screen] => [`coach-${name}`, {
    now: at(12, 55), sample: () => coaching(sample()), run: async (at) => {
      await team(at);
      await button(at, /^Coach/).click();
      await at.page.locator('.coach-side').getByText(line).click();
    },
  }])),
  history: { run: async (at) => {
    await open(at);
    await row(at, 'History').click();
    await expect(at.page.locator('.done-row').nth(8)).toBeVisible();
    if (at.wide) await row(at, 'lint pass · grok').click();
  } },
  'history-record': { run: async (at) => {
    await open(at);
    await row(at, 'History').click();
    await row(at, 'health endpoint · codex').click();
    await expect(at.page.locator('.workflow')).toBeVisible();
  } },
  'settings-agent-apps': { run: async (at) => {
    const [claude, codex, grok, antigravity] = at.machine.apps;
    const group = (name: string, five: object, week: object) => [{ group: name, minutes: 300, ...five }, { group: name, minutes: 10_080, ...week }];
    const own = (limits: object[]) => ({ state: 'ready', not_ready: null, accounts: [{ id: 'own', name: 'Personal', state: 'ready', not_ready: null, limits }] });
    Object.assign(antigravity, { limits: [...group('Gemini models', { percent: 2, resets: clockAt(17) }, { percent: 1, resets: clockAt(9, 0, -4) }), ...group('Claude and GPT models', { percent: 0 }, { percent: 0 })] });
    Object.assign(claude, own(USED.limits as object[]));
    Object.assign(codex, own([{ minutes: 10_080, percent: 3, resets: clockAt(9, 0, -4) }]));
    Object.assign(grok, own([{ plan: 'Free', percent: 0, resets: clockAt(9, 0, -30) }]));
    await settings(at, /^Agent apps/);
  } },
  'settings-unsaved': { run: async (at) => {
    at.machine.settings = { machine: {}, effective: { name: 'studio', keep_days: 7 } };
    const setting = at.machine.setting.bind(at.machine);
    at.machine.setting = (m) => (m.type === 'set' ? { type: 'ok', req: -1 } : setting(m));
    await settings(at, /^General/);
    await at.page.locator('#machine-keep-sessions').selectOption({ label: 'A month' });
    await expect.poll(() => at.machine.of('set')).toHaveLength(1);
    at.machine.down = true;
    at.machine.drop();
    await expect(at.page.locator('.set-offline')).toBeVisible();
  } },
  'settings-review': { run: async (at) => {
    at.machine.settings = { machine: {}, effective: { name: 'studio' }, retired: [{}], what_stops: [{ name: 'Codex reads for weft', said: 'The agent’s own app reads it' }, { name: 'docs asks for Git notes', said: 'No Git note is added on its own' }] };
    await open(at);
    await button(at, 'Menu').click();
    if (at.wide) await at.page.getByRole('menu').getByRole('button', { name: 'Settings…' }).click();
    await expect(at.page.getByRole('dialog')).toBeVisible();
  } },
  settings: { only: 'phone', run: async (at) => {
    await open(at);
    await button(at, 'Menu').click();
  } },
  'eval-skip': { sample: claudeIs({}, {}, (s) => {
    Object.assign(s.reads.reviews[CLAUDE_UNIT].review, { to_read: { files: 217, not_read: 0 }, skip: [
      { kind: 'untracked_bulk', path: 'output/', files: 212, bytes: 0, kinds_of_files: [], fix: { file: '.gitignore', line: '/output/' } },
      { kind: 'large_text', path: 'tests/orders.json', files: 1, bytes: 1_200_000, kinds_of_files: [], fix: { file: '.gitattributes', line: 'tests/orders.json linguist-generated=true' } },
    ] });
  }), run: async (at) => {
    await agent(at);
    await at.page.locator('.evline').getByRole('button', { name: 'Eval', exact: true }).click();
    await expect(at.page.locator('.skip-row')).toHaveCount(2);
  } },
  reconnecting: { run: async (at) => {
    await agent(at);
    await field(at).fill('Now show it on the account page');
    at.machine.down = true;
    at.machine.drop();
    await expect(at.page.getByText('Reconnecting').first()).toBeVisible();
  } },
  // The screens 0.9 leaves as they were.
  'sign-in': { run: async (at) => void (await at.page.goto('/')) },
  privacy: { run: async (at) => void (await at.page.goto('/privacy')) },
  'no-connection': { run: async (at) => {
    await at.page.route('**/api/me', (r) => r.abort());
    await at.page.goto('/');
    await expect(at.page.getByRole('heading', { name: 'No connection' })).toBeVisible();
  } },
  'add-machine': { run: async (at) => {
    await signIn(at.context, person('octo', []));
    await at.page.goto('/');
    await expect(at.page.getByRole('heading', { name: 'Add a machine' })).toBeVisible();
  } },
  machines: { run: async (at) => {
    await signIn(at.context, person('octo', [{ name: 'studio', address: at.machine.address }, { name: 'laptop' }]));
    await at.page.goto('/');
    const laptop = at.page.getByRole('listitem').filter({ hasText: 'laptop' });
    if (!at.wide) await swipeLeft(laptop);
    await laptop.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(at.page.getByRole('dialog')).toBeVisible();
  } },
  connecting: { run: async (at) => {
    at.machine.down = true;
    await signIn(at.context, person('octo', [{ name: 'studio', address: at.machine.address }]));
    await at.page.goto('/');
    await expect(at.page.locator('.tree-skeleton')).toBeVisible();
  } },
  ...Object.fromEntries(([['general', /^General/], ['eval', /^Eval/], ['account', /^Account/]] as const).map(([name, section]): [string, Screen] => [`settings-${name}`, { run: (at) => settings(at, section) }])),
  ...Object.fromEntries(Object.entries({ page: files.REPORT, sheet: files.Q3, html: files.HTML_PAGE, pdf: files.BOARD, loading: files.ORDERS, unshown: files.DECK, video: files.VIDEO, document: files.PROPOSAL, notebook: files.NOTEBOOK_FILE, code: files.SCRIPT })
    .map(([name, n]): [string, Screen] => [`file-${name}`, { sample: files.reporting, run: async (at) => {
      at.machine.files = await files.served();
      await codex(at);
      const file = n.path.split('/').pop()!;
      await at.page.locator('.convo-file', { has: at.page.locator('.convo-file-name').getByText(file, { exact: true }) }).click();
      await expect(at.page.getByRole('dialog', { name: file })).toBeVisible();
      if (n !== files.ORDERS) await expect(at.page.locator('.viewer-cover')).toHaveCount(0);
    } }])),
};

for (const [name, s] of Object.entries(SCREENS)) {
  test(name, async ({ begin }) => {
    test.setTimeout(20_000);
    const at = await begin(s.sample, s.now);
    test.skip(!!s.only && (s.only === 'wide') !== at.wide, 'the other frame');
    const height = s.tall?.[at.wide ? 'wide' : 'phone'];
    if (height) await at.page.setViewportSize({ width: at.wide ? 1280 : 390, height });
    try {
      await s.run(at);
      await at.page.waitForTimeout(300);
    } finally {
      // What was reached is drawn also where a step was not.
      await at.page.screenshot({ path: `${OUT}/${name}${at.wide ? '' : '-phone'}.png` });
    }
  });
}
