// A team: its agents, its work and what waits for the person in it; its
// coach; its settings; and making one.
import { base, button, expect, field, open, row, team, test, type At } from './app';
import { WEFT, at, sample, tab, told } from './sample';
import { coaching, draftView, gameView, healingView, readyView as ready, resting, roundView, stoppedView, waitingView, withTeams } from './teams';

const NOON = at(12, 41);
const weaveActs = (a: At) => a.machine.of('act').filter((m) => String(m.act).startsWith('weave.')).map(({ act, id, text }) => ({ act, id, ...(text !== undefined && { text }) }));
const verbs = (a: At) => a.machine.of('weave').map((m) => m.verb as Record<string, unknown>);
const waits = (a: At, text: string | RegExp) => a.page.locator('.team-it').filter({ hasText: text }).first();
const page = (a: At) => a.page.locator('.page, .app').last();

test('its page: who is in it, what they do, and its work, each piece with how far it is', async ({ begin }) => {
  const a = await begin(base(), NOON);
  await team(a);
  for (const name of ['lead', 'scout', 'analyst', 'pricer', 'listener', 'designer', 'critic']) await expect(a.page.locator('.team-row-name').filter({ hasText: name }).first()).toBeVisible();
  await expect(a.page.locator('.team-wk')).toHaveCount(4);
  await expect(a.page.locator('.team-standing')).toHaveText('● working');
  await expect(a.page.locator('.team-it')).toHaveCount(0);
  await button(a, 'Round · Nov 30').click();
  await expect(a.page.getByText('Round · Nov 30').first()).toBeVisible();
  await expect(a.page.locator('.facts3')).toBeVisible();
});

test('a staged step: Proceed sends it as it is, or as the person changed it', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [healingView()])), NOON);
  await team(a, 'delivery');
  const step = waits(a, /builder|Retention job/).filter({ hasText: /Retention job/ });
  await step.locator('.team-it-first').click();
  await a.page.locator('.team-field').fill('Only the first step');
  await step.getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => weaveActs(a)).toEqual([{ act: 'weave.edit', id: 'delivery/st-1', text: 'Only the first step' }, { act: 'weave.send', id: 'delivery/st-1' }]);
});

test('a notice put away by Close is dismissed on the machine, and nothing else is done', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [healingView()])), NOON);
  await team(a, 'delivery');
  const closes = a.page.locator('.team-it').getByRole('button', { name: 'Close', exact: true });
  await closes.first().click();
  await expect.poll(() => weaveActs(a).map((x) => x.act)).toEqual(['weave.dismiss']);
});

test('a held team goes on by Resume, from its work’s page', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [resting(waitingView())])), NOON);
  await team(a);
  await button(a, 'Round · Nov 30').click();
  await expect(page(a)).toContainText('analyst');
  await button(a, 'Resume').click();
  await expect.poll(() => weaveActs(a)).toEqual([{ act: 'weave.resume', id: 'game-research' }]);
});

test('Stop ends the run at work, and a refusal is said on the page; with nothing at work, Start starts one', async ({ begin }) => {
  const a = await begin(base(), NOON);
  a.machine.onWeave = (m) => [{ type: 'error', req: m.req, code: 'busy', message: 'the folder is locked' }];
  await team(a);
  await expect(button(a, 'Start')).toHaveCount(0);
  await button(a, 'Stop').click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'stop', name: 'game-research' }]);
  await expect(a.page.getByRole('alert')).toBeVisible();
  // The run ended; the team stays on, ready, and says when it runs next.
  a.machine.weaveChanged('weft', ready());
  await expect(a.page.locator('.team-standing')).toHaveText('○ ready · next Today 13:00');
  await expect(button(a, 'Stop')).toHaveCount(0);
  a.machine.onWeave = (m) => [{ type: 'ok', req: m.req, answer: {} }];
  await button(a, 'Start').click();
  await expect.poll(() => verbs(a).at(-1)).toEqual({ verb: 'run', name: 'game-research' });
  // Off, it is switched on by Start too.
  a.machine.weaveChanged('weft', { ...ready(), running: false });
  await expect(a.page.locator('.team-standing')).toHaveText('○ stopped');
  await button(a, 'Start').click();
  await expect.poll(() => verbs(a).length).toBe(3);
  expect(verbs(a).at(-1)).toEqual({ verb: 'run', name: 'game-research' });
});

