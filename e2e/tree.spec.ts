// The list of projects: its agents and teams, what a click on each opens, and
// starting an agent from a project's +; on a phone, the agent shown among them.
import { agent, base, button, codex, expect, needs, open, permission, row, test, type At } from './app';
import { AGY, CLAUDE, CODEX, DOCS, WEFT, tab, told } from './sample';
import { pull, swipeLeft, swipeRight } from './touch';

const dot = (a: At, name: string) => row(a, name).locator('.agent-dot');
const said = (a: At, name: string) => row(a, name).locator('.agent-about');

test('an agent’s row says what it was asked, then its app, how it stands and when; a team is one row', async ({ begin }) => {
  const a = await begin(base((s) => void (s.sessions[CLAUDE] = told(CLAUDE, 'claude', { asks: [permission] }, needs('asks permission')))));
  await open(a);
  await expect(row(a, 'fix login · claude').locator('.agent-title')).toHaveText('fix login');
  await expect(said(a, 'fix login · claude')).toHaveText('claude · asks permission · Today 11:24');
  await expect(dot(a, 'fix login · claude')).toHaveText('■');
  await expect(dot(a, 'fix login · claude')).toHaveAttribute('data-needs-you', 'true');
  await expect(dot(a, 'health endpoint · codex')).toHaveText('●');
  await expect(dot(a, 'readme fix · antigravity')).toHaveText('○');
  await expect(dot(a, 'lint pass · grok')).toHaveText('□');
  await expect(row(a, 'game research')).toContainText('working');
  await expect(a.page.locator('.tree [data-needs-you="true"]')).toHaveCount(1);
});

test('the list follows its machine: a turn, a new session, and one that ended', async ({ begin }) => {
  const a = await begin();
  await open(a);
  a.machine.told(AGY, { turn: true }, { stands: { mark: 'works', said: 'running' } });
  await expect(dot(a, 'readme fix · antigravity')).toHaveText('●');
  const weft = a.machine.tree![0];
  weft.agents.rows = weft.agents.rows.filter((r) => r.agent !== CODEX).concat({ ...weft.agents.rows[1], agent: null, state: 'ended', turn: null });
  a.machine.send({ type: 'tree', tree: a.machine.tree });
  await expect(dot(a, 'health endpoint · codex')).toHaveText('□');
});

test('a folded project says how many wait in it, and this browser keeps it folded', async ({ begin }) => {
  const a = await begin(base((s) => void (s.sessions[CLAUDE] = told(CLAUDE, 'claude', { asks: [permission] }, needs('asks permission')))));
  await open(a);
  await row(a, 'weft').click({ position: { x: 60, y: 12 } });
  await expect(row(a, 'weft')).toHaveAttribute('aria-expanded', 'false');
  await expect(row(a, 'weft')).toContainText('■ 1');
  await expect(row(a, 'fix login · claude')).toHaveCount(0);
  expect(await a.page.evaluate(() => JSON.parse(localStorage.getItem('weft.folded')!))).toEqual(expect.arrayContaining(['weft', 'docs']));
});

test('a search finds agents and teams in every project, folded or not', async ({ begin }) => {
  const a = await begin();
  await open(a);
  const search = a.page.getByRole('searchbox', { name: 'Search agents and teams' });
  await search.fill('links');
  await expect(row(a, 'docs links · claude')).toBeVisible();
  await expect(a.page.locator('.tree-row--agent')).toHaveCount(1);
  await search.fill('game');
  await expect(row(a, 'game research')).toBeVisible();
  await expect(a.page.locator('.tree-row--agent')).toHaveCount(0);
  await search.fill('nothing like it');
  await expect(a.page.locator('.tree-next')).toContainText('nothing like it');
  await button(a, 'Clear the search').click();
  await expect(a.page.locator('.tree-row--agent')).toHaveCount(5);
});

test('a project’s + starts an agent there: one app that cannot start says why; the new one opens', async ({ begin }) => {
  const a = await begin();
  await open(a);
  await button(a, 'Start an agent in weft').click();
  const apps = a.page.getByRole('radiogroup');
  await expect(apps.getByRole('radio')).toHaveText([/claude/, /codex/, /antigravity/, /grok/]);
  await expect(apps.getByRole('radio', { name: /codex/ })).toBeDisabled();
  await expect(apps.getByRole('radio', { name: /codex/ })).toContainText('signed out');
  await expect(apps.getByRole('radio', { name: /claude/ })).toBeChecked();
  await apps.getByRole('radio', { name: /antigravity/ }).click();
  const agentId = `${WEFT}-9`;
  a.machine.onStart = (m) => {
    a.machine.agents = [...a.machine.agents, tab(agentId, 'weft', 'antigravity')];
    a.machine.sessions[agentId] = told(agentId, 'antigravity');
    a.machine.conversations[agentId] = [];
    return [{ type: 'agents', agents: a.machine.agents }, { type: 'session', agent: agentId, ...a.machine.sessions[agentId] }, { type: 'ok', req: m.req, agent: agentId }];
  };
  await button(a, 'Start').click();
  await expect.poll(() => a.machine.of('start')).toEqual([expect.objectContaining({ project: 'weft', harness: 'antigravity' })]);
  await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(agentId);
  await expect(a.page.locator('.message-input')).toBeVisible();
});

