// The menu and Settings: on a desktop the menu opens under its button and
// Settings lists its sections beside the one shown; on a phone the button
// opens Settings' list, each row its page. Leaving asks first, and is
// coloured by what it costs.
import { expect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { FakeMachine } from './fake-machine';
import { CLAUDE, agree, sample, tab } from './sample';
import { person, signIn } from './seed';

const AMBER = 'rgb(237, 187, 91)';
const RED = 'rgb(248, 81, 73)';

async function opened(page: Page, context: BrowserContext) {
  const machine = await FakeMachine.start();
  Object.assign(machine, agree(sample()));
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }, { name: 'laptop' }]));
  await page.goto('/');
  await page.getByRole('button', { name: /studio/ }).click();
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true })).toBeVisible();
  return machine;
}

const desktop = (info: TestInfo) => info.project.name === 'desktop';

/** Settings, at one of its sections: a desktop through ☰ › Settings… and its list, a phone through ☰ and its list. */
async function settings(page: Page, info: TestInfo, section?: RegExp) {
  await page.getByRole('button', { name: 'Menu' }).click();
  if (desktop(info)) await page.getByRole('menu').getByRole('button', { name: 'Settings…' }).click();
  if (!section) return;
  if (desktop(info)) await page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: section }).click();
  else await page.locator('.set-list').getByRole('button', { name: section }).click();
}

test('a phone\'s Settings lists the machine\'s sections, each with what it holds, then the account', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'iphone', 'the phone');
  const machine = await opened(page, context);
  await settings(page, info);
  await expect(page.locator('.appbar h1')).toHaveText('Settings');
  await expect(page.getByRole('combobox', { name: 'Machines' })).toHaveValue(/.+/);
  await expect(page.locator('.set-list .fab7-group')).toHaveText(['You']);
  const rows = page.locator('.set-list-row');
  await expect(rows).toHaveText([/^General/, /^Steps/, /^Voice/, /^EvalBalanced›$/, /^Agent apps■ 2 asking/, /^Accountocto/]);
  // An agent starts from a project's +, not from here.
  await expect(page.getByRole('button', { name: 'Start an agent', exact: true })).toHaveCount(0);
  // A row opens its page, and Back comes back.
  await rows.nth(0).click();
  await expect(page.locator('.appbar h1')).toHaveText('General');
  await page.getByRole('button', { name: '‹ Settings' }).click();
  await expect(page.locator('.appbar h1')).toHaveText('Settings');
  await machine.close();
});

test('a new machine, no project open: Settings shows and changes the machine\'s own', async ({ page, context }, info) => {
  const machine = await FakeMachine.start();
  Object.assign(machine, agree(sample()));
  machine.tree = [];
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(page.getByText('Open a project in Weft on your machine. It then shows here.')).toBeVisible();
  await settings(page, info, /^General/);
  await page.locator('label.settings-row', { hasText: 'Start Weft at login' }).click();
  await expect.poll(() => machine.of('set').at(-1)).toMatchObject({ scope: 'machine', key: ['service', 'start_at_login'], value: true });
  if (desktop(info)) await page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: /^Agent apps/ }).click();
  else {
    await page.getByRole('button', { name: '‹ Settings' }).click();
    await page.locator('.set-list').getByRole('button', { name: /^Agent apps/ }).click();
  }
  await expect(page.locator('.settings').getByText('Claude Code').first()).toBeVisible();
  await machine.close();
});