test('a stopped work goes on by its own Resume, on its row and its page, while the test round has its own Stop', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [stoppedView()])), NOON);
  await team(a);
  // Neither the test round nor the coach is the team's own work: it can start another.
  await expect(a.page.locator('.team-standing')).toHaveText('○ ready · next Tomorrow 09:00');
  const head = a.page.locator('.team-head, .team-top').getByRole('button');
  expect(await head.evaluateAll((all) => all.map((b) => b.getAttribute('aria-label') ?? b.textContent))).toEqual(['Coach', 'Settings', 'Remove', 'Edit', 'Start']);
  const work = (name: string) => a.page.locator('.team-wk').filter({ hasText: name });
  await expect(work('Test round')).toContainText('● testing');
  await expect(work('Dec 24')).toContainText('□ stopped');
  await expect(work('Dec 24')).toContainText('Today 12:31');
  await expect(work('Dec 23').getByRole('button')).toHaveCount(0);
  await work('Test round').getByRole('button', { name: 'Stop' }).click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'stop_test', name: 'game-research' }]);
  await work('Dec 24').getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => weaveActs(a)).toEqual([{ act: 'weave.resume', id: 'r24' }]);
  // Its page says when each step stopped, and what was never sent.
  await work('Dec 24').locator('.team-wk-title').click();
  await expect(page(a)).toContainText('Claude Code · stopped 12:31');
  await expect(page(a)).toContainText('Codex · not sent yet');
  await button(a, 'Resume').click();
  await expect.poll(() => weaveActs(a)).toHaveLength(2);
  expect(weaveActs(a)[1]).toEqual({ act: 'weave.resume', id: 'r24' });
});

test('Start looks as before for half a second, then shows it waits and takes no second press; a failure says why beside it', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [ready()])), NOON);
  // Weft answers when the test says.
  a.machine.onWeave = () => [];
  await team(a);
  const run = button(a, 'Start');
  await run.click();
  await expect.poll(() => verbs(a).length).toBe(1);
  await expect(run).not.toHaveClass(/is-busy/);
  await expect(run).toHaveClass(/is-busy/);
  await expect(run).toHaveAttribute('aria-busy', 'true');
  await run.click({ force: true });
  await a.page.waitForTimeout(100);
  expect(verbs(a)).toHaveLength(1);
  const req = a.machine.of('weave')[0].req;
  a.machine.send({ type: 'error', req, code: 'not_running', message: 'Not started: Weft did not answer' });
  await expect(run).not.toHaveClass(/is-busy/);
  // A word by its code, never the message.
  await expect(a.page.locator('.busy-why')).toHaveText('✗ Not running');
  // Until the next press.
  await run.click();
  await expect(a.page.locator('.busy-why')).toHaveCount(0);
});

test('a refusal with no word for its code says Not done', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [ready()])), NOON);
  a.machine.onWeave = (m) => [{ type: 'error', req: m.req, code: 'a_code_of_tomorrow', message: 'Not started: Weft did not answer' }];
  await team(a);
  await button(a, 'Start').click();
  await expect(a.page.locator('.busy-why')).toHaveText('✗ Not done');
});

test('Remove of a saved team asks first: Cancel keeps it, Remove ends it and takes it out', async ({ begin }) => {
  const a = await begin(base(), NOON);
  await team(a);
  await button(a, 'Remove').click();
  const sure = a.page.getByRole('dialog', { name: 'Remove game research?' });
  await expect(sure).toContainText('It stops, and its files in .fab7/weaves/game-research and its work are taken out.');
  await expect(sure.getByRole('button')).toHaveText(['Cancel', 'Remove']);
  await sure.getByRole('button', { name: 'Cancel' }).click();
  await expect(sure).toHaveCount(0);
  await a.page.waitForTimeout(200);
  expect(verbs(a)).toEqual([]);
  await expect(a.page.locator('.team-rows')).toBeVisible();
  await button(a, 'Remove').click();
  await sure.getByRole('button', { name: 'Remove' }).click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'delete', name: 'game-research' }]);
  await expect(sure).toHaveCount(0);
  await expect(a.page.locator('.team-rows')).toHaveCount(0);
});

