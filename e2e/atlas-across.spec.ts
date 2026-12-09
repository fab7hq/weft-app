// Agents across projects: every open project's running agents as tabs; on a
// phone, the header's name, the dots and the list.
import { expect, test, type Page } from '@playwright/test';
import { CODEX, CODEX_NEW, DOCS, WEFT } from './atlas-fixtures';
import { FakeMachine, atlas } from './fake-machine';
import { openAgent } from './open';
import { person, signIn } from './seed';
import { pull, swipeLeft, swipeRight } from './touch';

const DOCS_CLAUDE = `${DOCS}-0`;

async function opened(page: Page, context: Parameters<typeof signIn>[0], more: (m: FakeMachine) => void = () => {}) {
  const machine = await FakeMachine.start();
  Object.assign(machine, atlas());
  more(machine);
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await openAgent(page, 'codex · health endpoint');
  await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(CODEX);
  return machine;
}

const tabs = (page: Page) => page.getByRole('navigation', { name: 'Tabs' });
/** The tabs' own buttons, without their ✕. */
const names = (page: Page) => tabs(page).locator('.tab-name');

test.describe('desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'a desktop');

  test('every open project\'s agents are tabs, in the tree\'s order; another project\'s opens without swapping them', async ({ page, context }) => {
    const machine = await opened(page, context);
    const all = ['■weft · claude', '●weft · codex', '●weft · codex', '●docs · claude'];
    await expect(names(page)).toHaveText(all);
    await expect(names(page).nth(1)).toHaveAttribute('aria-current', 'page');
    await tabs(page).getByRole('button', { name: 'docs · claude', exact: true }).click();
    await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(DOCS_CLAUDE);
    await expect(names(page)).toHaveText(all);
    await expect(tabs(page).getByRole('button', { name: 'docs · claude', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: 'Layout', exact: true })).toBeVisible();
    await machine.close();
  });

  test('a tab\'s ✕ is a button of its own, beside the tab: it hides the tab, the agent running on', async ({ page, context }) => {
    const machine = await opened(page, context);
    const docs = tabs(page).locator('.tab').filter({ hasText: 'docs · claude' });
    await expect(docs.getByRole('button')).toHaveCount(2);
    await expect(docs.locator('button button')).toHaveCount(0);
    await docs.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(names(page)).toHaveText(['■weft · claude', '●weft · codex', '●weft · codex']);
    await machine.close();
  });

  test('a tab\'s right click opens a browser\'s tab menu: close it, the others, or those to its right', async ({ page, context }) => {
    const machine = await opened(page, context);
    const menu = page.getByRole('menu');
    await names(page).nth(1).click({ button: 'right' });
    await expect(menu.getByRole('menuitem')).toHaveText(['Close tab', 'Close other tabs', 'Close tabs to the right']);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await names(page).nth(1).click({ button: 'right' });
    await menu.getByRole('menuitem', { name: 'Close tabs to the right' }).click();
    await expect(menu).toHaveCount(0);
    await expect(names(page)).toHaveText(['■weft · claude', '●weft · codex']);
    await names(page).nth(1).click({ button: 'right' });
    await expect(menu.getByRole('menuitem')).toHaveText(['Close tab', 'Close other tabs']);
    await menu.getByRole('menuitem', { name: 'Close other tabs' }).click();
    await expect(names(page)).toHaveText(['●weft · codex']);
    await machine.close();
  });
});