test('☰ at the top right opens the menu under it: the machines, Settings… and Sign out; a click outside closes it', async ({ page, context }, info) => {
  test.skip(!desktop(info), 'a desktop');
  const machine = await opened(page, context);
  const open = page.getByRole('button', { name: 'Menu' });
  await open.click();
  const menu = page.getByRole('menu', { name: 'Weft' });
  await expect(menu).toBeVisible();
  // It drops down from ☰, at the right, just under the header.
  const header = (await page.locator('.appbar').boundingBox())!;
  const box = (await menu.boundingBox())!;
  const at = (await open.boundingBox())!;
  expect(box.y).toBeGreaterThan(at.y + at.height);
  expect(Math.abs(box.y - (header.y + header.height + 6))).toBeLessThanOrEqual(1);
  expect(Math.abs(box.x + box.width - (at.x + at.width))).toBeLessThan(24);
  await expect(menu.locator('.fab7-group')).toHaveText(['Machines']);
  await expect(menu.getByRole('button')).toHaveText([/studio/, /laptop/, 'Settings…', 'Sign out']);
  await expect(menu.getByLabel(/Notifications/)).toHaveCount(0);
  await page.mouse.click(200, 300);
  await expect(menu).toHaveCount(0);

  await open.click();
  await menu.getByRole('button', { name: 'Settings…' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  const list = page.getByRole('navigation', { name: 'Settings' });
  await expect(list.getByRole('button')).toHaveText(['General', 'Steps', 'Voice', 'Eval', 'Agent apps■ 2', 'Account']);
  await expect(list.getByRole('button', { name: 'General' })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: '‹ Back' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('button', { name: /laptop/ }).click();
  await expect(page.locator('.appbar .mark')).toBeVisible();
  await machine.close();
});

test('each reader\'s model and effort open in place, and close again', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await settings(page, info, /^Eval/);
  const each = page.getByRole('button', { name: 'Each reader’s model and effort' });
  // The session's own app reads as it starts: there is nothing to choose.
  machine.settings = { machine: {}, effective: { name: 'studio', keep_days: 7 } };
  machine.send({ type: 'settings', settings: machine.settings });
  await expect(each).toHaveCount(0);
  machine.settings = { machine: { eval: { debate: { harness: 'codex' } } }, effective: { name: 'studio', keep_days: 7 } };
  machine.send({ type: 'settings', settings: machine.settings });
  await expect(page.locator('.settings-readers')).toHaveCount(0);
  await each.click();
  await expect(each).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.settings-readers')).toHaveCount(2);
  // Its app says what it offers: its models by name, and the efforts of the one chosen.
  const byId = (...ids: string[]) => ids.map((id) => ({ id, name: id }));
  const models = { codex: { model: 'sol', effort: 'high', models: [{ id: 'sol', name: 'GPT Sol', efforts: byId('high', 'max') }, { id: 'luna', name: 'GPT Luna', efforts: byId('low') }] } };
  machine.settings = { machine: { eval: { debate: { harness: 'codex', read: { model: 'luna' } } } }, effective: { name: 'studio', keep_days: 7 }, models };
  machine.send({ type: 'settings', settings: machine.settings });
  const model = page.locator('#machine-eval-debate-read-model');
  await expect(model).toHaveValue('luna');
  await expect(model.locator('option')).toHaveText(['GPT Sol', 'GPT Luna']);
  const effort = page.locator('#machine-eval-debate-read-effort');
  await expect(effort.locator('option')).toHaveText(['Default', 'low']);
  const asks = page.locator('#machine-eval-debate-question-effort');
  await expect(asks.locator('option:checked')).toHaveText('high');
  await expect(asks.locator('option')).toHaveText(['high', 'max']);
  await effort.selectOption('low');
  await expect.poll(() => machine.of('set').at(-1)).toMatchObject({ key: ['eval', 'debate', 'read', 'effort'], value: 'low' });
  await each.click();
  await expect(page.locator('.settings-readers')).toHaveCount(0);
  await machine.close();
});

test('a change the connection dropped under says it may not be saved, is not sent again, and is read again', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  machine.settings = { machine: {}, effective: { name: 'studio', keep_days: 7 } };
  const setting = machine.setting.bind(machine);
  machine.setting = (m) => (m.type === 'set' ? { type: 'ok', req: -1 } : setting(m));
  await settings(page, info, /^General/);
  const keep = page.getByRole('combobox', { name: /^Keep finished sessions/ });
  await keep.selectOption({ label: 'A month' });
  await expect.poll(() => machine.of('set')).toHaveLength(1);
  machine.down = true;
  machine.drop();
  await expect(page.getByRole('alert').filter({ hasText: 'studio is not connected. You can change this again when it is.' })).toBeVisible();
  await expect(page.locator('.settings-keep').getByRole('status')).toHaveText('A month may not be saved. It was A week.');
  await expect(keep).toHaveValue('7');
  await expect(keep).toBeDisabled();
  machine.down = false;
  await expect(page.locator('.set-save')).toHaveCount(0, { timeout: 15_000 });
  await expect(keep).toBeEnabled();
  expect(machine.of('set')).toHaveLength(1);
  await machine.close();
});

test('what stops with projects\' own settings is read over Eval\'s alone; Proceed takes them out, Close does not', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  const mine = machine.settings;
  machine.settings = { ...mine, effective: { name: 'studio' }, retired: [{ table: 'projects.weft' }], what_stops: [{ name: 'weft', said: 'Codex read its Evals' }, { name: 'docs', said: 'It wrote Git notes' }] };
  await settings(page, info);
  const review = page.getByRole('dialog', { name: 'Your projects’ own settings stop' });
  await expect(review).toContainText('Every project on studio uses the settings above');
  await expect(review.locator('.move')).toHaveText(['weftCodex read its Evals', 'docsIt wrote Git notes']);
  await expect(page.locator('.set-nav, .set-list')).toHaveCount(0);
  await expect(page.getByText('Read by', { exact: true })).toBeVisible();
  await review.getByRole('button', { name: 'Close' }).click();
  await expect(review).toHaveCount(0);
  expect(machine.of('retire')).toHaveLength(0);

  await settings(page, info);
  await review.getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => machine.of('retire')).toHaveLength(1);
  await expect(review).toHaveCount(0);
  await expect(page.locator(desktop(info) ? '.set-nav' : '.set-list')).toBeVisible();
  await machine.close();
});

