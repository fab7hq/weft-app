// A message spoken into this phone or browser, and Settings' Voice: what
// reads it, its languages and its service.
import { agent, button, expect, field, hears, open, row, test, type At } from './app';
import { voice } from './fake-machine';
import { CLAUDE } from './sample';

async function speaks(a: At, allowed = true): Promise<void> {
  a.machine.voice = voice('en-ru-uk');
  await hears(a.page, allowed);
  await agent(a);
}
const wave = (a: At) => button(a, 'Stop listening');
const spoken = (a: At) => a.page.locator('.message-input--spoken');
const acts = (a: At, act: string) => a.machine.of('voice').filter((m) => m.act === act);
const heard = (a: At, listening: number, text: string, more: Record<string, unknown> = {}) => a.machine.send({ type: 'heard', listening, text, open: '', done: false, fault: null, ...more });

async function settings(a: At): Promise<void> {
  await open(a);
  await button(a, 'Menu').click();
  if (a.wide) await a.page.getByRole('menu').getByRole('button', { name: 'Settings…' }).click();
  await button(a, /^Voice/).click();
}

test('what is said stands in the field as it is read, is sent as sound, and goes only once all of it is read', async ({ begin }) => {
  const a = await begin();
  await speaks(a);
  await field(a).fill('First look, then');
  await button(a, 'Speak').click();
  await expect(wave(a)).toBeVisible();
  await expect(button(a, 'Send')).toBeDisabled();
  await expect.poll(() => acts(a, 'sound').length).toBeGreaterThan(3);
  expect(acts(a, 'listen')).toMatchObject([{ agent: CLAUDE }]);
  // Sixteen thousand samples a second, of two bytes: about a tenth of a second each.
  const sizes = acts(a, 'sound').map((m) => Buffer.from(String(m.sound), 'base64').length);
  expect(Math.max(...sizes)).toBeLessThan(4_000);
  expect(sizes.at(-1)).toBeGreaterThan(3_000);

  heard(a, 1, 'now show it', { open: 'on the page' });
  await expect(spoken(a)).toHaveText('First look, then now show it on the page');
  await expect(spoken(a).locator('.msg-open')).toHaveText('on the page');
  await wave(a).click();
  await expect.poll(() => acts(a, 'stop')).toMatchObject([{ listening: 1 }]);
  await expect(button(a, 'Send')).toBeDisabled();
  heard(a, 1, 'now show it on the account page', { done: true });
  await expect(field(a)).toHaveValue('First look, then now show it on the account page');
  await expect(button(a, 'Speak')).toBeVisible();
  await button(a, 'Send').click();
  await expect.poll(() => a.machine.of('text').at(-1)?.text).toBe('First look, then now show it on the account page');
});

test('a question ends it, and its words wait in the draft', async ({ begin }) => {
  const a = await begin();
  await speaks(a);
  await button(a, 'Speak').click();
  await expect.poll(() => acts(a, 'sound').length).toBeGreaterThan(0);
  a.machine.told(CLAUDE, { turn: true, asks: [{ id: 4, child: null, tool: 'Bash', input: {}, command: 'cargo publish', for_session: true } as never] }, { stands: { mark: 'needs', said: 'asks permission' } });
  await expect.poll(() => acts(a, 'stop').length).toBe(1);
  heard(a, 1, 'and a test', { done: true });
  a.machine.told(CLAUDE, { turn: false, asks: [] }, { stands: { mark: 'idle', said: 'ready' } });
  await expect(field(a)).toHaveValue('and a test');
});

test('another page ends it; what was said to one agent is not heard at another', async ({ begin }) => {
  const a = await begin();
  await speaks(a);
  await button(a, 'Speak').click();
  await expect.poll(() => acts(a, 'sound').length).toBeGreaterThan(0);
  if (!a.wide) await a.page.goBack();
  await row(a, 'health endpoint · codex').click();
  await expect.poll(() => acts(a, 'stop').length).toBe(1);
  // Its last words are still to come: another message waits for them.
  await expect(button(a, 'Speak')).toBeDisabled();
  heard(a, 1, 'for claude', { done: true });
  await expect(button(a, 'Speak')).toBeEnabled();
  await expect(field(a)).toHaveValue('');
  if (!a.wide) await a.page.goBack();
  await row(a, 'fix login · claude').click();
  await expect(field(a)).toHaveValue('for claude');
});

