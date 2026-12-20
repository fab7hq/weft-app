// Panes and tabs, on a desktop: a split moves the tab shown; a tab dragged
// lands on a bar, a pane's edge or its middle; four panes at most; a window
// too small shows the pane the person is in; the layout is this browser's.
import type { Locator, Page } from '@playwright/test';
import { base, expect, field, open, row, test, type At } from './app';
import { AGY, CODEX, DOCS, tab as agentTab, told } from './sample';

test.skip(({ isMobile }) => isMobile, 'a desktop');

const boxes = (a: At) => a.page.locator('.pane-box');
const pane = (a: At, name: string) => a.page.getByRole('region', { name, exact: true });
const tabs = (where: Page | Locator) => where.getByRole('navigation', { name: 'Tabs' });
const names = (where: Page | Locator) => tabs(where).locator('.tab-name');
const tab = (where: Page | Locator, name: string) => names(where).filter({ hasText: name });
const ALL = ['○weft · claude', '●weft · codex', '○weft · antigravity', '○docs · claude'];

async function opened(a: At): Promise<At> {
  await open(a);
  await row(a, 'health endpoint · codex').click();
  await expect(names(a.page)).toHaveText(ALL);
  return a;
}
/** An item of the layout menu, for the pane the person is in: one named is clicked first. */
async function layout(a: At, item: string, where?: Locator) {
  if (where) await where.locator('.tab-name[data-shown="true"]').first().click();
  await a.page.getByRole('button', { name: 'Layout', exact: true }).first().click();
  await a.page.getByRole('menuitem', { name: item, exact: true }).click();
}
const followed = (a: At) => {
  const f = a.machine.of('follow').at(-1) ?? {};
  return [f.agent, ...((f.also as { agent: string }[]) ?? []).map((x) => x.agent)].filter(Boolean).sort();
};

test('every open project’s agents are tabs; ✕ hides one and leaves its agent running', async ({ begin }) => {
  const a = await opened(await begin());
  await expect(tab(a.page, 'weft · codex')).toHaveAttribute('aria-current', 'page');
  await tabs(a.page).locator('.tab', { hasText: 'docs · claude' }).getByRole('button', { name: 'Close' }).click();
  await expect(names(a.page)).toHaveText(ALL.slice(0, 3));
  expect(a.machine.of('session')).toHaveLength(0);
});

test('a tab’s right click closes it, the others, or those to its right', async ({ begin }) => {
  const a = await opened(await begin());
  const menu = a.page.getByRole('menu');
  await names(a.page).nth(1).click({ button: 'right' });
  await a.page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await names(a.page).nth(1).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Close tabs to the right' }).click();
  await expect(names(a.page)).toHaveText(ALL.slice(0, 2));
  await names(a.page).nth(1).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Close other tabs' }).click();
  await expect(names(a.page)).toHaveText([ALL[1]]);
});

test('Split right moves the tab shown to a new pane; one message field, for the agent in front', async ({ begin }) => {
  const a = await opened(await begin());
  await tab(a.page, 'docs · claude').click();
  await layout(a, 'Split right');
  const [left, right] = [boxes(a).first(), pane(a, 'docs · claude')];
  await expect(boxes(a)).toHaveCount(2);
  await expect(right).toHaveClass(/pane-box--current/);
  await expect(names(left)).toHaveText(ALL.slice(0, 3));
  expect((await left.boundingBox())!.x).toBeLessThan((await right.boundingBox())!.x);
  await expect(a.page.locator('.message-input')).toHaveCount(1);
  await field(a).fill('to docs');
  await a.page.getByRole('button', { name: 'Send' }).click();
  await expect.poll(() => a.machine.of('text').at(-1)).toMatchObject({ agent: DOCS, text: 'to docs' });
  // Both are followed, and each shows its own.
  const other = (await left.locator('.tab-name[data-shown="true"]').textContent())!.includes('antigravity') ? AGY : CODEX;
  await expect.poll(() => followed(a)).toEqual([DOCS, other].sort());
  a.machine.grow(DOCS, [{ id: '9.0', kind: 'agent', at: 0, text: 'right grew' }]);
  a.machine.grow(other, [{ id: '9.0', kind: 'agent', at: 0, text: 'left grew' }]);
  await expect(right.getByText('right grew')).toBeVisible();
  await expect(left.getByText('left grew')).toBeVisible();
  await expect(left.getByText('right grew')).toHaveCount(0);
  // A row shows its agent in the pane that holds it.
  await row(a, 'fix login · claude').click();
  await expect(left).toHaveClass(/pane-box--current/);
  await expect(field(a)).toHaveAttribute('placeholder', 'Message weft · claude…');
  await expect(row(a, 'fix login · claude')).toHaveAttribute('aria-selected', 'true');
  await layout(a, 'Join all panes');
  await expect(boxes(a)).toHaveCount(1);
  await expect(names(a.page)).toHaveText(ALL);
});

