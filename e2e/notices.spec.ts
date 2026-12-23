// The bell: what waits for the person, agents and teams, and nothing else.
import { base, button, expect, needs, open, permission, test, type At } from './app';
import { CLAUDE, CODEX, at, told } from './sample';
import { waitingView } from './teams';

const asking = () => told(CLAUDE, 'claude', { asks: [permission] }, { ...needs('asks permission'), asks_for: 'asks to run cargo publish --dry-run' });
const bell = (a: At) => a.page.locator('.bell:not(.inbox)');
const list = (a: At) => a.page.locator('.notices-list .notice');

test('grey with nothing waiting, amber with how many; it follows the machine', async ({ begin }) => {
  const a = await begin();
  await open(a);
  await expect(bell(a)).toHaveAccessibleName('Notifications');
  a.machine.told(CLAUDE, { asks: [permission] }, { ...needs('asks permission'), asks_for: 'asks to run cargo publish --dry-run' });
  await expect(bell(a)).toHaveAccessibleName('Notifications 1');
  a.machine.told(CLAUDE, { asks: [] }, { stands: { mark: 'idle', said: 'ready' }, asks_for: null });
  await expect(bell(a)).toHaveAccessibleName('Notifications');
  await bell(a).click();
  await expect(a.page.locator('.notices-none')).toBeVisible();
});

test('a row goes to what waits, put away or not; Close answers nothing and the bell keeps it', async ({ begin }) => {
  const a = await begin(base((s) => void (s.sessions[CLAUDE] = asking())));
  await open(a);
  await bell(a).click();
  await expect(list(a)).toHaveCount(1);
  await expect(list(a)).toContainText('Asks to run cargo publish --dry-run');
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