test('a refused Remove stays asked, and says why beside it', async ({ begin }) => {
  const a = await begin(base(), NOON);
  a.machine.onWeave = (m) => [{ type: 'error', req: m.req, code: 'not_written', message: 'game-research: Permission denied (os error 13)' }];
  await team(a);
  await button(a, 'Remove').click();
  const sure = a.page.getByRole('dialog', { name: 'Remove game research?' });
  await sure.getByRole('button', { name: 'Remove' }).click();
  await expect(sure.locator('.busy-why')).toHaveText('✗ Files not written');
  await expect(a.page.locator('.team-rows')).toBeVisible();
});

test('Drop of a staged step asks first; Cancel changes nothing', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [healingView()])), NOON);
  await team(a, 'delivery');
  const step = waits(a, /Retention job/);
  await step.locator('.team-it-first').click();
  await step.getByRole('button', { name: 'Drop' }).click();
  const sure = a.page.getByRole('dialog', { name: 'Drop this step?' });
  await expect(sure.getByRole('button')).toHaveText(['Cancel', 'Drop']);
  await a.page.keyboard.press('Escape');
  await expect(sure).toHaveCount(0);
  await a.page.waitForTimeout(200);
  expect(weaveActs(a)).toEqual([]);
  await step.getByRole('button', { name: 'Drop' }).click();
  await sure.getByRole('button', { name: 'Drop' }).click();
  await expect.poll(() => weaveActs(a)).toEqual([{ act: 'weave.drop', id: 'delivery/st-1' }]);
  await expect(sure).toHaveCount(0);
});

test('its settings: each switch is one setting, both off until the person turns them on', async ({ begin }) => {
  const a = await begin(base(), NOON);
  a.machine.onWeave = (m) => [{ type: 'ok', req: m.req, answer: { saved: true } }];
  await team(a);
  await button(a, 'Settings').click();
  const boxes = a.page.locator('.team-settings .switch-input');
  await expect(boxes).toHaveCount(2);
  for (const n of [0, 1]) await expect(boxes.nth(n)).not.toBeChecked();
  await a.page.locator('label[for="team-auto_eval"]').click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'settings', name: 'game-research', auto_eval: true }]);
});

test('its coach: the person writes to it, tests and saves what it proposes, and undoes a change', async ({ begin }) => {
  const a = await begin(() => coaching(sample()), at(12, 55));
  await team(a);
  await button(a, /^Coach/).click();
  await expect(a.page.locator('.coach')).toBeVisible();
  await field(a).fill('Keep the reports short');
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text').at(-1)?.text).toBe('Keep the reports short');
  const before = weaveActs(a).length;
  await a.page.locator('.coach-acts').getByRole('button', { name: 'Test' }).click();
  await a.page.locator('.coach-acts').getByRole('button', { name: 'Save' }).click();
  await button(a, 'Undo').click();
  await expect.poll(() => weaveActs(a).slice(before).map((x) => x.act)).toEqual(['weave.test_proposal', 'weave.accept', 'weave.undo']);
});

