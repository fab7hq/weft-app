// The menu and Settings: on a desktop the menu opens under its button and
// Settings lists its sections beside the one shown; on a phone the button
// opens Settings' list, each row its page. Leaving asks first, and is
// coloured by what it costs. A project's settings list what an Eval should skip.
import { expect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { FakeMachine } from './fake-machine';
import { CLAUDE, agree, sample, tab } from './sample';
import { person, signIn } from './seed';

const AMBER = 'rgb(237, 187, 91)';
const RED = 'rgb(248, 81, 73)';
const BLUE = 'rgb(88, 166, 255)';

async function opened(page: Page, context: BrowserContext, skip: FakeMachine['skip'] = {}) {
  const machine = await FakeMachine.start();
  Object.assign(machine, agree(sample()));
  machine.skip = skip;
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
  await expect(page.locator('.set-list .fab7-group')).toHaveText(['studio', 'You']);
  const rows = page.locator('.set-list-row');
  await expect(rows).toHaveText([/^General/, /^EvalBalanced · /, /^Agent apps■ 2 need you/, /^Accountocto/]);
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
  const turbo = page.locator('label.settings-row', { hasText: 'Turbo' });
  await expect(turbo).toBeVisible();
  await turbo.click();
  await expect.poll(() => machine.of('set').at(-1)).toMatchObject({ scope: 'machine', key: ['turbo'] });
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
  await expect(list.getByRole('button')).toHaveText(['General', 'Eval', 'Agent apps■ 2', 'Account']);
  await expect(list.getByRole('button', { name: 'General' })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: '‹ Back' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('button', { name: /laptop/ }).click();
  await expect(page.locator('.appbar .mark')).toBeVisible();
  await machine.close();
});

test('Advanced settings shows each section\'s expert controls, marks every page, and is kept by the browser', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await settings(page, info, /^Eval/);
  const mark = page.locator('.set-mode');
  await expect(mark).toHaveCount(0);
  await expect(page.getByText('Each reader')).toHaveCount(0);
  if (!desktop(info)) await page.getByRole('button', { name: '‹ Settings' }).click();
  await page.getByLabel('Advanced settings').click({ force: true });
  await expect(mark).toHaveText('ADVANCED');
  await expect(page.locator('.appbar')).toHaveClass(/appbar--advanced/);
  if (!desktop(info)) await page.locator('.set-list').getByRole('button', { name: /^Eval/ }).click();
  await expect(page.locator('.rf-head')).toContainText(['How carefully it reads your work', 'Who reads it', 'Each readerADVANCED', 'While reading, Eval never']);
  await expect(mark).toHaveText('ADVANCED');
  // A reload starts at the machines; Settings is still advanced.
  await page.reload();
  await page.getByRole('button', { name: /studio/ }).click();
  await settings(page, info);
  await expect(mark).toHaveText('ADVANCED');
  await machine.close();
});

test('General names the machine, the system’s name until changed; the section says it', async ({ page, context }, info) => {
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
  const title = page.locator('.settings .fab7-group').first();
  await expect(title).toHaveText(system);
  await expect(page.locator('.settings .fab7-group')).toHaveText([system, 'Agents']);
  await expect(page.locator('.settings-row .settings-text > span:first-child')).toContainText(['Name', 'Start Weft at login', 'Notify me', 'Keep finished sessions', '⚡ Turbo']);

  await field.fill('  Studio  ');
  await field.press('Enter');
  await expect(title).toHaveText('Studio');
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
  await expect(page.locator('.settings-keep')).toContainText('Older ones leave the list');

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
  const title = page.locator('.settings .fab7-group').first();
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
    await expect(title).toHaveText('Elsewhere');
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
    machine.settings = { machine: { turbo: false }, effective: { name, keep_days: 7 } };
  }
  // The studio never answers the change.
  const setting = studio.setting.bind(studio);
  studio.setting = (m) => (m.type === 'set' ? { type: 'ok', req: -1 } : setting(m));
  await signIn(context, person('octo', [{ name: 'studio', address: studio.address }, { name: 'lab', address: lab.address }]));
  await page.goto('/');
  await page.getByRole('button', { name: /studio/ }).click();
  const at = page.getByRole('combobox', { name: 'Machines' });
  const name = page.getByRole('textbox', { name: /^Name/ });
  await settings(page, info, /^General/);
  await expect(name).toHaveValue('Studio');
  await page.locator('label.settings-row', { hasText: 'Start Weft at login' }).click();
  await expect.poll(() => studio.of('set')).toHaveLength(1);
  await expect(page.locator('.settings-saving')).toBeVisible();
  if (!desktop(info)) await page.getByRole('button', { name: '‹ Settings' }).click();
  await at.selectOption({ label: 'lab' });
  if (!desktop(info)) await page.locator('.set-list').getByRole('button', { name: /^General/ }).click();
  await expect(name).toHaveValue('Lab');
  await expect(page.locator('.settings-saving')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /^Start Weft at login/ })).not.toBeChecked();
  expect(lab.of('set')).toEqual([]);
  await studio.close();
  await lab.close();
});

test('Eval is how carefully it reads, who reads it and what it never does; a line is removed on the machine', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await settings(page, info, /^Eval/);
  const care = page.getByRole('radiogroup', { name: 'How carefully it reads your work' });
  await expect(care.getByRole('radio')).toHaveText([/^Quick/, /^Balanced/, /^Thorough/]);
  await expect(care.getByRole('radio', { name: /^Balanced/ })).toHaveAttribute('aria-checked', 'true');
  await care.getByRole('radio', { name: /^Thorough/ }).click();
  await expect.poll(() => machine.of('set').filter((m) => JSON.stringify(m.key).includes('effort')).map((m) => m.value)).toEqual(['high', 'high']);
  await expect(page.getByText('Read by', { exact: true })).toBeVisible();
  const never = page.locator('.rf-deny');
  await expect(never).toContainText(['Push to any remote.built in']);
  await expect(page.getByRole('button', { name: '+ Add' })).toBeVisible();
  await never.getByRole('button', { name: 'Remove' }).click();
  await expect.poll(() => machine.of('set').at(-1)).toEqual(expect.objectContaining({ scope: 'machine', key: ['ringframe', 'eval', 'deny'], value: [] }));
  await machine.close();
});

