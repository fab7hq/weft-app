// A session from this device: what is sent, what its agent asks, what could
// not be sent, and what stays when the machine or the session goes.
import { agent, base, button, claudeIs, codexIs, expect, field, inbox, needs, open, permission, plan, row, test, works, type At, waits, codex } from './app';
import { step } from './fake-machine';
import { CLAUDE, CODEX, at, USED } from './sample';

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
  await field(a).pressSequentially('@');
  const files = a.page.getByRole('listbox', { name: 'Files of the project' });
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

test('files go up as they are added, a large picture made smaller, and their message waits for them', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  const chips = a.page.locator('.msg-file');
  // A picture as a phone's camera makes them, made in the page.
  const photo = Buffer.from(await a.page.evaluate(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 3000, height: 4000 });
    c.getContext('2d')!.fillRect(0, 0, 1500, 4000);
    const blob = await new Promise<Blob>((done) => c.toBlob((b) => done(b!), 'image/png'));
    return [...new Uint8Array(await blob.arrayBuffer())];
  }));
  a.machine.cuts = 1;
  const opened = a.page.waitForEvent('filechooser');
  await button(a, 'Add a file').click();
  await (await opened).setFiles([{ name: 'photo.png', mimeType: 'image/png', buffer: photo }, { name: 'login.log', mimeType: 'text/plain', buffer: Buffer.from('words') }]);
  await field(a).fill('The button is red here. Why?');
  await expect(chips).toHaveText(['photo.png', 'login.log']);
  await expect(button(a, 'Send')).toBeEnabled();
  expect(a.machine.places.map((p) => p.name)).toEqual(expect.arrayContaining(['photo.jpg', 'login.log']));
  const jpeg = a.machine.places.find((p) => p.name === 'photo.jpg')!.bytes!;
  const size = await a.page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    return [image.width, image.height];
  }, [...jpeg]);
  expect(size).toEqual([1500, 2000]);

  // Taken off, it does not go; a message that did not go has its files back.
  await button(a, 'Remove login.log').click();
  const refuse = (m: Record<string, unknown>) => ({ type: 'error', req: m.req, code: 'not_running', message: '' });
  a.machine.onText = refuse;
  await button(a, 'Send').click();
  await expect(field(a)).toHaveValue('The button is red here. Why?');
  await expect(chips).toHaveText(['photo.png']);
  a.machine.onText = null as never;
  await button(a, 'Send').click();
  await expect(chips).toHaveCount(0);
  const at = a.machine.places.findIndex((p) => p.name === 'photo.jpg');
  await expect.poll(() => a.machine.of('text').at(-1)).toMatchObject({ text: 'The button is red here. Why?', files: [`/Users/octo/.fab7/weft/files/${at}/photo.jpg`] });

  // Until the conversation has it, it shows with its file, as it was in the field.
  const sent = a.page.locator('.convo-you', { hasText: 'The button is red here. Why?' });
  a.machine.told(CLAUDE, { sending: [{ id: 'm9', text: 'The button is red here. Why?', at: Date.now(), state: 'handed', team: false, files: [`/Users/octo/.fab7/weft/files/${at}/photo.jpg`] }] });
  await expect(sent.locator('.msg-file')).toHaveText('photo.jpg');
  await expect(sent.locator('.msg-file img')).toHaveCount(1);
  a.machine.told(CLAUDE, { sending: [] });

  // It goes with no words too.
  await (async () => {
    const again = a.page.waitForEvent('filechooser');
    await button(a, 'Add a file').click();
    await (await again).setFiles([{ name: 'login.log', mimeType: 'text/plain', buffer: Buffer.from('words') }]);
  })();
  await expect(button(a, 'Send')).toBeEnabled();
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text').at(-1)).toMatchObject({ text: '', files: [expect.stringContaining('login.log')] });
});