test('Appearance is this device’s: System follows it, a choice stays after a reload', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await page.emulateMedia({ colorScheme: 'light' });
  await settings(page, info, /^General/);
  const sheet = page.locator('html');
  const group = page.getByRole('radiogroup', { name: 'Appearance' });
  await expect(group.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(sheet).toHaveAttribute('data-theme', 'dark');
  await group.getByRole('radio', { name: 'Light' }).click();
  await expect(sheet).toHaveAttribute('data-theme', 'light');
  if (desktop(info)) await expect(page.locator('img.mark').first()).toHaveAttribute('src', /banner-light/);
  await page.reload();
  await expect(sheet).toHaveAttribute('data-theme', 'light');
  await machine.close();
});

test('General names the machine, the system’s name until changed', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  const system = 'Ada’s MacBook Pro';
  machine.settings = { ...machine.settings, effective: { name: system } };
  const sets: unknown[] = [];
  const setting = machine.setting.bind(machine);
  machine.setting = (m) => {
    if (m.type === 'set' && JSON.stringify(m.key) === '["name"]') {
      sets.push(m.value);
      machine.settings = { ...machine.settings, effective: { name: m.value ?? system } };
    }
    return setting(m);
  };
  await settings(page, info, /^General/);
  const field = page.getByRole('textbox', { name: /^Name/ });
  await expect(field).toHaveValue(system);
  await expect(page.locator('.settings-row .settings-text > span:first-child')).toHaveText(['Appearance', 'Name', 'Start Weft at login', 'Notify me', 'Keep finished sessions', 'Keep files you send']);

  await field.fill('  Studio  ');
  await field.press('Enter');
  await expect(field).toHaveValue('Studio');
  expect(sets).toEqual(['Studio']);
  // Emptied, it is the system's own name again: the machine forgets it.
  await field.fill('');
  await field.press('Enter');
  await expect.poll(() => sets).toEqual(['Studio', null]);
  await expect(field).toHaveValue(system);

  // A name of any length stays inside the page.
  const long = 'A machine whose name is far longer than any field or title it is shown in';
  await field.fill(long);
  await field.press('Enter');
  await expect(field).toHaveValue(long);
  const width = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(width).toBeLessThanOrEqual(0);
  await machine.close();
});