test.describe('phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'a phone');

  const top = (page: Page) => page.locator('.agent-head');
  const name = (page: Page) => page.locator('.agent-name');
  const dots = (page: Page) => page.locator('.agent-dot');

  test('the header names the agent by what it was asked, else its harness; the dots say where it is; no tabs, no split', async ({ page, context }) => {
    const machine = await opened(page, context);
    await expect(name(page)).toHaveText('●health endpoint▾');
    await expect(name(page)).toHaveAccessibleName('health endpoint');
    await expect(tabs(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Layout', exact: true })).toHaveCount(0);
    await expect(dots(page)).toHaveCount(4);
    await expect(dots(page).nth(1)).toHaveClass(/agent-dot--shown/);
    await expect(dots(page).nth(0)).toHaveClass(/agent-dot--needs-you/);
    await machine.close();
  });

  test('a swipe on the header or the dots opens the next or previous agent, and never scrolls the pane', async ({ page, context }) => {
    const machine = await opened(page, context);
    const reads = () => machine.of('read').length;
    const before = reads();
    await swipeLeft(top(page));
    await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(CODEX_NEW);
    await expect(name(page)).toHaveAccessibleName('codex');
    await expect(dots(page).nth(2)).toHaveClass(/agent-dot--shown/);
    await swipeLeft(page.locator('.agent-dots'));
    await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(DOCS_CLAUDE);
    await expect(name(page)).toHaveAccessibleName('claude');
    // Back goes to Weft's tree, whatever the agent's project.
    await expect(page.getByRole('button', { name: '‹ weft', exact: true })).toBeVisible();
    // The last one: nothing further.
    await swipeLeft(top(page));
    await page.waitForTimeout(200);
    expect(machine.of('watch').at(-1)?.agent).toBe(DOCS_CLAUDE);
    await swipeRight(top(page));
    await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(CODEX_NEW);
    // A finger pulling down on the header is no scroll of the pane's history.
    await pull(top(page), 200);
    await page.waitForTimeout(200);
    expect(reads()).toBe(before);
    expect(machine.of('keys')).toHaveLength(0);
    await machine.close();
  });

  test('the dots and the swipes follow this device\'s tab order: an agent started later comes last, after docs', async ({ page, context }) => {
    const machine = await opened(page, context);
    const later = `${WEFT}-3`;
    machine.agents = [...machine.agents, { agent: later, project: 'weft', harness: 'codex', title: 'Codex', turn: 'ready', running: true, since: Date.now() }];
    machine.send({ type: 'agents', agents: machine.agents });
    await expect(dots(page)).toHaveCount(5);
    await swipeLeft(top(page));
    await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(CODEX_NEW);
    await swipeLeft(top(page));
    await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(DOCS_CLAUDE);
    await swipeLeft(top(page));
    await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(later);
    await expect(dots(page).nth(4)).toHaveClass(/agent-dot--shown/);
    await expect(page.getByRole('button', { name: 'Layout', exact: true })).toHaveCount(0);
    await machine.close();
  });

  test('the name opens the list: each project, then its agents as the tree lists them, the one shown marked; a row opens it; a swipe down closes it', async ({ page, context }) => {
    const machine = await opened(page, context);
    await name(page).click();
    const list = page.getByRole('dialog', { name: 'Agents' });
    await expect(list.getByRole('heading')).toHaveText(['Agents', 'weft', 'docs']);
    const weft = list.getByRole('region', { name: 'weft' }).getByRole('button');
    await expect(weft).toHaveCount(6);
    expect(await weft.evaluateAll((rows) => rows.map((r) => r.getAttribute('aria-label')))).toEqual([
      'codex · no Ask yet',
      'claude · fix login',
      'codex · health endpoint',
      'claude · readme fix',
      'codex · lint pass',
      'claude · no Ask yet',
    ]);
    // As the tree draws them: a shape, what it was asked, then harness · state · time.
    await expect(weft.nth(1).locator('.agent-dot')).toHaveText('■');
    await expect(weft.nth(1).locator('.agent-about')).toContainText('claude · needs you · ');
    await expect(weft.nth(3).locator('.agent-dot')).toHaveText('□');
    await expect(list.locator('[aria-current="true"]')).toHaveAccessibleName('codex · health endpoint');
    await list.getByRole('region', { name: 'docs' }).getByRole('button').click();
    await expect(list).toHaveCount(0);
    await expect.poll(() => machine.of('watch').at(-1)?.agent).toBe(DOCS_CLAUDE);

    await name(page).click();
    await pull(list, 120);
    await expect(list).toHaveCount(0);
    await name(page).click();
    await page.locator('.sheet-backdrop').click({ position: { x: 20, y: 20 } });
    await expect(list).toHaveCount(0);
    expect(machine.of('watch').at(-1)?.agent).toBe(DOCS_CLAUDE);
    await machine.close();
  });
});
