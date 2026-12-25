// History: a project's ended sessions and its Evals, those an earlier Weft
// made among them, which are only read.
import { base, button, expect, open, row, test, type At } from './app';
import { WEFT, tab, told } from './sample';

const history = async (a: At) => {
  await open(a);
  await row(a, 'History').click();
  await expect(a.page.locator('.done-row').nth(8)).toBeVisible();
};
const rows = (a: At) => a.page.locator('.done-row');
const LINT = '0199c0a8-3c4d-7e5f-8a61-72b3c4d5e6f7';

test('the list: ended sessions, and every Eval with how it came out', async ({ begin }) => {
  const a = await begin();
  await history(a);
  const list = a.page.getByRole('tree', { name: 'History' });
  await expect(list.locator('.tree-section-name')).toHaveText(['SESSIONS', 'EVALS']);
  await expect(row(a, 'lint pass · grok')).toContainText('ended');
  await expect(row(a, 'login redirect · claude')).toContainText('accepted · nothing found');
  await expect(row(a, 'retry the upload · codex')).toContainText('no decision · 2 found');
  await expect(row(a, 'sort the settings · codex').locator('.done-said')).toHaveText('stopped');
  await expect(row(a, 'health endpoint · codex')).toContainText('rejected · broke something · 1 found');
  await button(a, '‹ weft').click();
  await expect(row(a, 'fix login · claude')).toBeVisible();
});

test('a search looks through all of it, and through the sessions the list does not carry', async ({ begin }) => {
  const a = await begin(base((s) => {
    s.tree[0].agents.earlier = 60;
    s.reads.earlier.weft = Array.from({ length: 60 }, (_, n) => ({ ...s.tree[0].agents.rows[3], session: `e-${n}`, title: `older work ${n}` }));
  }));
  await history(a);
  await a.page.locator('.tree-row--earlier').click();
  await expect(rows(a).filter({ hasText: 'older work' })).toHaveCount(50);
  await a.page.locator('.tree-row--earlier').click();
  await expect(rows(a).filter({ hasText: 'older work' })).toHaveCount(60);
  await expect(a.page.locator('.tree-row--earlier')).toHaveCount(0);
  const search = a.page.locator('.done .tree-field');
  await search.fill('older work 59');
  await expect(rows(a)).toHaveCount(1);
  await search.fill('retry');
  await expect(rows(a)).toHaveCount(1);
  await expect(rows(a)).toContainText('retry the upload');
  await search.fill('not there');
  await expect(a.page.locator('.tree-next')).toContainText('not there');
});

test('an ended session shows its conversation; Resume brings back that one, by its id', async ({ begin }) => {
  const a = await begin();
  await history(a);
  await row(a, 'lint pass · grok').click();
  await expect(a.page.getByText('Clean. 4 unused imports and one needless clone are gone.')).toBeVisible();
  await expect(a.page.locator('.message-input')).toHaveCount(0);
  const back = `${WEFT}-9`;
  a.machine.onStart = (m) => {
    a.machine.agents = [...a.machine.agents, tab(back, 'weft', 'grok')];
    a.machine.sessions[back] = told(back, 'grok', { session: LINT });
    a.machine.conversations[back] = structuredClone(a.machine.conversations[`grok/${LINT}`]);
    return [{ type: 'agents', agents: a.machine.agents }, { type: 'session', agent: back, ...a.machine.sessions[back] }, { type: 'ok', req: m.req, agent: back }];
  };
  await button(a, 'Resume').click();
  await expect.poll(() => a.machine.of('start')).toEqual([expect.objectContaining({ project: 'weft', harness: 'grok', resume: LINT })]);
  await expect(a.page.locator('.message-input')).toBeVisible();
  await expect(a.page.getByText('Clean. 4 unused imports and one needless clone are gone.')).toBeVisible();
});

test('an ended session of a machine that does not say whether it goes on has Resume, and its last time alone', async ({ begin }) => {
  const a = await begin(base((s) => {
    const lint = s.tree[0].agents.rows[3];
    delete lint.started;
    delete lint.resumable;
  }));
  await open(a);
  await row(a, 'lint pass · grok').click();
  await expect(a.page.getByText('grok · Today 09:12', { exact: true })).toBeVisible();
  await button(a, 'Resume').click();
  await expect.poll(() => a.machine.of('start')).toEqual([expect.objectContaining({ project: 'weft', harness: 'grok', resume: LINT })]);
});

test('a session its app cannot bring back says why, with no Resume', async ({ begin }) => {
  const a = await begin(base((s) => void (s.tree[0].agents.rows[3].resumable = false)));
  await history(a);
  await row(a, 'lint pass · grok').click();
  await expect(a.page.getByText('Clean. 4 unused imports and one needless clone are gone.')).toBeVisible();
  await expect(a.page.getByRole('button', { name: 'Resume', exact: true })).toHaveCount(0);
  await expect(a.page.locator('.ask-hint')).toBeVisible();
});

test('an Eval from an earlier Weft says so and is read, and nothing on it acts', async ({ begin }) => {
  const a = await begin();
  await history(a);
  await row(a, 'health endpoint · codex').click();
  await expect(a.page.getByRole('note')).toContainText('An earlier Weft made this Eval.');
  const steps = a.page.locator('.workflow .step');
  await expect(steps).toHaveCount(4);
  const before = a.machine.heard.filter((m) => !['read', 'ping', 'follow', 'seen'].includes(String(m.type))).length;
  for (const act of ['Ask', 'Eval', 'Seal', 'Proceed', 'Resume', 'Follow up']) await expect(a.page.getByRole('button', { name: act, exact: true })).toHaveCount(0);
  // Its Seal: the decision, and whether the receipt still holds.
  await steps.nth(3).click();
  await expect(a.page.getByText('Seal · rejected').first()).toBeVisible();
  await expect(a.page.locator('.detail-line--good')).toBeVisible();
  expect(a.machine.heard.filter((m) => !['read', 'ping', 'follow', 'seen'].includes(String(m.type)))).toHaveLength(before);
});

test('a read that fails says so and can be tried again', async ({ begin }) => {
  const a = await begin();
  let fail = true;
  a.machine.onRead = (m) => (m.what === 'past' && fail ? { type: 'error', req: m.req, code: 'unreadable', message: 'the folder is not there' } : null);
  await open(a);
  await row(a, 'History').click();
  await expect(a.page.getByText(/Unreadable/)).toBeVisible();
  fail = false;
  await button(a, 'Try again').click();
  await expect(row(a, 'login redirect · claude')).toBeVisible();
});
