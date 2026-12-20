// A team: its agents, its work and what waits for the person in it; its
// coach; its settings; and making one.
import { base, button, expect, field, open, row, team, test, type At } from './app';
import { WEFT, at, sample, tab, told } from './sample';
import { coaching, draftView, gameView, healingView, resting, roundView, waitingView, withTeams } from './teams';

const NOON = at(12, 41);
const weaveActs = (a: At) => a.machine.of('act').filter((m) => String(m.act).startsWith('weave.')).map(({ act, id, text }) => ({ act, id, ...(text !== undefined && { text }) }));
const verbs = (a: At) => a.machine.of('weave').map((m) => m.verb as Record<string, unknown>);
const waits = (a: At, text: string | RegExp) => a.page.locator('.team-it').filter({ hasText: text }).first();
const page = (a: At) => a.page.locator('.page, .app').last();

test('its page: who is in it, what they do, and its work, each piece with how far it is', async ({ begin }) => {
  const a = await begin(base(), NOON);
  await team(a);
  for (const name of ['lead', 'scout', 'analyst', 'pricer', 'listener', 'designer', 'critic']) await expect(a.page.locator('.team-row-name').filter({ hasText: name }).first()).toBeVisible();
  await expect(a.page.locator('.team-wk')).toHaveCount(3);
  await expect(a.page.locator('.team-standing')).toHaveText('● working');
  await expect(a.page.locator('.team-it')).toHaveCount(0);
  await button(a, 'Round · Nov 30').click();
  await expect(a.page.getByText('Round · Nov 30').first()).toBeVisible();
  await expect(a.page.locator('.workflow')).toBeVisible();
});

test('a staged step: Proceed sends it as it is, or as the person changed it; Close puts it away', async ({ begin }) => {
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

test('Stop and Start are the machine’s, and a refusal is said on the page', async ({ begin }) => {
  const a = await begin(base(), NOON);
  a.machine.onWeave = (m) => [{ type: 'error', req: m.req, code: 'busy', message: 'the folder is locked' }];
  await team(a);
  await button(a, 'Stop').click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'stop', name: 'game-research' }]);
  await expect(a.page.getByRole('alert')).toBeVisible();
  a.machine.weaveChanged('weft', { ...gameView(), running: false });
  await button(a, 'Start').click();
  await expect.poll(() => verbs(a).at(-1)).toEqual({ verb: 'start', name: 'game-research' });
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

test('+ New team starts the agent that makes it; Test and Save wait until the team reads', async ({ begin }) => {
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
  a.machine.weaveChanged('weft', { ...draftView(), making: { pane, kind: 'new', files: { 'team.md': 'new' }, ready: true, testing: false } });
  await expect(test_).not.toHaveClass(/team-btn--off/);
  await test_.click();
  await expect.poll(() => verbs(a).at(-1)).toEqual({ verb: 'test', name: 'game-research' });
  a.machine.weaveChanged('weft', roundView(pane));
  await expect(a.page.locator('.team-btn--off')).toHaveCount(1);
  await save.click();
  await expect.poll(() => verbs(a).at(-1)).toEqual({ verb: 'apply', making: pane });
  await expect(a.page.locator('.team-rows')).toBeVisible();
});

test('a team’s agent in a pane opens from its row, with its team’s name', async ({ begin }) => {
  const a = await begin(() => withTeams(sample(), [gameView()]), NOON);
  await team(a);
  await a.page.locator('.team-row-go').filter({ hasText: 'scout' }).click();
  await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(`${WEFT}-22`);
  if (!a.wide) await expect(a.page.locator('.agent-name-text')).toHaveText('game research · scout');
});
