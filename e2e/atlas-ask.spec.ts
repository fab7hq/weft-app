// Ask is a sheet with SEND TO: the project's running agents as their tabs,
// then START AN AGENT, a new one of each harness (M4.1–M4.4, D4.1–D4.4).
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { FakeMachine, atlas } from './fake-machine';
import { person, signIn } from './seed';

async function opened(page: Page, context: BrowserContext) {
  const machine = await FakeMachine.start();
  Object.assign(machine, atlas());
  machine.onAct = (m) => [
    { type: 'pending', id: 'pnd_1', agent: m.agent, what: 'Ready to ask codex', why: 'This is the exact prompt codex will receive.', text: String(m.text) },
    { type: 'ok', req: m.req, pending: 'pnd_1' },
  ];
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(page.getByRole('tree', { name: 'Work' })).toBeVisible();
  return machine;
}

test('M4.1 M4.3 D4.1 D4.3: typing, picking codex, Ask sends act ask to codex', async ({ page, context }, info) => {
  const machine = await opened(page, context);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'What do you want done?' });
  await expect(sheet).toBeVisible();
  if (info.project.name === 'desktop') {
    // D4.1: a panel docked in the main column, ready to type.
    await expect(page.getByRole('main').getByRole('dialog', { name: 'What do you want done?' })).toBeVisible();
    await expect(sheet.getByLabel('What do you want done?')).toBeFocused();
  }
  const to = sheet.getByRole('button', { name: /^SEND TO / });
  await expect(to).toHaveAccessibleName('SEND TO weft · claude');
  await sheet.getByLabel('What do you want done?').fill('Read the build number from the environment and show it on /health');
  // The list in the select's place (M4.3, D4.3): the project's running agents, and no other project's,
  // then a new one of each harness it starts.
  await to.click();
  const list = sheet.getByRole('listbox', { name: 'SEND TO' });
  await expect(list.getByRole('option')).toHaveText(['weft · claude', 'weft · codex', 'weft · codex', 'claude', 'codex']);
  await expect(list.getByText('START AN AGENT')).toBeVisible();
  await expect(list.getByRole('option', { selected: true })).toHaveText('weft · claude');
  await list.getByRole('option', { name: 'weft · codex', exact: true }).first().click();
  await expect(list).toHaveCount(0);
  await expect(to).toHaveAccessibleName('SEND TO weft · codex');
  await sheet.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect.poll(() => machine.of('act')).toEqual([
    expect.objectContaining({ act: 'ask', agent: '3f9a1c07b2de-1', text: 'Read the build number from the environment and show it on /health' }),
  ]);
  await expect(sheet).toHaveCount(0);
  await machine.close();
});

test('M4.3 D4.3: SEND TO by keyboard: arrows move, Enter picks, Escape closes the list and not the Ask', async ({ page, context }) => {
  const machine = await opened(page, context);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'What do you want done?' });
  const to = sheet.getByRole('button', { name: /^SEND TO / });
  await to.focus();
  await page.keyboard.press('ArrowDown');
  const list = sheet.getByRole('listbox', { name: 'SEND TO' });
  await expect(list).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await expect(to).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(to).toHaveAccessibleName('SEND TO weft · codex');
  await expect(to).toBeFocused();
  expect(machine.of('act')).toHaveLength(0);
  await machine.close();
});

test('M4.1 D4.1 M11.1: SEND TO starts on an agent of the selected Ask\'s harness; Cancel sends nothing', async ({ page, context }) => {
  const machine = await opened(page, context);
  await page.getByRole('treeitem', { name: 'health endpoint', exact: true }).click();
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'What do you want done?' });
  await expect(sheet.getByRole('button', { name: /^SEND TO / })).toHaveAccessibleName('SEND TO weft · codex');
  await sheet.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  expect(machine.of('act')).toHaveLength(0);
  await machine.close();
});

