// The bell, at the header's right: grey with nothing unread, amber with how
// many are. Notifications open under it on a desktop and fill a phone; a row
// marks it read and goes to it, and Mark all as read reads every one. In the
// team's view a read notice keeps its button and loses its ✕.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { FakeMachine, atlas, type WorkRow } from './fake-machine';
import { CLAUDE } from './atlas-fixtures';
import { wideOf } from './open';
import { person, signIn } from './seed';

const DAY = 86_400_000;
const row = (kind: string, agent: string | null, more: Record<string, unknown> = {}) =>
  ({ kind, agent, app: null, mark: null, pane: null, lane: 0, for_each: null, back: null, after: [], changed: false, missing: false, auto: false, ...more });
const unit = (id: string, title: string): WorkRow => ({ unit: id, title, harness: 'claude', status: { state: 'asked' }, asks: 1, open: 1, eval: null, seal: null });

/** game research with two rounds ready for your Eval: the newer one's notice unread, the older one's read. */
function game(): Record<string, any> {
  const now = Date.now();
  return {
    weave: 'game-research', running: true, trial: false, files: [], problems: [], folder: '.fab7/weaves/game-research',
    team: { does: 'Looks at what rival games ship', on: [], auto_eval: false, learn: true },
    agents: [{ name: 'lead', role: 'lead', state: 'working', panes: [], file: 'agents/lead.md', execution: { title: 'Claude Code' } }],
    rows: { rows: [row('lead', 'lead', { app: 'Claude Code', mark: 'working' }), row('eval', null), row('seal', null)], edges: [{ from: 1, to: 2, back: false }], lanes: 1 },
    items: {
      ask_g1: { from: 'every', state: 'ready', said: 'ready, nothing sent back', at: now - 2 * DAY, steps: [] },
      ask_g2: { from: 'every', state: 'ready', said: 'ready, critic found nothing', at: now - DAY, steps: [] },
    },
    staged: [], queued: [], triggers: [], making: null,
    cards: [
      { id: 'game-research/c-2', kind: 'ready', item: 'ask_g2', text: '', at: now - DAY + 3_600_000 },
      { id: 'game-research/c-1', kind: 'ready', item: 'ask_g1', text: '', at: now - 2 * DAY + 3_600_000, read: true },
    ],
  };
}

/** The Atlas's studio, claude waiting on fix login, and game research in weft. */
async function opened(page: Page, context: BrowserContext, team = true) {
  const machine = await FakeMachine.start();
  const sample = atlas();
  if (team) sample.tree[0].work.units.unshift(unit('ask_g2', 'Round · Nov 29'), unit('ask_g1', 'Round · Nov 28'));
  Object.assign(machine, sample, team ? { weaves: { weft: [game()] } } : {});
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(page.getByRole('tree', { name: 'Work' })).toBeVisible();
  return machine;
}

const bell = (page: Page) => page.locator('.bell');
const rows = (page: Page) => page.locator('.notice');
/** Each row as it reads: its mark, where, what. */
const read = (page: Page) => rows(page).evaluateAll((all) => all.map((r) => [
  r.querySelector('.notice-mark')!.textContent, r.querySelector('.notice-where')!.textContent, r.querySelector('.notice-title')!.textContent,
]));
const acts = (machine: FakeMachine, act: string) => machine.of('act').filter((m) => m.act === act);
/** Where the bell is: on a phone, back from the page `back` names to the tree; a desktop's stays in its bar. */
const toBell = async (page: Page, back: string) => {
  if (!wideOf(page)) await page.getByRole('button', { name: back, exact: true }).click();
};

test('the bell is amber with how many are unread, grey once none is', async ({ page, context }) => {
  const machine = await opened(page, context, false);
  await expect(bell(page)).toHaveAccessibleName('Notifications 1');
  await expect(bell(page)).toHaveClass(/bell--on/);
  await expect(bell(page).locator('.bell-n')).toHaveText('1');
  // As the cards draw it: 36 px on a phone, 32 on a desktop.
  const size = wideOf(page) ? 32 : 36;
  expect(await bell(page).boundingBox()).toMatchObject({ width: size, height: size });
  machine.agents = machine.agents.map((a) => (a.agent === CLAUDE ? { ...a, read: true } : a));
  machine.send({ type: 'agents', agents: machine.agents });
  await expect(bell(page)).toHaveAccessibleName('Notifications');
  await expect(bell(page)).not.toHaveClass(/bell--on/);
  await expect(bell(page).locator('.bell-n')).toHaveCount(0);
  await machine.close();
});