test('+ New team starts the agent that makes it; Test and Save wait until the team reads', async ({ begin, isMobile }) => {
  const pane = 29;
  const id = `${WEFT}-${pane}`;
  const a = await begin(base((s) => void (s.weaves.weft = [])));
  a.machine.onWeave = (m) => {
    if ((m.verb as { verb: string }).verb !== 'make') return [{ type: 'ok', req: m.req, answer: { test: true, applied: true } }];
    a.machine.agents = [...a.machine.agents, tab(id, 'weft', 'claude')];
    a.machine.sessions[id] = told(id, 'claude', { eval: null, unit: null });
    a.machine.conversations[id] = [];
    return [{ type: 'ok', req: m.req, answer: { pane } }, { type: 'agents', agents: a.machine.agents }, { type: 'session', agent: id, ...a.machine.sessions[id] }];
  };
  await open(a);
  await row(a, '+ New team').click();
  await button(a, 'Start').click();
  await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(id);
  const test_ = button(a, 'Test');
  const save = button(a, 'Save');
  await test_.click();
  await save.click();
  await a.page.waitForTimeout(200);
  expect(verbs(a)).toHaveLength(1);
  const md = Buffer.from('# game research\n\nLooks at rival games.\n');
  a.machine.files['.fab7/weaves/game-research/team.md'] = { kind: 'markdown', size: md.length, modified: NOON, type: 'text/markdown', bytes: md };
  a.machine.weaveChanged('weft', { ...draftView(), making: { pane, kind: 'new', files: { 'team.md': 'new' }, folder: '.fab7/weaves/game-research', ready: true, testing: false } });
  await expect(test_).not.toHaveClass(/team-btn--off/);
  // Each of its files opens in the viewer, as a file its agent named; on a phone, under the team's line.
  if (isMobile) await a.page.locator('.making-row').click();
  await a.page.locator('button.making-file', { hasText: 'team.md' }).click();
  const viewer = a.page.getByRole('dialog', { name: 'team.md' });
  await expect(viewer).toContainText('Looks at rival games.');
  await viewer.getByRole('button', { name: 'Close' }).click();
  await expect(viewer).toHaveCount(0);
  await test_.click();
  await expect.poll(() => verbs(a).at(-1)).toEqual({ verb: 'test', name: 'game-research' });
  a.machine.weaveChanged('weft', roundView(pane));
  await expect(a.page.locator('.team-btn--off')).toHaveCount(1);
  await save.click();
  await expect.poll(() => verbs(a).at(-1)).toEqual({ verb: 'apply', making: pane });
  await expect(a.page.locator('.team-rows')).toBeVisible();
});

const FILES = [{ file: 'team.md', hash: 'a', text: '' }, { file: 'agents/lead.md', hash: 'b', text: '' }];
const fileReads = (a: At) => a.machine.of('read').filter((m) => m.what === 'file');

test('a draft’s page: its files open in the viewer, and Continue goes on making it in a pane', async ({ begin }) => {
  const pane = 31;
  const id = `${WEFT}-${pane}`;
  const a = await begin(base((s) => void (s.weaves.weft = [{ ...draftView(), files: FILES }])));
  const md = Buffer.from('# game research\n\nLooks at rival games.\n');
  a.machine.files['.fab7/weaves/game-research/team.md'] = { kind: 'markdown', size: md.length, modified: NOON, type: 'text/markdown', bytes: md };
  a.machine.onWeave = (m) => {
    a.machine.agents = [...a.machine.agents, tab(id, 'weft', 'claude')];
    a.machine.sessions[id] = told(id, 'claude', { eval: null, unit: null });
    a.machine.conversations[id] = [];
    return [{ type: 'ok', req: m.req, answer: { pane, change: 'game-research' } }, { type: 'agents', agents: a.machine.agents }, { type: 'session', agent: id, ...a.machine.sessions[id] }];
  };
  await team(a);
  await expect(a.page.locator('.team-standing')).toHaveText('○ draft');
  await expect(button(a, 'Edit')).toHaveCount(0);
  const files = a.page.locator('.team-files button.making-file');
  await expect(files).toHaveText(['team.md›', 'agents/lead.md›']);
  // A team's file is read with no agent.
  await files.filter({ hasText: 'team.md' }).first().click();
  const viewer = a.page.getByRole('dialog', { name: 'team.md' });
  await expect(viewer).toContainText('Looks at rival games.');
  expect(fileReads(a).at(-1)).toMatchObject({ project: 'weft', path: '.fab7/weaves/game-research/team.md' });
  expect(fileReads(a).at(-1)).not.toHaveProperty('agent');
  await viewer.getByRole('button', { name: 'Close' }).click();
  await expect(viewer).toHaveCount(0);
  // Remove asks first, as a draft; Cancel keeps it.
  await button(a, 'Remove').click();
  const sure = a.page.getByRole('dialog', { name: 'Remove the draft game research?' });
  await expect(sure).toContainText('Its files in .fab7/weaves/game-research are taken out.');
  await sure.getByRole('button', { name: 'Cancel' }).click();
  await expect(sure).toHaveCount(0);
  await button(a, 'Continue').click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'make', harness: 'claude', name: 'game-research' }]);
  await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(id);
});

test('a saved team’s page lists its files after its rows', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [resting({ ...gameView(), files: FILES })])), NOON);
  await team(a);
  await expect(button(a, 'Edit')).toBeVisible();
  await expect(button(a, 'Continue')).toHaveCount(0);
  await expect(a.page.locator('.team-files button.making-file')).toHaveText(['team.md›', 'agents/lead.md›']);
});