test('a file is pasted or dropped; words copied with a picture of them are words, and what does not arrive is said', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  const chips = a.page.locator('.msg-file');
  const give = (on: string, event: 'paste' | 'drop', files: string[], text?: string) => a.page.evaluate(({ on, event, files, text }) => {
    const data = new DataTransfer();
    for (const name of files) data.items.add(new File(['x'], name, { type: name.endsWith('.png') ? 'image/png' : 'text/plain' }));
    if (text) data.setData('text/plain', text);
    const init = { bubbles: true, cancelable: true };
    document.querySelector(on)!.dispatchEvent(event === 'paste' ? new ClipboardEvent('paste', { ...init, clipboardData: data }) : new DragEvent('drop', { ...init, dataTransfer: data }));
  }, { on, event, files, text });
  await give('.message-input', 'paste', ['image.png']);
  await expect(chips).toHaveText(['Screenshot']);
  await give('.message-input', 'paste', ['image.png'], 'words of a document');
  await give('.message-input', 'paste', ['notes.txt'], 'notes.txt');
  await give('.pane-wrap', 'drop', ['a.csv']);
  await expect(chips).toHaveText(['Screenshot', 'notes.txt', 'a.csv']);
  await button(a, 'Remove Screenshot').click();
  await button(a, 'Remove notes.txt').click();
  await button(a, 'Remove a.csv').click();

  // The browser itself tries a dropped connection again.
  a.machine.cuts = 99;
  await field(a).fill('Look');
  await give('.pane-wrap', 'drop', ['b.csv']);
  await expect(button(a, 'Send')).toBeDisabled();
  await expect(a.page.getByText('b.csv: Did not arrive')).toBeVisible();
  await expect(chips).toHaveCount(0);
  await expect(button(a, 'Send')).toBeEnabled();
});

test('the file chosen stays chosen, and a list put away stays away, when the machine answers late', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  const files = a.page.getByRole('listbox', { name: 'Files of the project' });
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

test('a plan is read as it was written, and approved, or told what to change', async ({ begin }) => {
  const a = await begin(claudeIs({ asks: [plan] }, needs('has a plan')));
  a.machine.onSession = (m) => ok(m);
  await agent(a);
  await expect(request(a)).toHaveAccessibleName('claude has a plan for weft');
  await expect(request(a).getByText('Refresh the token after a wake', { exact: true })).toBeVisible();
  await expect(request(a).getByRole('listitem')).toHaveCount(3);
  await expect(a.page.getByText('Has a plan', { exact: true })).toHaveCount(0);
  await expect(request(a).getByRole('radio')).toHaveCount(2);
  await request(a).getByRole('radio', { name: 'Go ahead with it' }).click();
  await request(a).getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'answer', ask: 1, allow: true, for_session: false, picked: [] }]);
  await expect(a.page.locator('.convo-note').filter({ hasText: 'You approved the plan' })).toBeVisible();

  a.machine.told(CLAUDE, { asks: [{ ...plan, id: 2, also: { allowedPrompts: [{ tool: 'Bash', prompt: 'run tests' }] } }] }, needs('has a plan'));
  await expect(request(a).locator('pre')).toContainText('run tests');
  await request(a).getByPlaceholder('Or tell claude what to change').fill('Keep the old timer');
  await request(a).getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => verbs(a)).toHaveLength(2);
  expect(verbs(a)[1]).toEqual({ verb: 'answer', ask: 2, allow: false, for_session: false, picked: [] });
  await expect.poll(() => a.machine.of('text').map((x) => x.text)).toEqual(['Keep the old timer']);
});

