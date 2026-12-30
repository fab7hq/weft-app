// The ring: a step picked for one message, what is sent with it, how it reads
// in the conversation, and its rules and commands in Settings.
import { agent, base, button, expect, field, inbox, claudeIs, open, test, type At } from './app';
import { CLAUDE, at } from './sample';

const key = (a: At) => a.page.locator('.ring-key');
const part = (a: At, name: string) => a.page.getByRole('menuitemradio', { name });
const said = (a: At) => a.page.locator('.ring-said');
const ring = (a: At) => a.page.locator('.ring');

test('a step goes with one message, and the field is as it was', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await key(a).click();
  await part(a, 'Review').click();
  await part(a, 'Plan').click();
  // The ring stays for another look, with the name of the one picked in it.
  await expect(ring(a).locator('text')).toHaveText('Plan');
  await expect(part(a, 'Plan')).toHaveAttribute('aria-checked', 'true');
  await field(a).fill('Move the parser');
  await expect(ring(a)).toHaveCount(0);
  await expect(said(a)).toHaveText('Plan');
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text').at(-1)).toMatchObject({ agent: CLAUDE, text: 'Move the parser', step: 'plan' });
  await expect(said(a)).toHaveCount(0);
  await field(a).fill('And one more');
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text').at(-1)?.text).toBe('And one more');
  expect(a.machine.of('text').at(-1)).not.toHaveProperty('step');
});

test('a second press takes the step off, a press elsewhere keeps it, and Escape leaves with none', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await key(a).click();
  await part(a, 'Plan').click();
  await part(a, 'Plan').click();
  await expect(said(a)).toHaveCount(0);
  await part(a, 'Implement').click();
  await a.page.locator('.convo').click({ position: { x: 300, y: 5 } });
  await expect(ring(a)).toHaveCount(0);
  await expect(said(a)).toHaveText('Implement');
  await key(a).click();
  await a.page.keyboard.press('Escape');
  await expect(ring(a)).toHaveCount(0);
  await expect(said(a)).toHaveCount(0);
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
  if (!a.wide) await agent(a);
  await expect(field(a)).toHaveValue('Build it');
  await expect(said(a)).toHaveText('Implement');
});

test('a message edited out of the inbox has its step again', async ({ begin }) => {
  const a = await begin(claudeIs({ inbox }));
  a.machine.onSession = (m) => [{ type: 'ok', req: m.req, answer: { text: 'Build it', step: 'implement' } }];
  await agent(a);
  await a.page.locator('.bell.inbox').click();
  await button(a, 'Back to the message field').click();
  if (!a.wide) await a.page.getByRole('button', { name: /^‹/ }).first().click();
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