test('nothing is added to what Eval never does while its own list is not known', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  machine.never = null;
  await settings(page, info, /^Eval/);
  await expect(page.getByText('RingFrame could not read its rules')).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Add' })).toHaveCount(0);
  await machine.close();
});

test('Agent apps says how each stands and what to do; never who sends', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await settings(page, info, /^Agent apps/);
  const apps = page.locator('.set-app');
  await expect(apps).toHaveCount(4);
  await expect(apps.filter({ hasText: 'Claude Code' }).locator('.set-chip')).toHaveText('Needs an update');
  await expect(apps.filter({ hasText: 'Claude Code' })).toContainText('Update it on your machine.');
  await expect(apps.filter({ hasText: 'Codex' }).locator('.set-chip')).toHaveText('Signed out');
  await expect(apps.filter({ hasText: 'Antigravity' }).locator('.set-chip')).toHaveText('Ready');
  await expect(page.getByText(/you send|Weft sends/)).toHaveCount(0);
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
    ['Sign out', 'Sign out of Weft here?', 'You sign out on this device. It stays allowed on your machines, so signing in again opens them.', BLUE],
    ['Forget this device', 'Forget this device?', 'This device drops its name, its tokens and its notifications.', AMBER],
  ];
  const detail: [string, string, string, string][] = [
    ['Sign out everywhere', 'Sign out everywhere?', 'Every phone and browser signed in as octo signs out. Each stays allowed on your machines.', BLUE],
    ['Delete my account', 'Delete your account?', "Your account, its sign-ins and its machines leave Weft's service, on every device.", RED],
  ];
  const each = async (asks: [string, string, string, string][]) => {
    for (const [act, question, what, colour] of asks) {
      await page.getByRole('button', { name: act, exact: true }).click();
      const sure = page.getByRole('dialog', { name: question });
      await expect(sure).toContainText(what);
      await expect(sure.getByRole('button')).toHaveText(['Cancel', 'Proceed']);
      expect(await sure.getByRole('button', { name: 'Proceed' }).evaluate((el) => getComputedStyle(el).color)).toBe(colour);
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

const OUTPUT = { kind: 'untracked_bulk', path: 'output/', files: 329, bytes: 4_000_000, commits: 0, kinds_of_files: [['png', 329]], fix: { file: '.gitignore', line: '/output/' } };
const EVIDENCE = {
  kind: 'data_bulk', path: 'research/papers/to-err-is-agentic/evidence/', files: 13708, bytes: 52_000_000, commits: 0, kinds_of_files: [['json', 13708]],
  fix: { file: '.gitattributes', line: 'research/papers/*/evidence/** linguist-generated=true' },
};
/** A path no screen is as wide as, and its line. */
const DEEP = `${'very-long-folder-name/'.repeat(8)}generated-output-of-a-run/`;
const LONG = { kind: 'committed_media', path: DEEP, files: 1200, bytes: 9_000_000, commits: 0, kinds_of_files: [['png', 1200]], fix: { file: '.gitattributes', line: `${DEEP}** linguist-generated=true` } };

/** Nothing on the page is wider than the window. */
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test('a project\'s settings list the files an Eval should skip; a line taken goes, Check again asks the machine, and nothing left says so', async ({ page, context }) => {
  const machine = await opened(page, context, { weft: [OUTPUT, EVIDENCE, LONG] });
  machine.onSkip = (m) => [{ type: 'ok', req: m.req, findings: m.type === 'skip_add' ? [EVIDENCE, LONG] : [] }];
  await page.getByRole('button', { name: "weft's settings" }).first().click();
  const section = page.getByRole('region', { name: 'FILES AN EVAL SHOULD SKIP' });
  await expect(section.locator('.skip-head')).toHaveText('FILES AN EVAL SHOULD SKIPCheck again');
  await expect(section.locator('.skip-what')).toHaveText([
    'output/ — 329 files Git does not track',
    'research/papers/to-err-is-agentic/evidence/ — 13,708 data files (json)',
    `${DEEP} — 1,200 images and videos`,
  ]);
  await expect(section.getByRole('button', { name: /^(Add to \.gitignore|Mark as generated)$/ })).toHaveText(['Add to .gitignore', 'Mark as generated', 'Mark as generated']);
  await fits(page);

  await section.getByRole('button', { name: 'Add to .gitignore' }).click();
  await expect.poll(() => machine.of('skip_add')).toEqual([expect.objectContaining({ project: 'weft', file: '.gitignore', line: '/output/' })]);
  await expect(section.locator('.skip-row')).toHaveCount(2);

  // The machine finds otherwise: every device is told.
  machine.send({ type: 'skip', project: 'weft', findings: [EVIDENCE] });
  await expect(section.locator('.skip-row')).toHaveCount(1);

  await section.getByRole('button', { name: 'Check again' }).click();
  await expect.poll(() => machine.of('skip_check')).toEqual([expect.objectContaining({ project: 'weft' })]);
  await expect(section.getByRole('status')).toHaveText('✓Every file to skip is already ignored');
  await expect(section.locator('.skip-row')).toHaveCount(0);
  await fits(page);
  await machine.close();
});