test('a question cannot be put away nor written past: its field is off and keeps the draft, and its turn can be stopped', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await field(a).fill('Then push');
  a.machine.told(CLAUDE, { asks: [permission], turn: true }, needs('asks permission'));
  await expect(request(a)).toBeVisible();
  await expect(request(a).getByRole('button')).toHaveText(['Proceed']);
  await expect(field(a)).toBeDisabled();
  await expect(field(a)).toHaveValue('Then push');
  await expect(a.page.locator('.composer')).toContainText('Answer claude first');
  for (const name of ['Steps', 'Add a file']) await expect(button(a, name)).toBeDisabled();
  await button(a, 'The agent works. Stop everything it runs').click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'cancel' }]);
  expect(a.machine.of('text')).toHaveLength(0);
  a.machine.told(CLAUDE, { asks: [], turn: false }, { stands: { mark: 'idle', said: 'ready' } });
  await expect(field(a)).toBeEnabled();
  await expect(field(a)).toHaveValue('Then push');
});

test('an agent that asks keeps no other from a message', async ({ begin }) => {
  const a = await begin(claudeIs({ asks: [permission], turn: true }, needs('asks permission')));
  await codex(a);
  await field(a).fill('Go on');
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text').map((x) => x.text)).toEqual(['Go on']);
});

test('a question is there again when its answer was not taken', async ({ begin }) => {
  const a = await begin(claudeIs({ asks: [permission], turn: true }, needs('asks permission')));
  a.machine.onSession = (x) => [{ type: 'error', req: x.req, code: 'failed' }];
  await agent(a);
  await request(a).getByRole('radio', { name: /once/ }).click();
  await request(a).getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => verbs(a)).toHaveLength(1);
  await expect(request(a)).toBeVisible();
  await expect(request(a).getByRole('radio', { name: /once/ })).toBeChecked();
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

test('what its agent does not have stands in the conversation: sent again only by the person, edited into the field, or deleted once confirmed', async ({ begin }) => {
  const a = await begin(claudeIs({ ...works, inbox: structuredClone(inbox) }));
  a.machine.onSession = (m) => ok(m, (m.verb as { act?: string }).act === 'edit' ? { text: 'Use the colours of this picture', files: ['/Users/octo/.fab7/weft/files/x/shot.png'] } : {});
  await agent(a);
  await a.page.waitForTimeout(500);
  expect(a.machine.of('text')).toHaveLength(0);
  expect(verbs(a)).toEqual([]);
  const mine = (text: string) => a.page.locator('.convo-you', { hasText: text });
  await expect(mine('account page')).toContainText('? Unconfirmed · claude may have it');
  await expect(mine('of this picture')).toContainText('! Not sent · colours.png is gone');
  await mine('account page').getByRole('button', { name: 'Send again' }).click();
  // Delete asks first: Cancel keeps it, Delete takes it out.
  await expect(mine('3 rivals').getByRole('button', { name: 'Send again' })).toBeEnabled();
  await mine('3 rivals').getByRole('button', { name: 'Delete' }).click();
  const sure = a.page.getByRole('dialog', { name: 'Delete this message?' });
  await sure.getByRole('button', { name: 'Cancel' }).click();
  await expect(sure).toHaveCount(0);
  await mine('3 rivals').getByRole('button', { name: 'Delete' }).click();
  await sure.getByRole('button', { name: 'Delete' }).click();
  await expect(sure).toHaveCount(0);
  await mine('of this picture').getByRole('button', { name: 'Edit' }).click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'inbox', id: 'm2', act: 'send' }, { verb: 'inbox', id: 'm3', act: 'delete' }, { verb: 'inbox', id: 'm1', act: 'edit' }]);
  await expect(field(a)).toHaveValue('Use the colours of this picture');
});

test('a message that waits says when it goes, and can be taken back', async ({ begin }) => {
  const a = await begin(claudeIs({ runs: 'terminal', inbox: [structuredClone(waits)] }));
  await agent(a);
  const mine = a.page.locator('.convo-you', { hasText: 'second try' });
  await expect(mine).toContainText('○ Waiting · goes when claude’s terminal closes');
  await expect(mine.getByRole('button', { name: 'Send again' })).toHaveCount(0);
  await expect(mine.getByRole('button', { name: 'Edit' })).toBeEnabled();
  a.machine.told(CLAUDE, { runs: 'ended' }, { stands: { mark: 'ended', said: 'ended' } });
  await expect(mine).toContainText('goes when claude runs again');
});

