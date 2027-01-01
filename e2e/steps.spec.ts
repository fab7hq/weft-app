// The ring: a step picked for one message, what is sent with it, how it reads
// in the conversation, and its rules and commands in Settings.
import { agent, base, button, expect, field, inbox, claudeIs, open, row, test, type At } from './app';
import { CLAUDE, at } from './sample';

const key = (a: At) => a.page.locator('.ring-key');
const part = (a: At, name: string) => a.page.getByRole('menuitem', { name });
const said = (a: At) => a.page.locator('.step-on');
const ring = (a: At) => a.page.locator('.ring');

test('a step goes with one message, and the field is as it was', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await key(a).click();
  await part(a, 'Plan').click();
  // One press picks: the step has the ring's place.
  await expect(ring(a)).toHaveCount(0);
  await expect(key(a)).toHaveCount(0);
  await expect(said(a)).toHaveText('Plan');
  await field(a).fill('Move the parser');
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text').at(-1)).toMatchObject({ agent: CLAUDE, text: 'Move the parser', step: 'plan' });
  await expect(said(a)).toHaveCount(0);
  await field(a).fill('And one more');
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text').at(-1)?.text).toBe('And one more');
  expect(a.machine.of('text').at(-1)).not.toHaveProperty('step');
});

test('the keyboard picks a step: into the ring, along it, and Enter', async ({ begin, isMobile }) => {
  test.skip(isMobile, 'a phone has no such keys');
  const a = await begin();
  await agent(a);
  await key(a).focus();
  await a.page.keyboard.press('Enter');
  await a.page.keyboard.press('ArrowDown');
  await a.page.keyboard.press('ArrowDown');
  await expect(part(a, 'Plan')).toBeFocused();
  await a.page.keyboard.press('Enter');
  await expect(said(a)).toHaveText('Plan');
});

test('a press on the step, or Escape in the field, takes it off and keeps the words', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await field(a).fill('Move the parser');
  const off = [() => button(a, 'Plan: take it off').click(), () => field(a).press('Escape')];
  for (const leave of off) {
    await key(a).click();
    await part(a, 'Plan').click();
    await expect(said(a)).toHaveText('Plan');
    await leave();
    await expect(said(a)).toHaveCount(0);
    await expect(key(a)).toBeVisible();
    await expect(field(a)).toHaveValue('Move the parser');
  }
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text').at(-1)?.text).toBe('Move the parser');
  expect(a.machine.of('text').at(-1)).not.toHaveProperty('step');
});

test('the ring closes with none by a press elsewhere, by Escape and by typing', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  const away = [
    () => a.page.locator('.convo').click({ position: { x: 300, y: 5 } }),
    () => a.page.keyboard.press('Escape'),
    () => field(a).fill('Move'),
  ];
  for (const leave of away) {
    await key(a).click();
    await expect(ring(a)).toBeVisible();
    await leave();
    await expect(ring(a)).toHaveCount(0);
    await expect(said(a)).toHaveCount(0);
  }
});

test('a message that did not go comes back with its step, and the step stays when the page is opened again', async ({ begin }) => {
  const a = await begin();
  a.machine.onText = (m) => ({ type: 'error', req: m.req, code: 'refused', message: '/goal takes 4000 characters, and this has 4100' });
  await agent(a);
  await key(a).click();
  await part(a, 'Implement').click();
  await field(a).fill('Build it');
  await button(a, 'Send').click();
  await expect(a.page.getByRole('alert')).toBeVisible();
  await expect(field(a)).toHaveValue('Build it');
  await expect(said(a)).toHaveText('Implement');
  await a.page.reload();
  // A phone opens again at its projects.
  if (!a.wide) await row(a, 'fix login · claude').click();
  await expect(field(a)).toHaveValue('Build it');
  await expect(said(a)).toHaveText('Implement');
});

