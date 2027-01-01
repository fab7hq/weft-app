// The list of projects: its agents and teams, what a click on each opens, and
// starting an agent from a project's +; on a phone, the agent shown among them.
import { agent, base, button, codex, expect, needs, open, permission, row, test, type At } from './app';
import { AGY, CLAUDE, CODEX, DOCS, WEFT, tab, told } from './sample';
import { readyView } from './teams';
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
  const apps = a.page.locator('.start-list');
  await expect(apps.getByRole('radio')).toHaveText([/claude/, /Personal/, /codex/, /antigravity/, /grok/]);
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

test('an agent starts as the account its machine picks, or the one chosen', async ({ begin }) => {
  const a = await begin();
  const one = (id: string, name: string, not_ready: string | null = null) => ({ id, name, state: not_ready ? 'signed_out' : 'ready', not_ready });
  Object.assign(a.machine.apps[0], { state: 'ready', accounts: [one('own', 'Personal'), one('x', 'Work'), one('y', 'Old', 'settings.apps.signed_out')], picks: { weft: 'x' } });
  a.machine.onStart = (m) => [{ type: 'error', req: m.req, code: 'busy', message: 'busy' }];
  await open(a);
  await button(a, 'Start an agent in weft').click();
  const accounts = a.page.getByRole('radiogroup', { name: 'Account' }).getByRole('radio');
  await expect(accounts).toHaveText([/Personal/, /Work/, /Old.*signed out/]);
  await expect(accounts.nth(1)).toBeChecked();
  await expect(accounts.nth(2)).toBeDisabled();
  await button(a, 'Start').click();
  await accounts.nth(0).click();
  await button(a, 'Start').click();
  await expect.poll(() => a.machine.of('start').map((m) => m.account)).toEqual(['x', 'own']);
  await a.page.getByRole('radio', { name: /antigravity/ }).click();
  await expect(a.page.getByRole('radiogroup', { name: 'Account' })).toHaveCount(0);
});