test('Notifications: under the bell on a desktop, the whole screen on a phone; the unread first, newest first, then the read', async ({ page, context }) => {
  const machine = await opened(page, context);
  await expect(bell(page)).toHaveAccessibleName('Notifications 2');
  await bell(page).click();
  if (wideOf(page)) {
    const pop = page.getByRole('dialog', { name: 'Notifications' });
    await expect(pop).toBeVisible();
    await expect(pop.getByRole('button', { name: 'Mark all as read' })).toBeVisible();
    expect((await pop.boundingBox())!.width).toBe(440);
  } else {
    await expect(page.locator('.appbar h1')).toHaveText('Notifications');
    await expect(page.getByRole('button', { name: '‹ Back' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeVisible();
  }
  expect(await read(page)).toEqual([
    ['■', 'weft · claude · fix login', 'Waits for your input'],
    ['■', 'game research · Round · Nov 29', 'Ready for Eval'],
    ['○', 'game research · Round · Nov 28', 'Ready for Eval'],
  ]);
  await expect(rows(page).nth(2)).toHaveClass(/notice--read/);
  // Esc on a desktop, Back on a phone, closes them.
  if (wideOf(page)) {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toHaveCount(0);
    // A second click on the bell closes them too.
    await bell(page).click();
    await expect(rows(page)).toHaveCount(3);
    await bell(page).click();
    await expect(rows(page)).toHaveCount(0);
  } else {
    await page.getByRole('button', { name: '‹ Back' }).click();
    await expect(page.getByRole('tree', { name: 'Work' })).toBeVisible();
  }
  await machine.close();
});

test('a row marks it read and goes to it: an agent to its pane, a team notice to its team at the notice', async ({ page, context }) => {
  const machine = await opened(page, context);
  await bell(page).click();
  await rows(page).filter({ hasText: 'weft · claude · fix login' }).click();
  await expect.poll(() => acts(machine, 'notice.read')).toEqual([expect.objectContaining({ agent: CLAUDE })]);
  await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(CLAUDE);
  await toBell(page, '‹ weft');

  await bell(page).click();
  await rows(page).filter({ hasText: 'Round · Nov 29' }).click();
  await expect.poll(() => acts(machine, 'weave.dismiss')).toEqual([expect.objectContaining({ project: 'weft', id: 'game-research/c-2' })]);
  await expect(page.locator('[data-notice="game-research/c-2"]')).toBeInViewport();
  await expect(page.getByText('Looks at what rival games ship')).toBeVisible();
  // A read one goes to its place and sends nothing.
  await toBell(page, '‹ weft');
  await bell(page).click();
  await rows(page).filter({ hasText: 'Round · Nov 28' }).click();
  await expect(page.locator('[data-notice="game-research/c-1"]')).toBeInViewport();
  await page.waitForTimeout(200);
  expect(acts(machine, 'weave.dismiss')).toHaveLength(1);
  await machine.close();
});

test('Mark all as read reads every open project; the bell goes grey and every row stays', async ({ page, context }) => {
  const machine = await opened(page, context);
  machine.onAct = (m) => {
    if (m.act === 'notice.read_all' && m.project === 'weft') {
      machine.agents = machine.agents.map((a) => ({ ...a, read: true }));
      machine.send({ type: 'agents', agents: machine.agents });
      const view = game();
      for (const c of view.cards) c.read = true;
      machine.weaveChanged('weft', view);
    }
    return [{ type: 'ok', req: m.req }];
  };
  await bell(page).click();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect.poll(() => acts(machine, 'notice.read_all').map((m) => m.project).sort()).toEqual(['docs', 'weft']);
  await expect(rows(page).locator('.notice-mark')).toHaveText(['○', '○', '○']);
  await toBell(page, '‹ Back');
  await expect(bell(page)).toHaveAccessibleName('Notifications');
  await machine.close();
});

test("the team's view: a read notice keeps its button and has no ✕, its edge grey; ✕ marks one read; no counts in the page", async ({ page, context }) => {
  const machine = await opened(page, context);
  machine.onAct = (m) => {
    if (m.act === 'weave.dismiss') {
      const view = game();
      for (const c of view.cards) c.read = true;
      machine.weaveChanged('weft', view);
    }
    return [{ type: 'ok', req: m.req }];
  };
  // The tree's WORK rows: amber ■ for the one that needs you, a faint ○ for the one whose notices are read.
  const mark = (title: string) => page.getByRole('treeitem', { name: title, exact: true }).locator('.team-dot');
  await expect(mark('Round · Nov 29')).toHaveText('■');
  await expect(mark('Round · Nov 28')).toHaveText('○');
  await expect(mark('Round · Nov 28')).toHaveClass(/faint/);
  await page.getByRole('treeitem', { name: 'game research', exact: true }).click();
  const unread = page.locator('[data-notice="game-research/c-2"]');
  const old = page.locator('[data-notice="game-research/c-1"]');
  await expect(unread.getByRole('button', { name: 'Eval', exact: true })).toBeVisible();
  await expect(unread.getByRole('button', { name: 'Dismiss' })).toBeVisible();
  await expect(old).toHaveClass(/team-it--read/);
  await expect(old.getByRole('button', { name: 'Eval', exact: true })).toBeVisible();
  await expect(old.getByRole('button', { name: 'Dismiss' })).toHaveCount(0);
  expect(await old.evaluate((e) => getComputedStyle(e).borderLeftColor)).toBe('rgb(37, 53, 80)');
  // No row carries a button of its own; the work whose notices are all read waits muted, without ■.
  await expect(page.locator('.team-wk').getByRole('button')).toHaveCount(0);
  const status = (title: string) => page.locator('.team-wk', { hasText: title }).locator('.team-wk-status').first();
  await expect(status('Round · Nov 29')).toHaveText('■ waits for Eval');
  await expect(status('Round · Nov 28')).toHaveText('waits for Eval');
  await expect(status('Round · Nov 28')).toHaveClass(/dim/);
  // No counts in the page, and no "waits for you" in its head.
  await expect(page.locator('.team-page').getByText(/need(s)? you/)).toHaveCount(0);
  await expect(page.locator('.team-page').getByText('waits for you')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Dismiss all' })).toBeVisible();

  await unread.getByRole('button', { name: 'Dismiss' }).click();
  await expect.poll(() => acts(machine, 'weave.dismiss')).toEqual([expect.objectContaining({ project: 'weft', id: 'game-research/c-2' })]);
  await expect(unread).toHaveClass(/team-it--read/);
  await expect(unread.getByRole('button', { name: 'Eval', exact: true })).toBeVisible();
  await expect(unread.getByRole('button', { name: 'Dismiss' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Dismiss all' })).toHaveCount(0);
  await toBell(page, '‹ weft');
  await expect(bell(page)).toHaveAccessibleName('Notifications 1');
  await machine.close();
});
