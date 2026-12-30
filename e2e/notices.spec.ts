// The bell: Weft's notifications by type. What asks stays until it is
// answered; what happened goes when it is opened or cleared, on every device.
import { base, button, expect, needs, open, permission, test, type At } from './app';
import { CLAUDE, CODEX, at, told } from './sample';
import { waitingView } from './teams';

const asking = () => told(CLAUDE, 'claude', { asks: [permission] }, { ...needs('asks permission'), question: 'Run cargo publish --dry-run?' });
const bell = (a: At) => a.page.locator('.bell:not(.inbox)');
const list = (a: At) => a.page.locator('.notices-list .notice');

test('grey with nothing waiting, amber with how many; it follows the machine', async ({ begin }) => {
  const a = await begin();
  await open(a);
  await expect(bell(a)).toHaveAccessibleName('Notifications');
  a.machine.told(CLAUDE, { asks: [permission] }, { ...needs('asks permission'), question: 'Run cargo publish --dry-run?' });
  await expect(bell(a)).toHaveAccessibleName('Notifications 1');
  a.machine.told(CLAUDE, { asks: [] }, { stands: { mark: 'idle', said: 'ready' }, question: null });
  await expect(bell(a)).toHaveAccessibleName('Notifications');
  await bell(a).click();
  await expect(a.page.locator('.notices-none')).toBeVisible();
});

test('a row goes to what waits, put away or not; Close answers nothing and the bell keeps it', async ({ begin }) => {
  const a = await begin(base((s) => void (s.sessions[CLAUDE] = asking())));
  await open(a);
  await bell(a).click();
  await expect(list(a)).toHaveCount(1);
  await expect(list(a)).toContainText('Run cargo publish --dry-run?');
  await list(a).click();
  const request = a.page.locator('.req');
  await expect(request).toBeVisible();
  await request.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(request).toHaveCount(0);
  expect(a.machine.of('session')).toHaveLength(0);
  if (!a.wide) await button(a, '‹ weft').click();
  await expect(bell(a)).toHaveAccessibleName('Notifications 1');
  await bell(a).click();
  await list(a).click();
  await expect(request).toBeVisible();
});

test('a team’s row opens the team at what waits', async ({ begin }) => {
  const a = await begin(base((s) => void (s.weaves.weft = [waitingView()])), at(12, 41));
  await open(a);
  await bell(a).click();
  const n = await list(a).count();
  expect(n).toBeGreaterThan(0);
  if (a.wide) await expect(bell(a)).toHaveText(String(n));
  await list(a).filter({ hasText: 'game research' }).first().click();
  await expect(a.page.locator('.team-rows')).toBeVisible();
  await expect(a.page.locator('[data-notice]').first()).toBeVisible();
});

test('what happened is told by type, and goes when it is opened, cleared, or put away on another device', async ({ begin }) => {
  const ended = (n: number, when: number) => ({ eval: `evl_${n}`, unit: 'session:s', state: 'done' as const, title: `${n} to look at`, at: when, harness: 'antigravity', session: 'readme fix' });
  const a = await begin(base((s) => {
    s.sessions[CLAUDE] = asking();
    s.away = { before: at(11, 0), ids: {} };
    s.tree[0].ended_evals = [ended(1, at(10, 0)), ended(2, at(11, 10)), ended(3, at(11, 20)), ended(4, at(11, 25))];
  }));
  await open(a);
  await expect(bell(a)).toHaveAccessibleName('Notifications 4');
  await bell(a).click();
  await expect(a.page.locator('.notice-type')).toHaveText(['Agent', 'Eval']);
  await expect(a.page.locator('.notice-title')).toHaveText(['Run cargo publish --dry-run?', '4 to look at', '3 to look at', '2 to look at']);
  await expect(a.page.locator('.notice-state')).toHaveText(['■ asks', '✓ done', '✓ done', '✓ done']);

  a.machine.away = { before: at(11, 10), ids: {} };
  a.machine.send({ type: 'notices', away: a.machine.away });
  await expect(list(a)).toHaveCount(3);

  // Opened: gone, here and on the machine.
  await list(a).filter({ hasText: '4 to look at' }).click();
  await expect(bell(a).or(a.page.locator('.back').first()).first()).toBeVisible();
  await expect.poll(() => a.machine.away!.ids).toEqual({ 'eval evl_4': at(11, 25) });
  if (!a.wide) await a.page.goBack();
  await bell(a).click();
  await button(a, 'Clear').click();
  await expect(list(a)).toHaveCount(1);
  await expect(button(a, 'Clear')).toHaveCount(0);
  expect(Object.keys(a.machine.away!.ids)).toEqual(['eval evl_4', 'eval evl_3']);
});

test('with nothing that asks the bell is not amber', async ({ begin }) => {
  const a = await begin(base((s) => {
    s.away = { before: 0, ids: {} };
    s.weaves = {};
    s.tree[0].ended_evals = [{ eval: 'evl_1', unit: 'session:s', state: 'failed', title: 'Nothing was read', at: at(11, 10), harness: null, session: null }];
  }));
  await open(a);
  await expect(bell(a)).toHaveAccessibleName('Notifications 1');
  await expect(bell(a)).not.toHaveClass(/bell--on/);
});

test('on a desktop Esc or a press outside closes the list; on a phone ‹ goes back', async ({ begin }) => {
  const a = await begin(base((s) => void (s.sessions[CLAUDE] = asking())));
  await open(a);
  await bell(a).click();
  await expect(list(a)).toHaveCount(1);
  if (!a.wide) {
    await a.page.locator('.notices-page .back').click();
    return void (await expect(a.page.getByRole('tree')).toBeVisible());
  }
  await a.page.keyboard.press('Escape');
  await expect(list(a)).toHaveCount(0);
  await bell(a).click();
  await expect(list(a)).toHaveCount(1);
  await a.page.mouse.click(200, 600);
  await expect(list(a)).toHaveCount(0);
});

test('a notification’s agent opens when the app comes back, once', async ({ begin }) => {
  const a = await begin();
  await open(a);
  const store = (put?: string) => a.page.evaluate((id) => new Promise((done) => {
    const r = indexedDB.open('weft', 1);
    r.onsuccess = () => {
      const all = r.result.transaction('open', 'readwrite').objectStore('open');
      const q = id ? all.put(id, 'open') : all.get('open');
      q.onsuccess = () => done(id ? null : (q.result ?? null));
    };
  }), put);
  await store(CODEX);
  await a.page.reload();
  await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(CODEX);
  expect(await store()).toBeNull();
});