test('a team’s agent in a pane opens from its row, with its team’s name', async ({ begin }) => {
  const a = await begin(() => withTeams(sample(), [gameView()]), NOON);
  await team(a);
  await a.page.locator('.team-row-go').filter({ hasText: 'scout' }).click();
  await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(`${WEFT}-22`);
  if (!a.wide) await expect(a.page.locator('.agent-name-text')).toHaveText('game research · scout');
});

test('each agent a team runs for one of many opens from its own row, and their file from any of them', async ({ begin }) => {
  const a = await begin(() => withTeams(sample(), [gameView()]), NOON);
  await team(a);
  const names = a.page.locator('.team-row-go').filter({ hasText: 'analyst' });
  const shown = async () => (await names.allTextContents()).map((x) => x.split(' ')[0]);
  await expect.poll(shown).toEqual(['analyst.1', 'analyst.2', 'analyst.3']);
  await expect(button(a, 'analyst.2')).toContainText('Harbor Tycoon');
  await button(a, 'analyst.3').click({ position: { x: 4, y: 4 } });
  await expect(page(a)).toContainText('agents/analyst.md');
  await (a.wide ? button(a, 'Close') : a.page.locator('.back')).click();
  await names.filter({ hasText: 'analyst.2' }).click();
  await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(`${WEFT}-31`);
  if (a.wide) await expect(a.page.getByRole('region', { name: 'game research · analyst.2' })).toBeVisible();
});

for (const alone of [true, false]) {
  test(`the last of a team’s tabs closed leads to the team${alone ? '' : ', with other tabs open too'}`, async ({ begin, page: p }) => {
    test.skip((p.viewportSize()?.width ?? 0) < 1000, 'a phone has no tabs');
    const a = await begin(() => {
      const s = withTeams(sample(), [gameView()]);
      if (alone) s.agents = s.agents.filter((x) => Number(x.agent.split('-').pop()) >= 20);
      return s;
    }, NOON);
    await team(a);
    await a.page.locator('.team-row-go').filter({ hasText: 'scout' }).click();
    const tabs = a.page.getByRole('navigation', { name: 'Tabs' }).locator('.tab', { hasText: 'game research' });
    const shown = tabs.filter({ has: a.page.locator('[data-shown="true"]') });
    const page = a.page.locator('.team-rows');
    await expect(shown).toHaveCount(1);
    for (let left = await tabs.count(); left > 0; left--) {
      await expect(page).toHaveCount(0);
      // By its ✕, and one by its menu.
      const it = (await shown.count()) ? shown : tabs.first();
      if (left === 2) {
        await it.click({ button: 'right' });
        await a.page.getByRole('menuitem', { name: 'Close tab', exact: true }).click();
      } else await it.getByRole('button', { name: 'Close' }).click();
      if (left > 1) await expect(tabs).toHaveCount(left - 1);
    }
    await expect(page).toBeVisible();
    // And from there an agent opens again.
    await a.page.locator('.team-row-go').filter({ hasText: 'scout' }).click();
    await expect(tabs).toHaveCount(1);
  });
}

test('a team’s agent that ends while it is read leads to its team', async ({ begin }) => {
  const a = await begin(() => withTeams(sample(), [gameView()]), NOON);
  await team(a);
  await a.page.locator('.team-row-go').filter({ hasText: 'scout' }).click();
  await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(`${WEFT}-22`);
  a.machine.agents = a.machine.agents.filter((x) => x.agent !== `${WEFT}-22`);
  a.machine.send({ type: 'agents', agents: a.machine.agents });
  await expect(a.page.locator('.team-rows')).toBeVisible();
});

test('an agent’s row opens its file, read only, and the way back is its team', async ({ begin }) => {
  const a = await begin(base(), NOON);
  await team(a);
  await button(a, 'pricer').click();
  await expect(page(a)).toContainText('You find what rival games charge');
  await expect(page(a)).toContainText('agents/pricer.md');
  await (a.wide ? button(a, 'Close') : a.page.locator('.back')).click();
  await expect(a.page.locator('.team-rows')).toBeVisible();
});