test('a message taken back to be edited has its step again', async ({ begin }) => {
  const a = await begin(claudeIs({ inbox }));
  a.machine.onSession = (m) => [{ type: 'ok', req: m.req, answer: { text: 'Build it', step: 'implement' } }];
  await agent(a);
  await button(a, 'Edit').click();
  await expect(field(a)).toHaveValue('Build it');
  await expect(said(a)).toHaveText('Implement');
});

test('the conversation has the words, and opens to all that was sent', async ({ begin }) => {
  const sent = { step: 'review' as const, command: '/code-review', rules: ['Change no file.', 'Leave out style.'] };
  const a = await begin(base((s) => {
    s.conversations[CLAUDE].push({ id: '90.0', kind: 'person', at: at(11, 31), text: 'Look at the login', sent });
  }));
  await agent(a);
  const mine = a.page.locator('.convo-you').last();
  await expect(mine.locator('.convo-who')).toContainText('Review');
  await expect(mine.locator('.convo-text')).toHaveText('Look at the login');
  await mine.getByRole('button', { name: '▸ 2 rules' }).click();
  await expect(mine.locator('pre')).toHaveText('/code-review Look at the login\n\nChange no file.\nLeave out style.');
  // On its way it reads the same.
  a.machine.told(CLAUDE, { sending: [{ id: 'm9', text: 'And the tests', at: at(11, 32), state: 'handed', team: false, sent }] });
  await expect(mine.locator('.convo-who')).toContainText('Review');
  await expect(mine).toContainText('sending');
});

test('Settings changes a rule and one app\'s command, shows what goes, and resets', async ({ begin }) => {
  const a = await begin();
  await open(a);
  await button(a, 'Menu').click();
  if (a.wide) await a.page.getByRole('menu').getByRole('button', { name: 'Settings…' }).click();
  await button(a, /^Steps/).click();
  const [gets, last] = [a.page.locator('.set-gets'), () => a.machine.of('set').at(-1)];
  await a.page.getByRole('tab', { name: 'Brainstorm' }).click();
  await expect(gets).toHaveText('your message\n\nChange no file.\nAsk me first where a wrong guess would be costly.\nLook for what would prove you wrong, and say what you found.');
  await a.page.getByRole('checkbox', { name: 'Change no file.' }).click();
  await expect(gets).not.toContainText('Change no file.');
  expect(last()).toMatchObject({ scope: 'machine', key: ['steps', 'brainstorm', 'rules'] });

  await button(a, '+ Add').click();
  await a.page.getByRole('textbox', { name: 'Rule', exact: true }).fill('Two at most.');
  await expect(gets).toContainText('Two at most.');
  await a.page.keyboard.press('Enter');
  await expect(a.page.locator('.set-rule .set-label')).toHaveCount(4);
  await a.page.locator('.set-rule').nth(3).getByRole('button', { name: 'Edit' }).click();
  await a.page.getByRole('textbox', { name: 'Rule', exact: true }).fill('');
  await a.page.keyboard.press('Enter');
  await expect(a.page.locator('.set-rule .set-label')).toHaveCount(3);

  await a.page.getByRole('combobox', { name: 'Agent apps' }).selectOption('codex');
  await a.page.getByRole('textbox', { name: 'Command' }).fill('/deep');
  await expect(gets).toContainText('/deep your message');
  await a.page.keyboard.press('Enter');
  await expect.poll(last).toMatchObject({ key: ['steps', 'brainstorm', 'commands', 'codex'], value: '/deep' });
  await expect(a.page.locator('.set-only')).toHaveText('Codex takes /plan, /goal, /review here. It reads anything else as words.');
  await button(a, 'Reset').click();
  await expect.poll(last).toMatchObject({ key: ['steps', 'brainstorm'], value: null });
  await expect(gets).toContainText('your message');
  await expect(gets).not.toContainText('/deep');
  await expect(button(a, 'Reset')).toHaveCount(0);
});