test('Keep finished sessions is 3 days, a week, a month, Custom or Keep forever; Custom alone shows the days', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  // Nothing set, the machine says its default applies.
  machine.settings = { ...machine.settings, effective: { keep_days: 7 } };
  const sets: unknown[] = [];
  const setting = machine.setting.bind(machine);
  machine.setting = (m) => {
    if (m.type === 'set' && JSON.stringify(m.key) === '["sessions","keep_days"]') {
      sets.push(m.value);
      machine.settings = { ...machine.settings, effective: { keep_days: m.value ?? 7 } };
    }
    return setting(m);
  };
  await settings(page, info, /^General/);
  const choice = page.getByRole('combobox', { name: /^Keep finished sessions/ });
  const days = page.getByRole('textbox', { name: 'days' });
  await expect(choice).toHaveValue('7');
  await expect(choice.locator('option')).toHaveText(['3 days', 'A week', 'A month', 'Custom', 'Keep forever']);
  await expect(days).toHaveCount(0);
  await expect(page.locator('.settings-keep').first()).toContainText('Older ones leave the list');

  await choice.selectOption({ label: 'A month' });
  await expect.poll(() => sets).toEqual([30]);
  await choice.selectOption({ label: 'Keep forever' });
  await expect.poll(() => sets).toEqual([30, 0]);
  await expect(days).toHaveCount(0);
  // Custom: the days, digits only, sent on Enter.
  await choice.selectOption({ label: 'Custom' });
  expect(sets).toEqual([30, 0]);
  await expect(days).toHaveValue('0');
  await days.fill('');
  await days.pressSequentially('10 days');
  await expect(days).toHaveValue('10');
  await days.press('Enter');
  await expect.poll(() => sets).toEqual([30, 0, 10]);
  // Emptied, the machine's default applies again.
  await days.fill('');
  await days.press('Enter');
  await expect.poll(() => sets).toEqual([30, 0, 10, null]);
  await expect(days).toHaveValue('7');
  expect(machine.of('set').filter((m) => JSON.stringify(m.key) === '["sessions","keep_days"]').every((m) => m.scope === 'machine')).toBe(true);
  // A number the choices do not hold opens on Custom.
  machine.send({ type: 'settings', settings: { ...machine.settings, effective: { keep_days: 12 } } });
  await expect(days).toHaveValue('12');
  const width = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(width).toBeLessThanOrEqual(0);
  await machine.close();
});

test('Keep files you send has the same choices, for its own days', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  machine.settings = { ...machine.settings, effective: { keep_days: 30, keep_files_days: 7 } };
  await settings(page, info, /^General/);
  const files = page.getByRole('combobox', { name: /^Keep files you send/ });
  await expect(files).toHaveValue('7');
  await files.selectOption({ label: '3 days' });
  await expect.poll(() => machine.of('set').at(-1)).toMatchObject({ key: ['files', 'keep_days'], value: 3, scope: 'machine' });
  await expect(page.getByRole('combobox', { name: /^Keep finished sessions/ })).toHaveValue('30');
  await machine.close();
});