test('work done says its result, what its Eval found and what was decided; older work opens in place', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [resting(waitingView())])), NOON);
  await team(a);
  await expect(a.page.locator('.team-wk')).toHaveCount(7);
  await button(a, '14 earlier ›').click();
  await expect(a.page.locator('.team-wk')).toHaveCount(20);
  await button(a, 'Round · Nov 29').click();
  await expect(a.page.locator('.unit-body')).toContainText('Two rivals added daily duo rewards');
  await expect(button(a, 'Eval')).toBeEnabled();
  await (a.wide ? button(a, 'Close') : a.page.locator('.back')).click();
  await button(a, 'Round · Nov 28').click();
  await expect(a.page.locator('.facts3')).toContainText('rejected · broke something');
  await expect(button(a, 'Eval')).toBeDisabled();
  await a.page.locator('.workflow').first().getByRole('button').click();
  await expect(a.page.locator('.ev-title')).toBeVisible();
});

test('work whose Eval failed says so, and offers an Eval again', async ({ begin }) => {
  const view = resting(waitingView());
  Object.assign(view.evals.ask_f9.now, { found: 'Eval failed', failed: true, seal: null, decision: null });
  const a = await begin(base((s) => void (s.weaves.weft = [view])), NOON);
  await team(a);
  await button(a, '14 earlier ›').click();
  await button(a, 'Round · Nov 28').click();
  await expect(a.page.locator('.facts3')).toContainText('Eval failed ›');
  await expect(button(a, 'Eval')).toBeEnabled();
});

test('work done that changed no file has nothing for an Eval: it says so, and Eval is off', async ({ begin }) => {
  const view = waitingView();
  view.items.ask_g2.files = 0;
  const a = await begin(base((s) => void (s.weaves.weft = [resting(view)])), NOON);
  await team(a);
  await button(a, 'Round · Nov 29').click();
  await expect(a.page.locator('.facts3')).toContainText('no file changed');
  await expect(button(a, 'Eval')).toBeDisabled();
});

test('what a team answered is drawn from its markdown, in its result and in its step', async ({ begin }) => {
  const v = stoppedView();
  v.items.r23.said = '**One feature.** A shared streak.';
  v.work[2].assigned = [{ agent: 'designer', app: 'Claude Code', state: 'done', said: '**One feature.** A shared streak.', reported_at: at(10, 0, 1), try: 1 }];
  const a = await begin(base((s) => void (s.weaves.weft = [v])), NOON);
  await team(a);
  await a.page.locator('.team-wk-title').filter({ hasText: 'Dec 23' }).click();
  await expect(a.page.locator('.step-text')).toHaveText(['One feature. A shared streak.', 'One feature. A shared streak.']);
  await expect(a.page.locator('.step-text strong')).toHaveText(['One feature.', 'One feature.']);
});

test('the list hides beside a team’s page too', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [resting(waitingView())])), NOON);
  test.skip(!a.wide, 'a phone has no list beside a page');
  await team(a);
  await a.page.getByRole('button', { name: 'Hide the list' }).click();
  await expect(a.page.locator('.tree-side')).toHaveCount(0);
  await expect(a.page.getByRole('heading', { name: 'game research' })).toBeVisible();
  await a.page.getByRole('button', { name: 'Show the list' }).click();
  await expect(a.page.locator('.tree-side')).toBeVisible();
});

test('a double click is one click', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [resting(waitingView())])), NOON);
  test.skip(!a.wide, 'a phone has no list beside a page');
  await team(a);
  // The same button both times: hidden, and not shown again by the second click.
  await a.page.getByRole('button', { name: 'Hide the list' }).dblclick();
  await expect(a.page.getByRole('button', { name: 'Show the list' })).toBeVisible();
  await expect(a.page.locator('.tree-side')).toHaveCount(0);
});

test("a step's ended session opens with its team named at its foot, and no Resume", async ({ begin }) => {
  const view = waitingView();
  view.items.ask_g2.steps[0] = { ...view.items.ask_g2.steps[0], pane: null, session: { harness: 'codex', session: 'c-9' } };
  const a = await begin(base((s) => void (s.weaves.weft = [resting(view)])), NOON);
  await team(a);
  await button(a, 'Round · Nov 29').click();
  await a.page.getByRole('button', { name: /^critic/ }).click();
  await expect(a.page.locator('.team-step-foot')).toHaveText(/A step of .*: only its team carries it on\./);
  await expect(button(a, 'Resume')).toHaveCount(0);
});

