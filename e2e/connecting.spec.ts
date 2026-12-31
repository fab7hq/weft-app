// The way to the machine: the first connection pairs; a machine that goes is
// waited for and comes back by itself; a refusal says what to do about it.
import { expect, test } from '@playwright/test';
import { FakeMachine, project, sessionOf } from './fake-machine';
import { CLAUDE, CODEX, DOCS, agree, sample, tab } from './sample';
import { person, signIn } from './seed';

/** HH:MM in the page's time zone, UTC, as it shows one from today. */
const hhmm = (at: number) => new Date(at).toISOString().slice(11, 16);

async function opened(page: import('@playwright/test').Page, context: import('@playwright/test').BrowserContext, machine: FakeMachine, seenAt?: number) {
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address, seenAt }]));
  await page.goto('/');
}

test('a machine that does not answer is waited for, with when it was last heard; back online, it reconnects with no tap', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  machine.agents = [tab(CLAUDE, 'weft', 'claude', 'working')];
  // An hour ago, or since midnight when that was yesterday: the page shows a time from today as HH:MM.
  const seen = Math.max(Date.now() - 60 * 60_000, new Date().setUTCHours(0, 0, 0, 0));
  await opened(page, context, machine, seen);
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible();

  // The machine goes; tries back off past the next few seconds.
  machine.down = true;
  machine.drop();
  await expect(page.getByText('Reconnecting')).toBeVisible();
  const strip = page.getByRole('status', { name: 'Waiting for the machine' });
  await expect(strip).toContainText('Waiting for studio to answer.', { timeout: 15_000 });
  await expect(strip).toContainText(`Last heard from it at ${hhmm(seen)}.`);
  // The last tree stays in view while it waits.
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible();

  // This device loses its network and gets it back: it reconnects at once,
  // not at the next try.
  await context.setOffline(true);
  machine.down = false;
  const before = machine.upgrades;
  await context.setOffline(false);
  await expect.poll(() => machine.upgrades, { timeout: 3_000 }).toBeGreaterThan(before);
  await expect(page.getByText('Reconnecting')).toHaveCount(0, { timeout: 5_000 });
  await expect(strip).toHaveCount(0);
  await machine.close();
});

test('a socket that does not open in 10 s is closed and tried again', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  machine.agents = [tab(CLAUDE, 'weft', 'claude', 'working')];
  machine.hang = true;
  await opened(page, context, machine);
  await expect.poll(() => machine.upgrades).toBe(1);
  // It hangs: after 10 s the page lets it go and tries again. (WebKit holds a
  // second socket to the same host until the first fails, as a dead link's
  // does in the end: `release`.)
  await page.waitForTimeout(9_000);
  expect(machine.upgrades).toBe(1);
  await page.waitForTimeout(3_000);
  machine.release();
  await expect.poll(() => machine.upgrades, { timeout: 6_000 }).toBeGreaterThan(1);
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await machine.close();
});

test('an older Weft on the machine says to update it, and Try again connects once it is', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  machine.agents = [tab(CLAUDE, 'weft', 'claude', 'working')];
  machine.version = FakeMachine.VERSION - 1;
  await opened(page, context, machine);
  await expect(page.getByRole('heading', { name: 'Update Weft on studio' })).toBeVisible();
  await expect(page.getByText('studio runs an older Weft than this page. Update Weft on studio, then try again.')).toBeVisible();
  // It needs the person: no try by itself.
  const asked = machine.of('pair').length + machine.of('hello').length;
  await page.waitForTimeout(3_000);
  expect(machine.of('pair').length + machine.of('hello').length).toBe(asked);
  machine.version = FakeMachine.VERSION;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible();
  await machine.close();
});

test('a newer Weft on the machine says to reload this page', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  machine.version = FakeMachine.VERSION + 1;
  await opened(page, context, machine);
  await expect(page.getByRole('heading', { name: 'Reload this page' })).toBeVisible();
  await expect(page.getByText('Weft on studio is newer than this page.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Your machines', exact: true })).toBeVisible();
  await machine.close();
});

test('a machine signed out of Weft says to sign it in again there', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  machine.agents = [tab(CLAUDE, 'weft', 'claude', 'working')];
  machine.signedOut = true;
  await opened(page, context, machine);
  await expect(page.getByRole('heading', { name: 'Sign in again on studio' })).toBeVisible();
  await expect(page.getByText('studio is not signed in to Weft. On studio, open ☰ › Remote… and sign in with the code it shows at github.com/login/device.')).toBeVisible();
  machine.signedOut = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible();
  await machine.close();
});

// A clock is said where the person is.
test.use({ timezoneId: 'UTC' });

test('a project reopened after a restart says so, its agents ended; Dismiss closes it', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  const reopened = Date.UTC(2026, 9, 11, 7, 58);
  const ended = { ...sessionOf(tab(CLAUDE, 'weft', 'claude', 'ended', false), 'fix login'), agent: null };
  machine.tree = [{ ...project('weft', [ended]), reopened }, project('docs', [sessionOf(tab(DOCS, 'docs', 'codex'))])];
  await opened(page, context, machine);
  const row = page.getByRole('treeitem', { name: 'weft', exact: true }).first();
  await expect(row).toContainText('reopened');
  const notice = page.getByRole('note');
  await expect(notice).toContainText('Weft started again on studio at 07:58, and these agents ended. Resume one, or dismiss this project.');
  await expect(page.getByRole('treeitem', { name: 'fix login · claude', exact: true }).locator('.agent-dot')).toHaveText('□');
  await notice.getByRole('button', { name: 'Dismiss', exact: true }).click();
  await expect.poll(() => machine.of('act').filter((m) => m.act === 'dismiss')).toEqual([expect.objectContaining({ act: 'dismiss', project: 'weft' })]);
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true })).toHaveCount(0);
  await expect(page.getByRole('treeitem', { name: 'docs', exact: true }).first()).toBeVisible();
  await machine.close();
});