test('what the machine says while a field is typed in neither replaces what is typed nor stops it being sent', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  const system = 'Ada’s MacBook Pro';
  const effective = { name: system, keep_days: 12 };
  const told = (more: Record<string, unknown>) => ({ ...machine.settings, effective: { ...effective, ...more } });
  machine.settings = told({});
  // The machine's answer to a change is held until the test lets it go.
  const held: { req: unknown; key: string; value: unknown }[] = [];
  const setting = machine.setting.bind(machine);
  machine.setting = (m) => {
    if (m.type !== 'set') return setting(m);
    held.push({ req: m.req, key: JSON.stringify(m.key), value: m.value });
    return { type: 'ok', req: -1 };
  };
  const answer = (said: Record<string, unknown>) => {
    const { req } = held.shift()!;
    machine.settings = told(said);
    machine.send({ type: 'ok', req, settings: machine.settings });
  };
  await settings(page, info, /^General/);
  const name = page.getByRole('textbox', { name: /^Name/ });
  const days = page.getByRole('textbox', { name: 'days' });
  await expect(name).toHaveValue(system);
  await expect(days).toHaveValue('12');

  for (const [field, first, second, key, said] of [
    [name, 'Studio', 'Studio 2', '["name"]', (v: string) => ({ name: v })],
    [days, '30', '45', '["sessions","keep_days"]', (v: string) => ({ keep_days: Number(v) })],
  ] as const) {
    await field.fill(first);
    await field.press('Enter');
    await expect.poll(() => held.map((h) => [h.key, h.value])).toEqual([[key, key === '["name"]' ? first : Number(first)]]);
    // Typing again before the machine answers.
    await field.fill(second);
    // The answer to the first, and a change told by the machine, arrive mid-typing.
    answer(said(first));
    machine.settings = told({ name: 'Elsewhere', keep_days: 99 });
    machine.send({ type: 'settings', settings: machine.settings });
    const [other, told_] = key === '["name"]' ? [days, '99'] : [name, 'Elsewhere'];
    await expect(other).toHaveValue(told_);
    await expect(field).toHaveValue(second);
    // Left, what was typed is sent, and once answered the field says it.
    await field.press('Enter');
    await expect.poll(() => held.map((h) => [h.key, h.value])).toEqual([[key, key === '["name"]' ? second : Number(second)]]);
    answer(said(second));
    await expect(field).toHaveValue(second);
    expect(held).toEqual([]);
  }
  // A field not typed in says what the machine says.
  machine.send({ type: 'settings', settings: told({ name: 'Studio 3', keep_days: 60 }) });
  await expect(name).toHaveValue('Studio 3');
  await expect(days).toHaveValue('60');
  await machine.close();
});

test('a change on its way when another machine is opened is not sent there, and each machine keeps its own settings', async ({ page, context }, info) => {
  const [studio, lab] = [await FakeMachine.start(), await FakeMachine.start()];
  for (const [machine, name] of [[studio, 'Studio'], [lab, 'Lab']] as const) {
    Object.assign(machine, agree(sample()));
    machine.settings = { machine: {}, effective: { name, keep_days: 7 } };
  }
  // The studio never answers the change.
  const setting = studio.setting.bind(studio);
  studio.setting = (m) => (m.type === 'set' ? { type: 'ok', req: -1 } : setting(m));
  await signIn(context, person('octo', [{ name: 'studio', address: studio.address }, { name: 'lab', address: lab.address }]));
  await page.goto('/');
  await page.getByRole('button', { name: /studio/ }).click();
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true })).toBeVisible();
  const at = page.getByRole('combobox', { name: 'Machines' });
  const name = page.getByRole('textbox', { name: /^Name/ });
  await settings(page, info, /^General/);
  await expect(name).toHaveValue('Studio');
  await page.locator('label.settings-row', { hasText: 'Start Weft at login' }).click();
  await expect.poll(() => studio.of('set')).toHaveLength(1);
  if (!desktop(info)) await page.getByRole('button', { name: '‹ Settings' }).click();
  await at.selectOption({ label: 'lab' });
  if (!desktop(info)) await page.locator('.set-list').getByRole('button', { name: /^General/ }).click();
  await expect(name).toHaveValue('Lab');
  await expect(page.locator('.settings-refused')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /^Start Weft at login/ })).not.toBeChecked();
  expect(lab.of('set')).toEqual([]);
  await studio.close();
  await lab.close();
});

