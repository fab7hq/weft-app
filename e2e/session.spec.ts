// A session from this device: what is sent, what its agent asks, what could
// not be sent, and what stays when the machine or the session goes.
import { agent, base, button, claudeIs, codexIs, expect, field, inbox, needs, open, permission, row, test, works, type At } from './app';
import { step } from './fake-machine';
import { CLAUDE, CODEX, at } from './sample';

const verbs = (a: At) => a.machine.of('session').map((m) => m.verb as Record<string, unknown>);
const ok = (m: Record<string, unknown>, answer: unknown = {}) => [{ type: 'ok', req: m.req, answer }];
const request = (a: At) => a.page.locator('.req');

test('a message goes once, exactly as it is written, and the field is free', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await field(a).fill('  Now show it on the account page\n/plan stays as typed ');
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text')).toEqual([expect.objectContaining({ agent: CLAUDE, text: '  Now show it on the account page\n/plan stays as typed ' })]);
  await expect(field(a)).toHaveValue('');
  // On its way until its app has it, then one of the conversation.
  a.machine.told(CLAUDE, { sending: [{ id: 'm9', text: 'Now show it on the account page', at: at(11, 31), state: 'handed', team: false }] });
  await expect(a.page.locator('.convo-you').last()).toContainText('sending');
  a.machine.told(CLAUDE, { sending: [] });
  a.machine.grow(CLAUDE, [{ id: '9.0', kind: 'person', at: at(11, 31), text: 'Now show it on the account page' }]);
  await expect(a.page.getByText('Now show it on the account page')).toHaveCount(1);
});

test('Enter sends with a keyboard and adds a line on a touch screen', async ({ begin, isMobile }) => {
  const a = await begin();
  await agent(a);
  await field(a).fill('one');
  await field(a).press('Shift+Enter');
  await field(a).press('Enter');
  if (isMobile) {
    await expect(field(a)).toHaveValue('one\n\n');
    expect(a.machine.of('text')).toHaveLength(0);
  } else await expect.poll(() => a.machine.of('text').at(-1)?.text).toBe('one\n');
});

test('a message the machine did not take comes back to the field, with why', async ({ begin }) => {
  const a = await begin();
  a.machine.onText = (m) => ({ type: 'error', req: m.req, code: 'no_agent', message: 'there is no agent here' });
  await agent(a);
  await field(a).fill('Keep these words');
  await button(a, 'Send').click();
  await expect(a.page.getByRole('alert')).toBeVisible();
  await expect(field(a)).toHaveValue('Keep these words');
});

test('each agent keeps its own draft', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await field(a).fill('for claude');
  const to = async (name: string) => {
    if (!a.wide) await a.page.getByRole('button', { name: '‹ weft' }).click();
    await row(a, name).click();
  };
  await to('health endpoint · codex');
  await expect(field(a)).toHaveValue('');
  await field(a).fill('for codex');
  await to('fix login · claude');
  await expect(field(a)).toHaveValue('for claude');
});

test('a file of the project is found by name and named in the message', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await field(a).fill('Look at ');
  await button(a, 'Add a file').click();
  const files = a.page.getByRole('listbox', { name: 'Add a file' });
  await expect(files.getByRole('option')).toHaveCount(4);
  await field(a).pressSequentially('login');
  await expect(files.getByRole('option')).toHaveCount(2);
  await field(a).press('ArrowDown');
  await expect(files.getByRole('option', { selected: true })).toHaveAccessibleName('web/login.css');
  await field(a).press('Enter');
  await expect(field(a)).toHaveValue('Look at @web/login.css ');
  await expect(files).toHaveCount(0);
  expect(a.machine.of('text')).toHaveLength(0);
});