test('an agent is called by its account when its app has several', async ({ begin }) => {
  const a = await begin();
  const id = a.machine.agents[0].agent;
  a.machine.agents = a.machine.agents.map((x) => (x.agent === id ? { ...x, called: 'claude Work', account: 'x' } : x));
  for (const p of a.machine.tree) for (const s of p.agents.rows) if (s.agent === id) s.called = 'claude Work';
  await open(a);
  await a.page.getByRole('treeitem', { name: 'fix login · claude Work' }).click();
  // A phone's field names the app; beside the list it names the agent, as its tab does.
  await expect(a.page.locator('.message-input')).toHaveAttribute('placeholder', a.wide ? 'Message fix login…' : /claude Work/);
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

const closing = (a: At) => a.page.getByRole('dialog', { name: 'Close weft?' });
const asksToClose = async (a: At, project = 'weft') => {
  await button(a, `More for ${project}`).click();
  await a.page.getByRole('menu').getByRole('menuitem', { name: `Close ${project}…` }).click();
};

test('closing a project lists the agents and teams that stop, and it goes once its machine has closed it', async ({ begin }) => {
  const a = await begin();
  await open(a);
  await asksToClose(a);
  await expect(closing(a).getByRole('listitem')).toHaveText([/fix login.*ready/, /health endpoint.*working|health endpoint.*running/, /readme fix.*ready/, /game research.*working/]);
  await expect(closing(a)).toContainText('Teams start on their own again once you open it on the desktop.');
  await expect(row(a, 'weft')).toHaveAttribute('aria-expanded', 'true');
  await closing(a).getByRole('button', { name: 'Cancel' }).click();
  await expect(closing(a)).toHaveCount(0);
  expect(a.machine.of('act')).toEqual([]);
  await asksToClose(a);
  await closing(a).getByRole('button', { name: 'Stop and close' }).click();
  await expect.poll(() => a.machine.of('act')).toEqual([expect.objectContaining({ act: 'close', project: 'weft' })]);
  await expect(row(a, 'weft')).toHaveCount(0);
  await expect(closing(a)).toHaveCount(0);
  await expect(row(a, 'docs')).toBeVisible();
});

test('a project where nothing runs closes without a list', async ({ begin }) => {
  const a = await begin(base((s) => {
    s.weaves.weft = [{ ...readyView(), running: false }];
    s.agents = s.agents.filter((x) => x.project !== 'weft');
    s.tree[0].agents.rows = s.tree[0].agents.rows.filter((r) => r.state === 'ended');
  }));
  await open(a);
  await asksToClose(a);
  await expect(closing(a)).toContainText('Nothing is deleted.');
  await expect(closing(a).getByRole('listitem')).toHaveCount(0);
  await closing(a).getByRole('button', { name: 'Close it' }).click();
  await expect.poll(() => a.machine.of('act')).toEqual([expect.objectContaining({ act: 'close', project: 'weft' })]);
});

test('a close the machine refuses says why, and the project stays', async ({ begin }) => {
  const a = await begin();
  a.machine.onAct = (m) => [{ type: 'error', req: m.req, code: 'older', message: 'an older weft' }];
  await open(a);
  await asksToClose(a);
  await closing(a).getByRole('button', { name: 'Stop and close' }).click();
  await expect(closing(a).getByRole('alert')).toBeVisible();
  await expect(closing(a).getByRole('button', { name: 'Stop and close' })).toBeEnabled();
  await closing(a).getByRole('button', { name: 'Cancel' }).click();
  await expect(row(a, 'weft')).toBeVisible();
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
    const list = a.page.getByRole('dialog', { name: 'Agents and teams' });
    await expect(list.getByRole('heading')).toHaveText(['Agents and teams', 'weft', 'docs']);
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

test.describe('a phone’s quick list', () => {
  test.skip(({ isMobile }) => !isMobile, 'a phone');
  const list = (a: At) => a.page.getByRole('dialog', { name: 'Agents and teams' });

  test('it has the agents and teams that are on; what ended or stopped is in the full list alone', async ({ begin }) => {
    const a = await begin(base((s) => void (s.weaves.weft = [readyView(), { ...readyView(), weave: 'old-team', running: false }])));
    await open(a);
    await expect(row(a, 'lint pass · grok')).toBeVisible();
    await expect(row(a, 'old team')).toBeVisible();
    await row(a, 'health endpoint · codex').click();
    await a.page.locator('.agent-name').click();
    await expect(list(a)).toContainText('game research');
    await expect(list(a)).toContainText('fix login');
    await expect(list(a)).not.toContainText('lint pass');
    await expect(list(a)).not.toContainText('old team');
  });

  test('a team’s name opens it too, and it goes from a team to an agent and back', async ({ begin }) => {
    const a = await begin();
    await open(a);
    await row(a, 'game research').click();
    await expect(a.page.locator('.team-rows')).toBeVisible();
    await a.page.locator('.agent-name').click();
    await list(a).getByRole('button', { name: 'docs links' }).click();
    await expect(list(a)).toHaveCount(0);
    await expect.poll(() => a.machine.of('follow').at(-1)?.agent).toBe(DOCS);
    await a.page.locator('.agent-name').click();
    await list(a).getByText('game research').first().click();
    await expect(list(a)).toHaveCount(0);
    await expect(a.page.locator('.team-rows')).toBeVisible();
  });
});

test('its page comes back to the list by the browser’s Back', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  test.skip(a.wide, 'a phone');
  await a.page.goBack();
  await expect(row(a, 'fix login · claude')).toBeVisible();
});

test('the keyboard goes through the list, opens a team, and works a dialog', async ({ begin }) => {
  const a = await begin();
  await open(a);
  const { page } = a;
  const on = page.locator(':focus');
  await row(a, 'weft').focus();
  await page.keyboard.press('ArrowDown');
  await expect(on).toHaveClass(/tree-row/);
  await expect(row(a, 'weft')).not.toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.locator('.tree [role="treeitem"]').first()).toBeFocused();
  // Its menu, and the question that comes from it: the safe choice has the keyboard, and Tab stays in it.
  const more = page.getByRole('button', { name: 'More for weft' }).first();
  await more.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await expect(on).toHaveAttribute('role', 'menuitem');
  await page.keyboard.press('Enter');
  const sure = page.locator('.sure');
  await expect(sure.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(sure.locator('.sure-act').last()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(sure.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sure).toHaveCount(0);
  await row(a, 'game research').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('.team-wk').first()).toBeVisible();
});