test('Eval is who reads it, how carefully and what it never does; a line is removed on the machine', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await settings(page, info, /^Eval/);
  const care = page.getByRole('radiogroup', { name: 'How carefully it reads your work' });
  await expect(care.getByRole('radio')).toHaveText([/^Quick/, /^Balanced/, /^Thorough/]);
  await expect(care.getByRole('radio', { name: /^Balanced/ })).toHaveAttribute('aria-checked', 'true');
  await care.getByRole('radio', { name: /^Thorough/ }).click();
  await expect.poll(() => machine.of('set').filter((m) => JSON.stringify(m.key).includes('effort')).map((m) => m.value)).toEqual(['high', 'high']);
  await expect(page.getByText('Read by', { exact: true })).toBeVisible();
  const never = page.locator('.rf-deny');
  await expect(never).toContainText(['Change a repository with git.built in']);
  await expect(page.getByRole('button', { name: '+ Add' })).toBeVisible();
  await never.getByRole('button', { name: 'Remove' }).click();
  await expect.poll(() => machine.of('set').at(-1)).toEqual(expect.objectContaining({ scope: 'machine', key: ['ringframe', 'eval', 'deny'], value: [] }));
  await machine.close();
});

test('nothing is added to what Eval never does while its own list is not known', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  machine.never = null;
  await settings(page, info, /^Eval/);
  await expect(page.getByText('RingFrame said no')).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Add' })).toHaveCount(0);
  await machine.close();
});

test('Agent apps says how each stands and what to do; never who sends', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await settings(page, info, /^Agent apps/);
  const apps = page.locator('.set-app');
  await expect(apps).toHaveCount(7);
  // An app with accounts: each of them says how it stands, under it.
  const accounts = page.locator('.set-account');
  await expect(accounts.nth(0)).toContainText('Personal');
  await expect(accounts.nth(0).locator('.set-chip')).toHaveText('Needs an update');
  await expect(accounts.nth(0)).toContainText('Update it on your machine.');
  await expect(apps.filter({ hasText: 'Codex' }).locator('.set-version')).toHaveText('0.177.4 · verified on 0.177.4');
  await expect(accounts.nth(1).locator('.set-chip')).toHaveText('Signed out');
  await expect(apps.filter({ hasText: 'Antigravity' }).locator('.set-chip')).toHaveText('Ready');
  await expect(page.getByText(/you send|Weft sends/)).toHaveCount(0);
  await machine.close();
});

test('what is left of each plan stands under its app or account, and moves while it is looked at', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  const limit = (percent: number, more: object = {}) => ({ minutes: 10_080, percent, ...more });
  Object.assign(machine.apps[3], { limits: [limit(1, { group: 'Gemini models' }), limit(0, { group: 'Claude and GPT models' })] });
  Object.assign((machine.apps[0].accounts as object[])[0], { limits: [limit(20), limit(0, { model: 'Fable' })] });
  await settings(page, info, /^Agent apps/);
  const uses = (row: string) => page.locator('.set-app').filter({ hasText: row }).first().locator('.use, .use-of');
  await expect(uses('Antigravity')).toHaveText(['Gemini models', 'Week99% left', 'Claude and GPT models', 'Week100% left']);
  await expect(page.locator('.set-account').nth(0).locator('.use')).toHaveText(['Week80% left', 'Week · Fable100% left']);
  // Grok Build takes its time: its answer comes after the list was read.
  const grok = page.locator('.set-account').nth(2);
  await expect(grok.locator('.use')).toHaveCount(0);
  const accounts = [{ ...(machine.apps[2].accounts as object[])[0], limits: [{ plan: 'Free', percent: 3 }] }];
  machine.send({ type: 'apps', apps: machine.apps.map((x, i) => (i === 2 ? { ...x, accounts } : x)) });
  await expect(grok.locator('.use')).toHaveText(['Free plan97% left']);
  await machine.close();
});

test('an app with no account left says so', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  Object.assign(machine.apps[1], { state: 'no_account', not_ready: 'settings.apps.no_account', accounts: [] });
  await settings(page, info, /^Agent apps/);
  const codex = page.locator('.set-app').filter({ hasText: 'Codex' });
  await expect(codex.locator('.set-chip')).toHaveText('No account');
  await expect(codex).toContainText('Add an account on your machine.');
  await machine.close();
});