test('the file chosen stays chosen, and a list put away stays away, when the machine answers late', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  const files = a.page.getByRole('listbox', { name: 'Add a file' });
  const held: Record<string, unknown>[] = [];
  a.machine.onRead = (m) => (m.what === 'files' && m.q === 'login' ? (held.push(m), { type: 'held' }) : null);
  const answerLate = async () => {
    await expect.poll(() => held.length).toBe(1);
    a.machine.send(a.machine.read(held.pop()!));
    await a.page.waitForTimeout(200);
  };
  await field(a).fill('Look at @logi');
  await expect(files.getByRole('option')).toHaveCount(2);
  await field(a).press('n');
  await field(a).press('ArrowDown');
  await answerLate();
  await expect(files.getByRole('option', { selected: true })).toHaveAccessibleName('web/login.css');

  await field(a).press('Backspace');
  await expect(files.getByRole('option', { selected: true })).toHaveAccessibleName('src/login.rs');
  await field(a).press('n');
  await field(a).press('Escape');
  await answerLate();
  await expect(files).toHaveCount(0);
});

test('a permission: choosing sends nothing, Proceed answers it once, as it was chosen', async ({ begin }) => {
  const a = await begin(claudeIs({ asks: [permission] }, needs('asks permission')));
  a.machine.onSession = (m) => ok(m);
  await agent(a);
  await expect(request(a)).toHaveAccessibleName('claude asks to run this in weft');
  const proceed = request(a).getByRole('button', { name: 'Proceed' });
  await expect(proceed).toBeDisabled();
  await request(a).getByRole('radio', { name: /for this session/ }).click();
  expect(verbs(a)).toEqual([]);
  await proceed.click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'answer', ask: 1, allow: true, for_session: true, picked: [] }]);
  await expect(request(a)).toHaveCount(0);
});

test('Close answers nothing: the agent still waits, and the bell brings it back', async ({ begin }) => {
  const a = await begin(claudeIs({ asks: [permission] }, { ...needs('asks permission'), asks_for: 'asks to run cargo publish' }));
  await agent(a);
  await request(a).getByRole('button', { name: 'Close' }).click();
  await expect(request(a)).toHaveCount(0);
  expect(verbs(a)).toEqual([]);
  if (!a.wide) await a.page.getByRole('button', { name: '‹ weft' }).click();
  await button(a, /^Notifications/).click();
  await a.page.getByRole('button', { name: /cargo publish/ }).first().click();
  await expect(request(a)).toBeVisible();
});

test('what to do instead is a no with the words after it', async ({ begin }) => {
  const a = await begin(claudeIs({ asks: [permission] }, needs('asks permission')));
  a.machine.onSession = (m) => ok(m);
  await agent(a);
  await request(a).getByRole('textbox').fill('Run the tests first');
  await request(a).getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => verbs(a)).toEqual([expect.objectContaining({ verb: 'answer', ask: 1, allow: false })]);
  await expect.poll(() => a.machine.of('text').map((m) => m.text)).toEqual(['Run the tests first']);
});

for (const readable of [true, false]) {
  test(`a request being answered keeps the keyboard as its conversation comes${readable ? '' : ', unreadable'}`, async ({ begin }) => {
    const a = await begin(claudeIs({ asks: [permission] }, needs('asks permission')));
    if (!readable) delete a.machine.conversations[CLAUDE];
    const held: Record<string, unknown>[] = [];
    a.machine.onRead = (m) => (m.what === 'conversation' ? (held.push(m), m) : null);
    await agent(a);
    const own = request(a).getByRole('textbox');
    await own.pressSequentially('Run the');
    await expect.poll(() => held.length).toBeGreaterThan(0);
    for (const m of held) for (const out of a.machine.conversation(m)) a.machine.send(out);
    await expect(a.page.locator('.convo .coming, .convo [aria-busy]')).toHaveCount(0);
    await a.page.waitForTimeout(100);
    await a.page.keyboard.type(' tests');
    await expect(own).toHaveValue('Run the tests');
  });
}