test('a button waits for its own act: unchanged for a moment, then its bar, no second press, free once answered', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  const ended = { ...sessionOf(tab(CLAUDE, 'weft', 'claude', 'ended', false), 'fix login'), agent: null };
  machine.tree = [{ ...project('weft', [ended]), reopened: Date.UTC(2026, 9, 11, 7, 58) }];
  // Weft answers when the test says.
  machine.onAct = () => [];
  await opened(page, context, machine);
  const dismiss = page.getByRole('note').getByRole('button', { name: 'Dismiss', exact: true });
  await dismiss.click();
  await expect.poll(() => machine.of('act')).toHaveLength(1);
  await expect(dismiss).toHaveAttribute('aria-busy', 'true');
  await expect(dismiss).toHaveAttribute('data-acting', '');
  await expect(dismiss).toHaveAttribute('data-acting', 'shown');
  await dismiss.dispatchEvent('click');
  await page.waitForTimeout(100);
  expect(machine.of('act')).toHaveLength(1);
  machine.send({ type: 'error', req: machine.of('act')[0].req, code: 'not_running', message: 'no' });
  await expect(dismiss).not.toHaveAttribute('data-acting');
  await dismiss.click();
  await expect.poll(() => machine.of('act')).toHaveLength(2);
  await machine.close();
});

test('an update waiting on the machine is said, with how many agents still run', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  machine.agents = [tab(CLAUDE, 'weft', 'claude', 'working'), tab(CODEX, 'weft', 'codex')];
  machine.update = '0.2.1';
  await opened(page, context, machine);
  const strip = page.getByRole('status', { name: 'An update waiting' });
  await expect(strip).toContainText('Weft 0.2.1 is waiting on studio.');
  await expect(strip).toContainText('It starts when no agent is running there: 2 are running.');
  machine.setUpdate(null);
  await expect(strip).toHaveCount(0);
  await machine.close();
});

test('a first connection pairs, then says hello with its token', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  machine.agents = [tab(CLAUDE, 'weft', 'claude', 'working')];
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible();
  const [pair] = machine.of('pair');
  expect(pair).toMatchObject({ v: FakeMachine.VERSION, name: expect.any(String) });
  expect(String(pair.assertion)).toMatch(/^[\w-]+\.[\w-]+$/);
  expect(machine.of('hello')).toEqual([{ type: 'hello', v: FakeMachine.VERSION, device: pair.device, token: 't_good' }]);
  // Next time, straight to hello: the token was kept.
  await page.reload();
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true }).first()).toBeVisible();
  expect(machine.of('pair')).toHaveLength(1);
  expect(machine.of('hello')).toHaveLength(2);
  await machine.close();
});

test('connecting is the pill and the tree\'s shape, never an empty tree\'s words', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  Object.assign(machine, agree(sample()));
  machine.down = true;
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(page.getByText('Connecting', { exact: true })).toBeVisible();
  await expect(page.locator('.tree-skeleton')).toBeVisible();
  // It has not failed to reach the machine: it is still reaching it.
  await page.waitForTimeout(1500);
  await expect(page.getByText('Connecting', { exact: true })).toBeVisible();
  for (const said of ['No agent is running', 'Nothing asked', 'Reconnecting']) await expect(page.getByText(said)).toHaveCount(0);
  machine.down = false;
  await expect(page.getByRole('treeitem', { name: 'weft', exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.tree-skeleton')).toHaveCount(0);
  await expect(page.getByText('Connecting', { exact: true })).toHaveCount(0);
  await machine.close();
});

test('the machine is told which agent is in front', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  Object.assign(machine, agree(sample()));
  await opened(page, context, machine);
  await page.getByRole('treeitem', { name: 'fix login · claude' }).first().click();
  await expect.poll(() => machine.of('seen').at(-1)).toMatchObject({ foreground: true, agent: CLAUDE });
  await machine.close();
});

test.describe('without the service worker, which WebKit asks past a stand-in', () => {
  test.use({ serviceWorkers: 'block' });
  test('a machine no longer on the account says so, and is not asked for ever', async ({ page, context }) => {
    const machine = await FakeMachine.start();
    machine.agents = [tab(CLAUDE, 'weft', 'claude', 'working')];
    let asked = 0;
    await context.route('**/api/assertion', (r) => (asked++, r.fulfill({ status: 404, json: { code: 'not_found', message: 'No such machine on your account.' } })));
    await opened(page, context, machine);
    await expect(page.getByText('This machine belongs to another account.')).toBeVisible();
    await page.waitForTimeout(2_500);
    expect(asked).toBe(1);
    await machine.close();
  });
});

test('the machine stays on the screen when only the sign-in service fails', async ({ page, context }) => {
  const machine = await FakeMachine.start();
  machine.agents = [tab(CLAUDE, 'weft', 'claude', 'working')];
  await opened(page, context, machine);
  const row = page.getByRole('treeitem', { name: 'weft', exact: true }).first();
  await expect(row).toBeVisible();
  await context.route('**/api/me', (r) => r.fulfill({ status: 503, body: '' }));
  const looked = page.waitForResponse('**/api/me');
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await looked;
  await page.waitForTimeout(300);
  await expect(row).toBeVisible();
  await machine.close();
});