test('beside an open agent, starting another keeps it marked in the list', async ({ begin }) => {
  const a = await begin();
  test.skip(!a.wide, 'a phone has the page alone');
  await agent(a);
  await button(a, 'Start an agent in weft').click();
  await expect(button(a, 'Start')).toBeVisible();
  await expect(a.page.getByRole('treeitem', { name: 'fix login · claude' })).toHaveAttribute('aria-selected', 'true');
});

test('a start the machine refuses says why, and the page stays', async ({ begin }) => {
  const a = await begin();
  a.machine.onStart = (m) => [{ type: 'error', req: m.req, code: 'busy', message: 'claude could not start' }];
  await open(a);
  await button(a, 'Start an agent in weft').click();
  await button(a, 'Start').click();
  await expect(a.page.getByRole('alert')).toBeVisible();
  await expect(button(a, 'Start')).toBeVisible();
});

test('a project with no agent app to start says so', async ({ begin }) => {
  const a = await begin(base((s) => void (s.harnesses = [])));
  await open(a);
  await button(a, 'Start an agent in weft').click();
  await expect(a.page.getByRole('status')).toContainText('studio');
  await expect(button(a, 'Start')).toBeDisabled();
});

test('a list longer than the screen scrolls', async ({ begin }) => {
  const a = await begin(base((s) => {
    const r = s.tree[0].agents.rows;
    r.push(...Array.from({ length: 40 }, (_, n) => ({ ...r[3], session: `old-${n}`, title: `old work ${n}` })));
  }));
  await open(a);
  const last = row(a, 'old work 39 · grok');
  await expect(last).not.toBeInViewport();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
});

test.describe('a phone’s agent', () => {
  test.skip(({ isMobile }) => !isMobile, 'a phone');
  const name = (a: At) => a.page.locator('.agent-name');
  const dots = (a: At) => a.page.locator('.agent-dots .agent-dot');

  test('the header names it, the dots say where it is, and a swipe on either opens the next', async ({ begin }) => {
    const a = await begin(base((s) => void (s.sessions[CLAUDE] = told(CLAUDE, 'claude', { asks: [permission] }, needs('asks permission')))));
    await codex(a);
    await expect(name(a).locator('.agent-name-text')).toHaveText('health endpoint');
    await expect(dots(a)).toHaveCount(4);
    await expect(dots(a).nth(1)).toHaveClass(/agent-dot--shown/);
    await expect(dots(a).nth(0)).toHaveClass(/agent-dot--needs-you/);
    await swipeLeft(a.page.locator('.agent-head'));
    await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(AGY);
    await swipeLeft(a.page.locator('.agent-dots'));
    await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(DOCS);
    await swipeLeft(a.page.locator('.agent-head'));
    await a.page.waitForTimeout(200);
    expect(a.machine.of('follow').at(-1)?.agent).toBe(DOCS);
    await swipeRight(a.page.locator('.agent-head'));
    await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(AGY);
    await expect(a.page.getByRole('navigation', { name: 'Tabs' })).toHaveCount(0);
  });

  test('the name opens the list of agents, the one shown marked; a row opens it, a swipe down closes it', async ({ begin }) => {
    const a = await begin();
    await codex(a);
    await name(a).click();
    const list = a.page.getByRole('dialog', { name: 'Agents' });
    await expect(list.getByRole('heading')).toHaveText(['Agents', 'weft', 'docs']);
    await expect(list.getByRole('button', { name: 'health endpoint' })).toHaveAttribute('aria-current', 'true');
    await pull(list, 200);
    await expect(list).toHaveCount(0);
    await name(a).click();
    await list.getByRole('button', { name: 'docs links' }).click();
    await expect(list).toHaveCount(0);
    await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(DOCS);
    await button(a, '‹ docs').or(button(a, '‹ weft')).first().click();
    await expect(row(a, 'fix login · claude')).toBeVisible();
  });
});

test('its page comes back to the list by the browser’s Back', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  test.skip(a.wide, 'a phone');
  await a.page.goBack();
  await expect(row(a, 'fix login · claude')).toBeVisible();
});