test('a question answered on the machine first is gone here too', async ({ begin }) => {
  const ask = { id: 4, child: null, questions: [{ text: 'what should a failed refresh do?', many: false, options: [{ label: 'Try once more', about: '' }, { label: 'Sign out at once', about: '' }] }] };
  const a = await begin(claudeIs({ asks: [ask] }, needs('asks permission')));
  await agent(a);
  await request(a).getByRole('radio', { name: 'Try once more' }).click();
  a.machine.told(CLAUDE, { asks: [], turn: true }, { stands: { mark: 'works', said: 'running' } });
  await expect(request(a)).toHaveCount(0);
  expect(verbs(a)).toEqual([]);
});

test('trust is asked on the machine: Proceed reads its answer again, and nothing here grants it', async ({ begin }) => {
  const a = await begin(claudeIs({ runs: 'untrusted', turn: null }, needs('asks to trust the folder')));
  await agent(a);
  await expect(request(a)).toContainText('in its terminal on your machine');
  await expect(request(a).getByRole('radio')).toHaveCount(0);
  await request(a).getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'resume' }]);
});

test('the inbox: a message is sent again only when the person says so, edited into the field, or deleted once confirmed', async ({ begin }) => {
  const a = await begin(claudeIs({ ...works, inbox: structuredClone(inbox) }));
  a.machine.onSession = (m) => ok(m, (m.verb as { act?: string }).act === 'edit' ? { text: 'Now run the login tests' } : {});
  await agent(a);
  await a.page.waitForTimeout(500);
  expect(a.machine.of('text')).toHaveLength(0);
  expect(verbs(a)).toEqual([]);
  await button(a, 'Inbox 3').click();
  const mail = (text: string) => a.page.locator('.mail', { hasText: text });
  await expect(mail('Linux steps')).toContainText('Unconfirmed');
  await mail('Linux steps').getByRole('button', { name: 'Send again' }).click();
  // Delete asks first: Cancel keeps it, Delete takes it out.
  await mail('3 rivals').getByRole('button', { name: 'Delete' }).click();
  const sure = a.page.getByRole('dialog', { name: 'Delete this message?' });
  await sure.getByRole('button', { name: 'Cancel' }).click();
  await expect(sure).toHaveCount(0);
  await mail('3 rivals').getByRole('button', { name: 'Delete' }).click();
  await sure.getByRole('button', { name: 'Delete' }).click();
  await expect(sure).toHaveCount(0);
  await mail('login tests').getByRole('button', { name: 'Back to the message field' }).click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'inbox', id: 'm2', act: 'send' }, { verb: 'inbox', id: 'm3', act: 'delete' }, { verb: 'inbox', id: 'm1', act: 'edit' }]);
  if (!a.wide) await a.page.getByRole('button', { name: '‹ fix login' }).click();
  await expect(field(a)).toHaveValue('Now run the login tests');
});

test('a turn is stopped by the running sign, and a message can be written while it runs', async ({ begin }) => {
  const a = await begin(claudeIs(works));
  await agent(a);
  await field(a).fill('And the tests');
  await expect(button(a, 'Send')).toBeEnabled();
  await field(a).fill('');
  await button(a, 'The agent works. Stop this turn').click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'cancel' }]);
});

test('the model and its effort are the app’s own lists; a pick goes to its session', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await button(a, 'Model').click();
  const list = a.page.locator('.composer').getByRole('listbox');
  await expect(list.getByRole('option')).toHaveText(['Opus 5.5', 'Sonnet 5.5', 'Haiku 5.5', 'Fable 5.2']);
  await a.page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await button(a, 'Model').click();
  await list.getByRole('option', { name: 'Haiku 5.5' }).click();
  await button(a, 'Effort').click();
  await list.getByRole('option', { name: 'max' }).click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'pick', model: 'haiku-5.5', effort: null }, { verb: 'pick', model: null, effort: 'max' }]);
});

