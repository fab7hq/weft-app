// The side pane: what an agent has running, beside its conversation.
import { agent, base, busy, button, expect, row, test, type At } from './app';
import { CLAUDE, CODEX, NOW } from './sample';

const pane = (a: At) => a.page.locator('.side-pane');
const key = (a: At) => a.page.locator('.side-key');
const part = (a: At, name: string) => pane(a).getByRole('region', { name });

test('its button counts what runs, and opens each part with what is in it', async ({ begin }) => {
  const a = await begin(busy);
  await agent(a);
  await expect(pane(a)).toHaveCount(0);
  await expect(key(a)).toHaveAccessibleName('Side pane, 2 running');
  await key(a).click();
  await expect(part(a, 'Sub Agents').locator('.side-row')).toHaveText(['●Find other callers2 minRead src/sync.rs', '✓Check the sign-out page1 minNothing to change']);
  await expect(part(a, 'Commands').locator('.side-row')).toHaveText(['●cargo test --workspace4 mintest login::refresh ... ok']);
  await expect(part(a, 'Waiting for').locator('.side-row')).toHaveText(['◆Look at the build again14:30']);
  await expect(part(a, 'Its list · 3 of 5').locator('.side-row')).toHaveCount(5);
  await key(a).click();
  await expect(pane(a)).toHaveCount(0);
});

test('only a thing its app can stop alone has Stop, and it stops that one', async ({ begin }) => {
  const a = await begin(() => {
    const s = busy();
    s.sessions[CLAUDE].session.running!.push({ id: 'toolu_d', kind: 'command', name: 'npm run dev', since: NOW - 9_000 });
    return s;
  });
  await agent(a);
  await key(a).click();
  await expect(pane(a).getByRole('button', { name: /^Stop / })).toHaveCount(2);
  await pane(a).getByRole('button', { name: 'Stop cargo test --workspace' }).click();
  await expect.poll(() => a.machine.of('session').at(-1)).toMatchObject({ agent: CLAUDE, verb: { verb: 'stop', id: 'toolu_c' } });
});

test('with nothing it says so, and follows what the machine says', async ({ begin }) => {
  const a = await begin(base());
  await agent(a);
  await expect(key(a)).toHaveAccessibleName('Side pane');
  await key(a).click();
  await expect(pane(a)).toHaveText('Nothing running');
  a.machine.told(CLAUDE, { running: [{ id: 'c', kind: 'command', name: 'npm run dev', since: NOW - 9_000 }] });
  await expect(part(a, 'Commands').locator('.side-row')).toHaveText(['●npm run dev9 s']);
  await expect(key(a)).toHaveAccessibleName('Side pane, 1 running');
  a.machine.told(CLAUDE, { running: [] });
  await expect(pane(a)).toHaveText('Nothing running');
});

test('on a wide window it stays open over a reload and another tab; on a phone a press outside closes it', async ({ begin }) => {
  const a = await begin(busy);
  await agent(a);
  await key(a).click();
  if (a.wide) {
    await a.page.locator('.convo').click({ position: { x: 100, y: 5 } });
    await expect(pane(a)).toBeVisible();
    await row(a, 'health endpoint · codex').click();
    await expect(pane(a)).toHaveText('Nothing running');
    await a.page.reload();
    await expect(pane(a)).toBeVisible();
  } else {
    await a.page.locator('.convo').click({ position: { x: 20, y: 200 } });
    await expect(pane(a)).toHaveCount(0);
  }
});

test('split, its one button above the panes is for the pane you are in', async ({ begin, isMobile }) => {
  test.skip(isMobile, 'a phone shows one agent');
  const a = await begin(busy);
  await agent(a);
  await a.page.getByRole('button', { name: 'Layout' }).click();
  await a.page.getByRole('menuitem', { name: 'Split right' }).click();
  await expect(a.page.locator('.pane-box')).toHaveCount(2);
  await expect(key(a)).toHaveCount(1);
  await key(a).click();
  await expect(a.page.locator('.pane-box--current .side-pane')).toBeVisible();
  await expect(pane(a)).toHaveCount(1);
  // Each pane is too narrow for both: it lies over the request, so it closes.
  await a.page.setViewportSize({ width: 1300, height: 800 });
  const shown = (await a.page.locator('.pane-box--current .convo-name').first().textContent()) ?? '';
  a.machine.told(shown.includes('codex') ? CODEX : CLAUDE, { turn: true, asks: [{ id: 1, child: null, tool: 'Bash', command: 'npm install', input: {}, folder: null, for_session: true, plan: null }] });
  await expect(button(a, 'Proceed')).toBeVisible();
  await expect(pane(a)).toHaveCount(0);
});