test('four panes at most; three side by side have no room; a pane of one agent does not split', async ({ begin }) => {
  const extra = 'a1b2c3d4e5f6-1';
  const a = await begin(base((s) => {
    s.agents.push(agentTab(extra, 'docs', 'codex'));
    s.sessions[extra] = told(extra, 'codex');
  }));
  await open(a);
  await row(a, 'health endpoint · codex').click();
  await layout(a, 'Split right');
  await layout(a, 'Split down', boxes(a).nth(1));
  await expect(a.page.getByText('A split needs two agents in the pane.')).toBeVisible();
  await layout(a, 'Split right', boxes(a).first());
  await expect(a.page.getByText('No room for another pane here.')).toBeVisible();
  await layout(a, 'Split down', boxes(a).first());
  await expect(boxes(a)).toHaveCount(3);
  const full = () => boxes(a).filter({ has: a.page.locator('.tab:nth-child(2)') }).first();
  // A second agent in the pane on the right, so that it can split too.
  const right = boxes(a).last();
  const r = (await right.boundingBox())!;
  await names(full()).first().dragTo(right, { targetPosition: { x: r.width / 2, y: r.height / 2 } });
  await expect(names(right)).toHaveCount(2);
  await layout(a, 'Split down', right);
  await expect(boxes(a)).toHaveCount(4);
  await expect.poll(() => followed(a).length).toBe(4);
  const before = await names(a.page).allTextContents();
  await layout(a, 'Split right', full());
  await expect(a.page.getByText('Four panes at most. Move a tab into another pane, or Join all panes.')).toBeVisible();
  expect(await names(a.page).allTextContents()).toEqual(before);
});

test('a window too small shows the pane the person is in, alone; the layout comes back, and after a reload too', async ({ begin }) => {
  const a = await opened(await begin());
  await tab(a.page, 'docs · claude').click();
  await layout(a, 'Split right');
  await expect(boxes(a)).toHaveCount(2);
  await a.page.setViewportSize({ width: 900, height: 720 });
  await expect(boxes(a)).toHaveCount(1);
  await expect(pane(a, 'docs · claude')).toBeVisible();
  await a.page.setViewportSize({ width: 1280, height: 720 });
  await expect(boxes(a)).toHaveCount(2);
  await a.page.reload();
  await expect(boxes(a)).toHaveCount(2);
  await expect(pane(a, 'docs · claude')).toBeVisible();
});

test('a tab dragged: along its bar, onto a pane’s edge, into its middle; the last out of a pane closes it', async ({ begin }) => {
  const a = await opened(await begin());
  await tab(a.page, 'docs · claude').dragTo(tab(a.page, 'weft · claude'), { targetPosition: { x: 4, y: 10 } });
  await expect(names(a.page)).toHaveText([ALL[3], ...ALL.slice(0, 3)]);
  const box = (await boxes(a).first().boundingBox())!;
  await tab(a.page, 'docs · claude').dragTo(boxes(a).first(), { targetPosition: { x: box.width - 20, y: box.height / 2 } });
  await expect(boxes(a)).toHaveCount(2);
  const right = pane(a, 'docs · claude');
  await expect(right).toHaveClass(/pane-box--current/);
  const r = (await right.boundingBox())!;
  await tab(a.page, 'weft · claude').dragTo(right, { targetPosition: { x: r.width / 2, y: r.height / 2 } });
  await expect(names(boxes(a).nth(1))).toHaveText([ALL[3], ALL[0]]);
  for (const name of ['docs · claude', 'weft · claude']) {
    const l = (await boxes(a).first().boundingBox())!;
    await tab(a.page, name).dragTo(boxes(a).first(), { targetPosition: { x: l.width / 2, y: l.height / 2 } });
  }
  await expect(boxes(a)).toHaveCount(1);
});

test('a machine that shows one agent at a time has no layout to choose', async ({ begin }) => {
  const a = await begin();
  a.machine.panes = 1;
  await opened(a);
  await expect(a.page.getByRole('button', { name: 'Layout', exact: true })).toHaveCount(0);
});

test('the list hides and shows; this browser keeps it, and shows it while no agent is open', async ({ begin }) => {
  const a = await opened(await begin());
  const list = a.page.locator('.tree-side');
  await a.page.getByRole('button', { name: 'Hide the list' }).click();
  await expect(list).toHaveCount(0);
  await a.page.reload();
  await expect(boxes(a)).toHaveCount(1);
  await expect(list).toHaveCount(0);
  await a.page.getByRole('button', { name: 'Show the list' }).click();
  await expect(list).toBeVisible();
  await row(a, 'History').click();
  await expect(a.page.getByRole('button', { name: /^(Hide|Show) the list$/ })).toHaveCount(0);
});

test('the browser’s own shortcuts stay its own, and letters typed outside a field do nothing', async ({ begin }) => {
  const a = await opened(await begin());
  const free = a.page.evaluate(() => new Promise<boolean>((done) => addEventListener('keydown', (e) => setTimeout(() => done(e.defaultPrevented)), { once: true })));
  await a.page.locator('.convo-scroll').click({ position: { x: 5, y: 5 } });
  await a.page.keyboard.press('Meta+Shift+K');
  expect(await free).toBe(false);
  const before = a.machine.heard.filter((m) => m.type !== 'ping').length;
  await a.page.keyboard.type('asev');
  await a.page.waitForTimeout(200);
  expect(a.machine.heard.filter((m) => m.type !== 'ping')).toHaveLength(before);
});