test('Account opens its detail; Forget this device is a warning, deleting the account is dangerous', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await settings(page, info, /^Account/);
  const colour = (name: string) => page.getByRole('button', { name, exact: true }).evaluate((el) => getComputedStyle(el).color);
  const rows = page.locator('.settings .settings-row');
  await expect(rows).toHaveText([/^oAccount detailocto · signed in with GitHub›$/, 'Sign out', 'Forget this device']);
  expect(await colour('Sign out')).not.toBe(AMBER);
  expect(await colour('Forget this device')).toBe(AMBER);
  await expect(page.getByLabel(/Notifications on this device/)).toHaveCount(0);
  await page.getByRole('button', { name: /^Account detail/ }).click();
  await expect(page.locator('.settings .settings-row')).toHaveText([/^Signed in asocto$/, /^WithGitHub$/, /^This device/, /^Your machinesstudio, laptop$/, 'Sign out everywhere', 'Delete my account']);
  expect(await colour('Delete my account')).toBe(RED);
  await expect(page.getByRole('link', { name: 'Privacy' })).toBeVisible();
  // Back is Account again.
  await page.getByRole('button', { name: '‹ Account' }).click();
  await expect(page.getByRole('button', { name: /^Account detail/ })).toBeVisible();
  await machine.close();
});

test('Notify me turns the machine\'s notifications on and subscribes this device; why not shows under it', async ({ page, context }, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: true });
    Notification.requestPermission = async () => 'denied';
  });
  const machine = await opened(page, context);
  machine.vapid = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
  await settings(page, info, /^General/);
  const notify = page.getByLabel(/^Notify me/);
  await expect(notify).not.toBeChecked();
  await notify.click();
  await expect(page.locator('.push-said')).toBeVisible();
  await expect(notify).not.toBeChecked();
  expect(machine.of('push')).toHaveLength(0);
  await machine.close();
});