test('M4.3 D4.3: a new agent under START AN AGENT: Ask sends act ask with the project and the harness to start', async ({ page, context }) => {
  const machine = await opened(page, context);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'What do you want done?' });
  await sheet.getByLabel('What do you want done?').fill('Ship the docs');
  await sheet.getByRole('button', { name: /^SEND TO / }).click();
  await sheet.getByRole('option', { name: 'codex', exact: true }).click();
  await expect(sheet.getByRole('button', { name: /^SEND TO / })).toHaveAccessibleName('SEND TO codex');
  await sheet.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect.poll(() => machine.of('act')).toEqual([
    expect.objectContaining({ act: 'ask', project: 'weft', start: 'codex', text: 'Ship the docs' }),
  ]);
  expect(machine.of('act')[0].agent).toBeUndefined();
  await machine.close();
});

test('D4.1: with a keyboard, Enter asks and Shift+Enter adds a line', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop', 'a keyboard; on a touch screen Enter adds a line');
  const machine = await opened(page, context);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const box = page.getByRole('dialog', { name: 'What do you want done?' }).getByLabel('What do you want done?');
  await box.click();
  await box.pressSequentially('Fix the login');
  await box.press('Shift+Enter');
  await box.pressSequentially('then run its tests');
  await expect(box).toHaveValue('Fix the login\nthen run its tests');
  expect(machine.of('act')).toHaveLength(0);
  await box.press('Enter');
  await expect.poll(() => machine.of('act')).toEqual([expect.objectContaining({ act: 'ask', text: 'Fix the login\nthen run its tests' })]);
  await machine.close();
});

test('M4.1 D4.1: a sheet the machine will not draft says why in one line, and Ask still asks', async ({ page, context }) => {
  const machine = await opened(page, context);
  machine.sheetRefused = { claude: 'claude has no RingFrame plugin.' };
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'What do you want done?' });
  const warning = sheet.locator('.ask-hint');
  await expect(warning).toHaveText('This agent may not take an Ask: claude has no RingFrame plugin.');
  await expect(sheet.getByRole('button', { name: 'Ask', exact: true })).not.toHaveClass(/tree-act--waiting/);
  // Another SEND TO: the line goes; back to claude, the machine refuses again and says so.
  const to = sheet.getByRole('button', { name: /^SEND TO / });
  await to.click();
  await sheet.getByRole('option', { name: 'weft · codex', exact: true }).first().click();
  await expect(warning).toHaveCount(0);
  await to.click();
  await sheet.getByRole('option', { name: 'weft · claude', exact: true }).click();
  await expect(warning).toHaveText('This agent may not take an Ask: claude has no RingFrame plugin.');
  await sheet.getByLabel('What do you want done?').fill('Fix the login');
  await sheet.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect.poll(() => machine.of('act')).toEqual([expect.objectContaining({ act: 'ask', agent: '3f9a1c07b2de-0', text: 'Fix the login' })]);
  await machine.close();
});

test('M7.1 D7.1: an agent whose harness has no plugin still opens the Ask, which says where to set it up, before the machine\'s refusal', async ({ page, context }) => {
  const machine = await opened(page, context);
  machine.sheetRefused = { claude: 'claude has no RingFrame plugin.' };
  const tree = atlas().tree;
  tree[0].ask = { key: 'why.not_set_up', harness: 'claude' };
  tree[0].agents.rows.filter((r) => r.harness === 'claude').forEach((r) => (r.ask = { key: 'why.not_set_up', harness: 'claude' }));
  machine.send({ type: 'tree', tree });
  await page.getByRole('treeitem', { name: 'claude · fix login', exact: true }).click();
  await page.locator('.tree-acts').getByRole('button', { name: 'Ask', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'What do you want done?' });
  await expect(sheet.getByRole('button', { name: /^SEND TO / })).toHaveAccessibleName('SEND TO weft · claude');
  // One warning: Weft's own reading of the harness, not RingFrame's reason as well. The
  // sheet is read for the agent it goes to: the plans of the folder it works in.
  await expect.poll(() => machine.of('settings').filter((m) => m.what === 'ask' && m.agent === '3f9a1c07b2de-0').length).toBeGreaterThan(0);
  await expect(sheet.locator('.ask-hint')).toHaveText(['claude is not set up for RingFrame. Set it up on studio, in Settings › Agent apps.']);
  await sheet.getByLabel('What do you want done?').fill('Fix the login');
  await sheet.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect.poll(() => machine.of('act')).toEqual([expect.objectContaining({ act: 'ask', agent: '3f9a1c07b2de-0', text: 'Fix the login' })]);
  await machine.close();
});