test('what the coach lists opens: each time it went wrong, and what its change does, kept from there', async ({ begin }) => {
  const a = await begin(() => coaching(sample()), at(12, 55));
  await team(a);
  await button(a, /^Coach/).click();
  await a.page.locator('.coach-side').getByText('critic sent back').click();
  await expect(a.page.locator('.step')).toHaveCount(3);
  await expect(a.page.locator('.step').first()).toContainText('The battle-pass price has no source');
  await (a.wide ? button(a, 'Close') : a.page.locator('.back')).click();
  await a.page.locator('.coach-side').getByText('pricer cites the store page').click();
  await expect(a.page.locator('.edit-lines').first()).toContainText('- 2. Find each price.');
  const before = weaveActs(a).length;
  await a.page.locator('.detail-acts').getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => weaveActs(a).slice(before).map((x) => x.act)).toEqual(['weave.accept']);
  await expect(a.page.locator('.coach')).toBeVisible();
});

test('Drop of what the coach proposes asks first, and lets it go', async ({ begin }) => {
  const a = await begin(() => coaching(sample()), at(12, 55));
  await team(a);
  await button(a, /^Coach/).click();
  await expect(a.page.locator('.coach')).toBeVisible();
  const before = weaveActs(a).length;
  await a.page.locator('.coach-acts').getByRole('button', { name: 'Drop' }).click();
  const sure = a.page.getByRole('dialog', { name: 'Drop this change?' });
  await sure.getByRole('button', { name: 'Cancel' }).click();
  await expect(sure).toHaveCount(0);
  expect(weaveActs(a).slice(before)).toEqual([]);
  await a.page.locator('.coach-acts').getByRole('button', { name: 'Drop' }).click();
  await sure.getByRole('button', { name: 'Drop' }).click();
  await expect.poll(() => weaveActs(a).slice(before).map((x) => x.act)).toEqual(['weave.drop_proposal']);
});

test('an act on one team leaves the same act on another free, and is still held when the person comes back to it', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [ready(), { ...ready(), weave: 'garden' }])), NOON);
  a.machine.onWeave = () => [];
  await team(a);
  await button(a, 'Start').click();
  await expect(button(a, 'Start')).toHaveClass(/is-busy/);
  // Without a reload: the page that asked is left, and come back to.
  const show = async (name: string) => {
    if (!a.wide) await a.page.evaluate(() => history.back());
    await row(a, name).click();
    await expect(a.page.locator('.team-rows')).toBeVisible();
  };
  await show('garden');
  await expect(button(a, 'Start')).not.toHaveAttribute('aria-busy');
  await button(a, 'Start').click();
  await expect.poll(() => verbs(a).map((v) => `${v.verb} ${v.name}`)).toEqual(['run game-research', 'run garden']);
  await show('game research');
  await expect(button(a, 'Start')).toHaveClass(/is-busy/);
});

for (const known of [true, false]) {
  test(`the connection drops during Start: it is asked after, never sent again, ${known ? 'and is done' : 'and says when that is not known'}`, async ({ begin }) => {
    const a = await begin(base((s) => void (s.weaves.weft = [ready()])), NOON);
    a.machine.onWeave = () => [];
    if (known) a.machine.onBecame = () => ({ type: 'ok', answer: { run: true } });
    await team(a);
    await button(a, 'Start').click();
    await expect.poll(() => verbs(a)).toHaveLength(1);
    a.machine.drop();
    await expect.poll(() => a.machine.of('became'), { timeout: 15_000 }).toEqual([expect.objectContaining({ of: 'weave', act_id: a.machine.of('weave')[0].act_id })]);
    await expect(button(a, 'Start')).not.toHaveClass(/is-busy/);
    const note = a.page.locator('.held--note');
    await expect(a.page.locator('.busy-why')).toHaveCount(0);
    if (known) await expect(note).toHaveCount(0);
    else {
      // Over every page, until the person puts it away.
      await expect(note).toContainText('Start · not known if it was done');
      await a.page.evaluate(() => history.back());
      await expect(note).toBeVisible();
      await note.getByRole('button', { name: 'Close' }).click();
      await expect(note).toHaveCount(0);
    }
    expect(verbs(a)).toHaveLength(1);
  });
}