test('a microphone that is not allowed says so, and one that goes keeps what was said', async ({ begin }) => {
  const a = await begin();
  await speaks(a, false);
  await field(a).fill('Kept');
  await button(a, 'Speak').click();
  const said = a.page.getByRole('alert').filter({ hasText: 'Allow the microphone in your browser' });
  await expect(said).toBeVisible();
  await expect.poll(() => acts(a, 'drop').length).toBe(1);
  await said.getByRole('button', { name: 'Close' }).click();
  await expect(said).toHaveCount(0);
  await expect(field(a)).toHaveValue('Kept');
});

test('the connection lost keeps the words read, and nothing is heard any more', async ({ begin }) => {
  const a = await begin();
  await speaks(a);
  await button(a, 'Speak').click();
  await expect.poll(() => acts(a, 'sound').length).toBeGreaterThan(0);
  heard(a, 1, 'half of it');
  await expect(spoken(a)).toHaveText('half of it');
  a.machine.drop();
  await expect(field(a)).toHaveValue('half of it');
  await expect.poll(() => a.page.evaluate(() => (window as unknown as { heard: MediaStream }).heard.getTracks()[0].readyState)).toBe('ended');
});

test('there is no microphone until a language is added, which Settings does', async ({ begin }) => {
  const a = await begin();
  a.machine.onVoice = (m) => (m.act === 'add' ? (a.machine.pack(String(m.pack), { state: 'coming', got: 13 << 20 }), { type: 'ok', answer: a.machine.voice }) : null);
  await settings(a);
  await expect(a.page.getByText('Your voice stays on your devices.')).toBeVisible();
  await button(a, '+ Add').click();
  await a.page.getByRole('textbox', { name: 'Find a language' }).fill('vi');
  await expect(a.page.locator('.voice-found .start-name')).toHaveText(['Vietnamese', 'Lithuanian, Latvian']);
  await button(a, /^Vietnamese/).click();
  await expect(a.page.getByText('13 of 35 MB')).toBeVisible();
  a.machine.pack('vi', { state: 'failed' });
  await expect(a.page.getByText('Not downloaded')).toBeVisible();
  a.machine.onVoice = null;
  await button(a, 'Try again').click();
  await expect(a.page.getByText('35 MB', { exact: true })).toBeVisible();
  await button(a, 'Remove Vietnamese').click();
  await expect(a.page.getByText('Vietnamese')).toHaveCount(0);
  await a.page.goto('/');
  await row(a, 'fix login · claude').click();
  await expect(field(a)).toBeVisible();
  await expect(button(a, 'Speak')).toHaveCount(0);
  a.machine.pack('ja', { state: 'here' });
  await expect(button(a, 'Speak')).toBeVisible();
});

test('a service takes an address and a key, which is typed unseen and never shown again', async ({ begin }) => {
  const a = await begin();
  await settings(a);
  await a.page.getByRole('radio', { name: 'A service' }).click();
  await expect(a.page.getByText('Your voice is sent to api.openai.com.')).toBeVisible();
  const address = a.page.getByRole('textbox', { name: 'Address' });
  await address.fill('http://example.com/v1');
  await address.press('Enter');
  await expect(a.page.getByText('No such address or model')).toBeVisible();
  await expect(address).toHaveValue('https://api.openai.com/v1');
  await button(a, 'Add').click();
  const key = a.page.getByLabel('Key', { exact: true });
  await expect(key).toHaveAttribute('type', 'password');
  await key.fill('sk-secret');
  await key.press('Enter');
  await expect(a.page.getByText('Saved on studio')).toBeVisible();
  expect(acts(a, 'key')).toMatchObject([{ key: 'sk-secret' }]);
  await button(a, 'Test').click();
  await expect(a.page.getByText('Testing…')).toBeVisible();
  a.machine.speaks({ service: { ...a.machine.voice.service, test: 'key' } });
  await expect(a.page.getByText('The service did not accept the key')).toBeVisible();
  await button(a, 'Remove the key').click();
  await expect(button(a, 'Add')).toBeVisible();
  expect(acts(a, 'key').at(-1)).toMatchObject({ key: null });
});