test('each act that leaves asks first, and Cancel, Esc or a press outside does nothing', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await settings(page, info, /^Account/);
  const account: [string, string, string, string][] = [
    ['Sign out', 'Sign out of Weft here?', 'You sign out on this device. It stays allowed on your machines, so signing in again opens them.', 'go'],
    ['Forget this device', 'Forget this device?', 'This device drops its name, its tokens and its notifications.', 'warn'],
  ];
  const detail: [string, string, string, string][] = [
    ['Sign out everywhere', 'Sign out everywhere?', 'Every phone and browser signed in as octo signs out. Each stays allowed on your machines.', 'go'],
    ['Delete my account', 'Delete your account?', "Your account, its sign-ins and its machines leave Weft's service, on every device.", 'danger'],
  ];
  const each = async (asks: [string, string, string, string][]) => {
    for (const [act, question, what, cost] of asks) {
      await page.getByRole('button', { name: act, exact: true }).click();
      const sure = page.getByRole('dialog', { name: question });
      await expect(sure).toContainText(what);
      await expect(sure.getByRole('button')).toHaveText(['Cancel', 'Proceed']);
      await expect(sure.getByRole('button', { name: 'Proceed' })).toHaveClass(`sure-act sure-act--${cost}`);
      await sure.getByRole('button', { name: 'Cancel' }).click();
      await expect(sure).toHaveCount(0);
      await page.getByRole('button', { name: act, exact: true }).click();
      await expect(sure).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sure).toHaveCount(0);
      await page.getByRole('button', { name: act, exact: true }).click();
      await expect(sure).toBeVisible();
      await page.mouse.click(5, 5);
      await expect(sure).toHaveCount(0);
    }
  };
  await each(account);
  await page.getByRole('button', { name: /^Account detail/ }).click();
  await each(detail);
  // Nothing left: still signed in, on Account detail.
  await expect(page.getByRole('heading', { name: 'Account detail' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Sign in with GitHub' })).toHaveCount(0);
  await machine.close();
});

test('Sign out in the menu asks first', async ({ page, context }, info) => {
  test.skip(!desktop(info), 'a desktop');
  const machine = await opened(page, context);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
  const sure = page.getByRole('dialog', { name: 'Sign out of Weft here?' });
  await sure.getByRole('button', { name: 'Proceed' }).click();
  await expect(page.getByRole('link', { name: 'Sign in with GitHub' })).toBeVisible();
  await machine.close();
});

test('on an iPhone in the browser, notifications first ask for the Home Screen', async ({ page, context }, info) => {
  test.skip(desktop(info), 'a phone');
  const machine = await FakeMachine.start();
  machine.agents = [tab(CLAUDE, 'weft', 'claude')];
  machine.vapid = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible();
  await settings(page, info, /^General/);
  await page.getByLabel(/^Notify me/).click();
  await expect(page.getByText('Add Weft to your Home Screen first')).toBeVisible();
  expect(machine.of('push')).toHaveLength(0);
  await machine.close();
});

test('signing out ends this session and keeps the device allowed', async ({ page, context }, info) => {
  const machine = await FakeMachine.start();
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(page.getByText('Open a project in Weft on your machine. It then shows here.')).toBeVisible();
  await settings(page, info, /^Account/);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Proceed' }).click();
  await expect(page.getByRole('link', { name: 'Sign in with GitHub' })).toBeVisible();
  await machine.close();
});

test('a sign-out that did not happen says so, and leaves the person signed in', async ({ page, context }, info) => {
  test.skip(info.project.name === 'iphone-webkit', "Playwright's WebKit does not route what a page with a service worker asks");
  const machine = await FakeMachine.start();
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await context.route('**/api/signout', (r) => r.fulfill({ status: 500, body: '' }));
  await page.goto('/');
  await expect(page.getByText('Open a project in Weft on your machine. It then shows here.')).toBeVisible();
  await settings(page, info, /^Account/);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Proceed' }).click();
  await expect(page.getByRole('dialog')).toContainText('No connection');
  await expect(page.getByRole('link', { name: 'Sign in with GitHub' })).toHaveCount(0);
  await machine.close();
});

test('deleting the account asks first', async ({ page, context }, info) => {
  const machine = await FakeMachine.start();
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(page.getByText('Open a project in Weft on your machine. It then shows here.')).toBeVisible();
  await settings(page, info, /^Account/);
  await page.getByRole('button', { name: /^Account detail/ }).click();
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByRole('dialog', { name: 'Delete your account?' }).getByRole('button', { name: 'Proceed' }).click();
  await expect(page.getByRole('link', { name: 'Sign in with GitHub' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Sign in with GitHub' })).toBeVisible();
  await machine.close();
});

test('forgetting this device drops what was being written, and makes the machine ask again, as a new device', async ({ page, context }, info) => {
  const machine = await FakeMachine.start();
  machine.agents = [tab(CLAUDE, 'weft', 'claude')];
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible();
  await page.evaluate(() => localStorage.setItem('weft.drafts', JSON.stringify({ a: 'not sent yet' })));
  await settings(page, info, /^Account/);
  await page.getByRole('button', { name: 'Forget this device' }).click();
  await page.getByRole('dialog', { name: 'Forget this device?' }).getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => machine.of('pair').length).toBe(2);
  const [first, again] = machine.of('pair');
  expect(again.device).not.toBe(first.device);
  expect(await page.evaluate(() => localStorage.getItem('weft.drafts'))).toBeNull();
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible();
  await machine.close();
});

test('a project\'s row starts an agent, has a menu, and no settings of its own', async ({ page, context }) => {
  const machine = await opened(page, context);
  const row = page.getByRole('treeitem', { name: 'weft', exact: true });
  await expect(row.getByRole('button')).toHaveText(['⋯', '+']);
  await machine.close();
});