test('lying over the conversation it closes as its agent asks something, and stays once opened again', async ({ begin }) => {
  const a = await begin(busy);
  await agent(a);
  await key(a).click();
  await expect(pane(a)).toBeVisible();
  const ask = (id: number) => a.machine.told(CLAUDE, { turn: true, asks: [{ id, child: null, tool: 'Bash', command: 'npm install', input: {}, folder: null, for_session: true, plan: null }] });
  ask(1);
  await expect(button(a, 'Proceed')).toBeVisible();
  // Beside it, both are seen.
  await expect(pane(a)).toHaveCount(a.wide ? 1 : 0);
  if (a.wide) return;
  await key(a).click();
  await expect(pane(a)).toBeVisible();
  ask(2);
  await expect(pane(a)).toHaveCount(0);
});

test('words of any length stay in it', async ({ begin }) => {
  const long = 'averyveryverylongname'.repeat(12);
  const a = await begin(() => {
    const s = busy();
    const session = s.sessions[CLAUDE].session;
    for (const r of session.running!) Object.assign(r, { name: `${long}\n${long}`, printed: long });
    session.list = [{ text: long, is: 'now' }];
    return s;
  });
  await agent(a);
  await key(a).click();
  expect(await pane(a).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
});

const convo = (a: At) => a.page.locator('.convo');
const head = (a: At) => a.page.locator('.sub-head');

test('a sub agent opens in place of its agent, read only and as it works, and its lead is one press back', async ({ begin }) => {
  const a = await begin(busy);
  await agent(a);
  await expect(convo(a)).toContainText('Refresh the token');
  await key(a).click();
  await pane(a).getByRole('button', { name: 'Find other callers', exact: true }).click();
  await expect(head(a)).toHaveText('‹ claudeFind other callersworking · 2 min');
  await expect(convo(a)).toContainText('claude asked');
  await expect(convo(a)).toContainText('3 tool steps · Search “refresh_token”');
  await expect(convo(a)).not.toContainText('Refresh the token');
  await expect(a.page.locator('.message-input')).toHaveCount(0);
  await expect(pane(a)).toHaveCount(a.wide ? 1 : 0);
  if (a.wide) await expect(pane(a).locator('.side-row--on')).toContainText('Find other callers');

  // What it adds comes while it is open, in place of what it changes.
  a.machine.grow(CLAUDE, [
    { id: '4.0', kind: 'agent', at: NOW, text: 'Two places are fine. The third is not.' },
    { id: '5.0', kind: 'step', at: NOW, tool: 'Read', arg: 'src/sync.rs', call: 'd' },
  ], 'toolu_a');
  await expect(convo(a)).toContainText('The third is not.');
  await expect(convo(a)).not.toContainText('I am reading');
  await expect(convo(a)).toContainText('1 tool step · Read src/sync.rs');

  a.machine.told(CLAUDE, { running: [], done: [{ id: 'toolu_a', name: 'Find other callers', since: NOW - 130_000, at: NOW, how: 'finished', said: 'Two' }] });
  await expect(head(a)).toContainText('finished · 2 min');
  await head(a).getByRole('button', { name: '‹ claude' }).click();
  await expect(convo(a)).toContainText('Refresh the token');
  await expect(a.page.locator('.message-input')).toHaveCount(1);
});

test('a sub agent nothing is told of any more gives its place back', async ({ begin }) => {
  const a = await begin(busy);
  await agent(a);
  await key(a).click();
  await pane(a).getByRole('button', { name: 'Find other callers', exact: true }).click();
  await expect(head(a)).toBeVisible();
  a.machine.told(CLAUDE, { running: [], done: [] });
  await expect(head(a)).toHaveCount(0);
  await expect(convo(a)).toContainText('Refresh the token');
});