test('an ended session is read, and Resume brings back its draft, its inbox and its conversation', async ({ begin }) => {
  const a = await begin(claudeIs({ inbox: [structuredClone(inbox[0])] }));
  await agent(a);
  await field(a).fill('half a thought');
  a.machine.told(CLAUDE, { runs: 'ended' }, { stands: { mark: 'ended', said: 'ended' } });
  await expect(a.page.locator('.message-input')).toHaveCount(0);
  await expect(a.page.locator('.evline')).toHaveCount(0);
  await expect(a.page.getByText('Refresh the token before it expires, not after')).toBeVisible();
  await button(a, 'Resume').click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'resume' }]);
  a.machine.told(CLAUDE, { runs: 'headless' }, { stands: { mark: 'idle', said: 'idle' } });
  await expect(field(a)).toHaveValue('half a thought');
  await expect(button(a, 'Inbox 1')).toBeVisible();
});

test('the machine goes and comes back: the draft stays, nothing can be sent meanwhile, and nothing is sent by itself', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await field(a).fill('Now show it on the account page');
  a.machine.down = true;
  a.machine.drop();
  await expect(a.page.getByText('Last heard from')).toBeVisible();
  await expect(button(a, 'Send')).toBeDisabled();
  await expect(field(a)).toHaveValue('Now show it on the account page');
  a.machine.down = false;
  await expect(button(a, 'Send')).toBeEnabled({ timeout: 15_000 });
  await expect(field(a)).toHaveValue('Now show it on the account page');
  expect(a.machine.of('text')).toHaveLength(0);
});

test('a turn whose outcome is not known says so, and is never said to be done', async ({ begin }) => {
  const a = await begin(codexIs({ turn: null }));
  await open(a);
  await expect(row(a, 'health endpoint · codex')).toContainText('unknown');
});

test('its conversation follows what its app adds, while the agent’s own steps stay folded', async ({ begin }) => {
  const a = await begin(base((s) => void (s.conversations[CODEX] = [{ id: '0.0', kind: 'person', at: at(11, 20), text: 'Run the health checks' }])));
  await agent(a, 'health endpoint · codex');
  a.machine.grow(CODEX, step('1.0', 'Bash', 'cargo test health', at(11, 21), null));
  await a.page.getByRole('button', { name: /1 tool step/ }).click();
  await expect(a.page.locator('.convo-step')).toContainText('running');
  a.machine.grow(CODEX, [{ id: '1.0.o', kind: 'outcome', at: at(11, 22), call: '1.0', failed: true }]);
  await expect(a.page.locator('.convo-step')).toHaveAttribute('data-state', 'failed');
});

test('one line under its messages says what its turn does, and a request names what it would run', async ({ begin }) => {
  const a = await begin(claudeIs({ ...works, doing: { kind: 'tool', tool: 'Bash', arg: 'cargo test -p login', since: at(11, 24) } }, { stands: { mark: 'works', said: 'running Bash' } }));
  await agent(a);
  const now = a.page.locator('.convo-now');
  await expect(now).toHaveText(/^●Running Bashcargo test -p login\d+ s$/);
  a.machine.told(CLAUDE, { ...works, doing: { kind: 'thinking', since: at(11, 24) } });
  await expect(now).toContainText('Thinking');
  a.machine.told(CLAUDE, { ...works, doing: { kind: 'writing', since: at(11, 24) } });
  await expect(now).toHaveText('●Writing');
  a.machine.told(CLAUDE, { ...works, doing: null });
  await expect(now).toHaveText('●Working');
  a.machine.told(CLAUDE, { ...works, asks: [permission] }, needs('asks permission'));
  await expect(now).toHaveText('■Asks to run Bashcargo publish --dry-run');
  await expect(request(a)).toBeVisible();
  a.machine.told(CLAUDE, { turn: false, asks: [], doing: null }, { stands: { mark: 'idle', said: 'ready' } });
  await expect(now).toHaveCount(0);
});