test('an older Weft is offered no file', async ({ begin }) => {
  const a = await begin(claudeIs(works, {}, (s) => (s.takes = null)));
  await agent(a);
  await field(a).fill('Go on');
  await expect(button(a, 'Send')).toBeEnabled();
  await expect(button(a, 'Add a file')).toBeDisabled();
});

test('a turn is stopped by the running sign, and a message can be written while it runs', async ({ begin }) => {
  const a = await begin(claudeIs(works));
  await agent(a);
  await field(a).fill('And the tests');
  await expect(button(a, 'Send')).toBeEnabled();
  await field(a).fill('');
  await button(a, 'The agent works. Stop everything it runs').click();
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'cancel' }]);
});

test('the model and its effort are the app’s own; a pick goes to its session', async ({ begin }) => {
  const a = await begin(claudeIs(USED));
  await agent(a);
  const model = button(a, 'Model, effort, context and limits');
  await expect(model).toHaveText('Opus 5.5high62%');
  await model.click();
  const list = a.page.locator('.composer').getByRole('listbox');
  await expect(list.getByRole('option')).toHaveText(['Opus 5.5', 'Sonnet 5.5', 'Haiku 5.5', 'Fable 5.2']);
  await a.page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await model.click();
  await list.getByRole('option', { name: 'Haiku 5.5' }).click();
  await expect(list).toHaveCount(0);
  await model.click();
  await expect(a.page.locator('.use')).toHaveText(['This conversation62% full', '5-hour limit59% left · resets 16:00', 'Week80% left · resets Friday', 'Week · Fable100% left · resets Friday']);
  const effort = a.page.getByRole('slider', { name: 'Effort' });
  await expect(effort).toHaveAttribute('aria-valuetext', 'high');
  await effort.focus();
  await a.page.keyboard.press('End');
  const picks = () => verbs(a).filter((v) => v.verb !== 'limits');
  await expect.poll(picks).toEqual([{ verb: 'pick', model: 'haiku-5.5', effort: null }, { verb: 'pick', model: null, effort: 'max' }]);
});

test('limits stand under the models that share them, and a machine that cannot ask again says what it knows', async ({ begin }) => {
  const group = (name: string, more: object) => ({ group: name, minutes: 300, ...more });
  const a = await begin(claudeIs({ limits: [group('Gemini models', { percent: 2 }), group('Claude and GPT models', {})] }));
  a.machine.onSession = (m) => ((m.verb as { verb: string }).verb === 'limits' ? [{ type: 'error', req: m.req, code: 'bad_request', message: 'no such verb' }] : ok(m));
  await agent(a);
  await button(a, 'Model, effort, context and limits').click();
  await expect(a.page.locator('.limits > :not(h4)')).toHaveText(['Gemini models', '5-hour limit98% left', 'Claude and GPT models', '5-hour limitnot known']);
  await expect.poll(() => verbs(a)).toEqual([{ verb: 'limits' }]);
  await expect(a.page.getByText('no such verb')).toHaveCount(0);
});

test('an ended session is read, and Resume brings back its draft, its messages and its conversation', async ({ begin }) => {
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
  await expect(a.page.locator('.msg-state')).toHaveCount(1);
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

test('only what an agent at work said since it was asked is marked as being said', async ({ begin }) => {
  const a = await begin(claudeIs(works, { stands: { mark: 'works', said: 'works' } }));
  await agent(a);
  const marked = a.page.locator('.convo-name', { hasText: '●' });
  a.machine.grow(CLAUDE, [{ id: '90.0', kind: 'agent', at: at(11, 30), text: 'Done.' }]);
  await expect(marked).toHaveCount(1);
  a.machine.grow(CLAUDE, [{ id: '91.0', kind: 'person', at: at(11, 31), text: 'Now the docs' }]);
  await expect(a.page.getByText('Now the docs')).toBeVisible();
  await expect(marked).toHaveCount(0);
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
