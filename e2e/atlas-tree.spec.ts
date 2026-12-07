// The tree (M11.1, D11.1; M2.1–M2.5, M2.8, M7.1, D2.x): AGENTS, every session
// weftd holds, and WORK, a row per unit of work; the bar's acts follow the
// selection; the earlier sealed units unfold a page at a time. On the phone
// and the desktop.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { FakeMachine, agent, atlas, project, sessionOf, type Project, type Session, reportOf } from './fake-machine';
import { CLAUDE, README_SESSION, at, large } from './atlas-fixtures';
import { row, wideOf } from './open';
import { person, signIn } from './seed';

async function opened(page: Page, context: BrowserContext, sample: Partial<ReturnType<typeof atlas>> = atlas(), shown = page.getByRole('tree', { name: 'Work' })) {
  const machine = await FakeMachine.start();
  Object.assign(machine, sample);
  machine.onAct = (m) => [
    { type: 'pending', id: 'pnd_1', agent: CLAUDE, what: 'Eval this work?', why: 'The agent will run the judges.', text: '/rf:eval debate' },
    { type: 'ok', req: m.req, pending: 'pnd_1' },
  ];
  await signIn(context, person('octo', [{ name: 'studio', address: machine.address }]));
  await page.goto('/');
  await expect(shown).toBeVisible();
  return machine;
}

// An agent's time carries its day on the device's clock: the samples' day, in UTC.
test.use({ timezoneId: 'UTC' });
const onTheSamplesDay = (page: Page) => page.clock.setFixedTime(at(12, 0));

const bar = (page: Page, name: string) => page.locator('.tree-bar .tree-acts').getByRole('button', { name, exact: true });
const said = (page: Page) => page.locator('.tree-bar .tree-said');
const empty = (ask: Project['ask'], setup: Project['setup'] = null): Project[] => [{ ...project('weft', []), ask, setup }];
const noneDisabled = (page: Page) => expect(page.locator('button:disabled, input:disabled, textarea:disabled, select:disabled')).toHaveCount(0);

test('M11.12 D11.12: AGENTS and WORK, as the cards draw them: an agent on two lines, its name then harness · state · time, amber only for an agent that needs you', async ({ page, context }) => {
  await onTheSamplesDay(page);
  const machine = await opened(page, context);
  // Open, a project says nothing more of itself; its rows say it.
  // ⋯ opens the project's own settings (M9.12, D9.12).
  await expect(row(page, 'weft')).toHaveText('▾weft⋯+');
  await expect(page.locator('.tree-section')).toHaveText(['TEAMS', 'AGENTS', 'WORK', 'TEAMS', 'AGENTS', 'WORK']);
  const agents = page.locator('.tree-row--agent');
  await expect(agents).toHaveCount(7);
  const read = (i: number) => agents.nth(i).evaluate((e) => ['.agent-dot', '.agent-title', '.agent-about'].map((c) => e.querySelector(c)?.textContent ?? null));
  const state = (i: number) => agents.nth(i).locator('.agent-dot').getAttribute('aria-label');
  // An agent nothing has named shows its harness, and its second line leaves the harness out.
  expect(await read(0)).toEqual(['●', 'codex', 'running · Today 11:31']);
  expect(await state(0)).toBe('working');
  expect(await read(1)).toEqual(['■', 'fix login', 'claude · needs you · Today 11:29']);
  expect(await state(1)).toBe('needs you');
  expect(await read(2)).toEqual(['●', 'health endpoint', 'codex · running · Today 10:52']);
  expect(await state(2)).toBe('turn ended');
  expect(await read(3)).toEqual(['□', 'readme fix', 'claude · ended · Today 09:12']);
  expect(await read(4)).toEqual(['□', 'lint pass', 'codex · ended · Today 08:30']);
  expect(await read(5)).toEqual(['□', 'claude', 'ended · Today 08:02']);
  expect(await state(5)).toBe('ended');
  // The turn's own words stay off the rows.
  for (const word of ['working', 'turn ended', 'no Ask yet']) await expect(page.locator('.tree').getByText(word, { exact: true })).toHaveCount(0);
  await expect(row(page, 'Earlier sessions')).toHaveText(/^▸ Earlier sessions\s*12$/);
  // WORK: a row per unit, its title, its harness and one status; no rounds.
  const status = (name: string) => row(page, name).locator('.work-status');
  await expect(status('fix login')).toHaveText('asked');
  await expect(status('health endpoint')).toHaveText('evaluated');
  await expect(status('health endpoint')).toHaveClass(/needs/);
  await expect(status('telemetry')).toHaveText('asking');
  await expect(status('readme fix')).toHaveText('sealed · accepted');
  await expect(row(page, 'health endpoint').locator('.work-harness')).toHaveText('codex');
  for (const round of ['Open', 'Eval 3', 'Sealed', 'build number']) await expect(row(page, round)).toHaveCount(0);
  await expect(row(page, '4 sealed earlier')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Notifications 1', exact: true })).toBeVisible();
  // Only an agent that waits for you is amber: its square.
  await expect(page.locator('[data-needs-you]')).toHaveText(['■']);
  await expect(agents.nth(1).locator('.agent-dot')).toHaveClass(/needs/);
  // Folded, a project says what waits in it.
  await row(page, 'weft').click();
  await expect(row(page, 'weft')).toHaveText('▸weft■ 1⋯+');
  for (const outside of ['in Weft', 'outside']) await expect(page.getByText(outside)).toHaveCount(0);
  await machine.close();
});

test('M11.1 D11.1: the bar follows the selection; an act that does not apply says why, and nothing is disabled', async ({ page, context }) => {
  const sample = atlas();
  const machine = await opened(page, context, sample);
  const wide = wideOf(page);
  // An agent: Ask goes to it; Eval and Seal say what to select.
  await row(page, 'claude · fix login').click();
  if (wide) await expect(page.getByLabel("The agent's screen")).toBeVisible();
  await expect(row(page, 'claude · fix login')).toHaveAttribute('aria-selected', 'true');
  await bar(page, 'Eval').click();
  await expect(said(page)).toHaveText('Select a work to Eval it.');
  await bar(page, 'Seal').click();
  await expect(said(page)).toHaveText('Select a work to Seal it.');
  await bar(page, 'Ask').click();
  const sheet = page.getByRole('dialog', { name: 'What do you want done?' });
  await expect(sheet.getByRole('button', { name: /^SEND TO/ })).toHaveAccessibleName('SEND TO weft · claude');
  await sheet.getByRole('button', { name: 'Cancel', exact: true }).click();
  if (!wide) await expect(page.getByRole('tree')).toBeVisible();

  // A unit of work: Eval names it; Seal says why until an Eval has judged it.
  await row(page, 'fix login').click();
  if (wide) await page.getByRole('region', { name: 'fix login' }).waitFor();
  await bar(page, 'Seal').click();
  await expect(said(page)).toHaveText('No Eval of this work yet: Eval starts one.');
  await bar(page, 'Eval').click();
  await expect.poll(() => machine.of('act')).toEqual([expect.objectContaining({ act: 'eval', project: 'weft', unit: 'ask_1' })]);
  await page.getByRole('dialog', { name: 'Eval this work?' }).getByRole('button', { name: 'Cancel', exact: true }).click();

  // A judged unit: Seal names it.
  await row(page, 'health endpoint').click();
  if (wide) await page.getByRole('region', { name: 'health endpoint' }).waitFor();
  await bar(page, 'Seal').click();
  // Seal is its own dialog, naming the work: nothing is sent until its Seal.
  await expect(page.getByRole('dialog', { name: 'Seal this work?' })).toContainText('health endpoint');
  expect(machine.of('act')).toHaveLength(1);
  await page.getByRole('dialog', { name: 'Seal this work?' }).getByRole('button', { name: 'Cancel', exact: true }).click();

  // An ended session: Ask says to resume it.
  await row(page, 'claude · readme fix').click();
  if (wide) await page.getByRole('region', { name: /^claude · 3f9c2b71/ }).waitFor();
  await bar(page, 'Ask').click();
  await expect(said(page)).toHaveText('claude has ended: resume this session to Ask it.');
  await noneDisabled(page);

  // A unit the machine says cannot be sealed keeps its act, and says why.
  await row(page, 'readme fix').click();
  await bar(page, 'Seal').click();
  await expect(said(page)).toHaveText('readme fix is closed. Follow up asks again.');
  expect(machine.of('act')).toHaveLength(1);
  await noneDisabled(page);
  await machine.close();
});

test('M11.1 D11.1: a session run by another program reads the same; Ask on it says why', async ({ page, context }) => {
  const sample = atlas();
  // codex no Ask yet runs in a terminal: no pane holds it.
  Object.assign(sample.tree[0].agents.rows[0], { agent: null });
  const machine = await opened(page, context, sample);
  await expect(row(page, 'codex · no Ask yet').locator('.agent-dot')).toHaveAttribute('aria-label', 'working');
  await row(page, 'codex · no Ask yet').click();
  await bar(page, 'Ask').click();
  await expect(said(page)).toHaveText("codex runs in another program: Weft can't show it or type into it.");
  await machine.close();
});

/** The machine's Eval dialog, read by the harness the act names, else by the work's own. */
function evalDialogs(machine: FakeMachine): void {
  let n = 0;
  machine.onAct = (m) => {
    const id = `pnd_e${++n}`;
    const by = m.start === 'codex' ? 'Codex' : 'Claude Code';
    return [
      { type: 'pending', id, agent: '', what: 'Eval this work?', why: `fix login · 1 Ask\n${by} reads the whole change against what you asked, and reads again only where it is unsure.\nNothing is typed into the agent's pane.`, text: '', go: { word: 'act.eval', warn: false } },
      { type: 'ok', req: m.req, pending: id },
    ];
  };
}

test('17.3: Read by starts on the work\'s latest agent and lists every harness the project starts; a pick stages the dialog again, and only Eval runs it', async ({ page, context }) => {
  const machine = await opened(page, context);
  evalDialogs(machine);
  await row(page, 'fix login').click();
  await bar(page, 'Eval').click();
  const dialog = page.getByRole('dialog', { name: 'Eval this work?' });
  const pick = dialog.locator('#read-by');
  await expect(pick).toHaveValue('claude');
  await expect(pick.locator('option')).toHaveText(['Claude Code', 'Codex']);
  await expect(dialog.locator('.pending-read-note')).toHaveText('the work’s latest agent');
  await pick.selectOption('codex');
  await expect.poll(() => machine.of('act')).toEqual([
    expect.objectContaining({ act: 'eval', project: 'weft', unit: 'ask_1' }),
    expect.objectContaining({ act: 'eval', project: 'weft', unit: 'ask_1', start: 'codex' }),
  ]);
  expect(machine.of('act')[0]).not.toHaveProperty('start');
  // The dialog it replaces is cancelled; the new one says who reads.
  await expect.poll(() => machine.of('resolve')).toEqual([expect.objectContaining({ pending: 'pnd_e1', yes: false })]);
  await expect(dialog.getByText(/^Codex reads the whole change/)).toBeVisible();
  await expect(pick).toHaveValue('codex');
  await expect(dialog.locator('.pending-read-note')).toHaveCount(0);
  // Back to the work's own: the act names no harness.
  await pick.selectOption('claude');
  await expect.poll(() => machine.of('act')).toHaveLength(3);
  expect(machine.of('act')[2]).not.toHaveProperty('start');
  await expect(dialog.getByText(/^Claude Code reads the whole change/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Eval', exact: true }).click();
  await expect.poll(() => machine.of('resolve').at(-1)).toEqual(expect.objectContaining({ pending: 'pnd_e3', yes: true }));
  await machine.close();
});

test('17.3: Read by starts on the harness Settings route Evals to, and says so', async ({ page, context }) => {
  const machine = await opened(page, context);
  machine.settings = { ...machine.settings, effective: { routing: { eval: 'codex' } } };
  evalDialogs(machine);
  await row(page, 'fix login').click();
  await bar(page, 'Eval').click();
  const dialog = page.getByRole('dialog', { name: 'Eval this work?' });
  await expect(dialog.locator('#read-by')).toHaveValue('codex');
  await expect(dialog.locator('.pending-read-note')).toHaveText('set in Settings');
  await machine.close();
});

test('D11.1: the bar names the selection; Ask, Eval and Seal are in the bar only, never on a row', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop', 'a desktop');
  await onTheSamplesDay(page);
  const machine = await opened(page, context);
  await expect(page.locator('.tree-selected')).toHaveCount(0);
  await expect(page.locator('.tree-row button.row-act, .tree-row .row-act')).toHaveCount(0);
  await row(page, 'claude · fix login').click();
  await expect(page.locator('.tree-selected')).toHaveText('selected: claude · Today 11:29');
  await bar(page, 'Ask').click();
  await expect(page.getByRole('dialog', { name: 'What do you want done?' }).getByRole('button', { name: /^SEND TO/ })).toHaveAccessibleName('SEND TO weft · claude');
  await page.getByRole('dialog', { name: 'What do you want done?' }).getByRole('button', { name: 'Cancel', exact: true }).click();
  await row(page, 'fix login').click();
  await expect(page.locator('.tree-selected')).toHaveText('selected: fix login');
  await bar(page, 'Eval').click();
  await expect.poll(() => machine.of('act')).toEqual([expect.objectContaining({ act: 'eval', project: 'weft', unit: 'ask_1' })]);
  await page.getByRole('dialog', { name: 'Eval this work?' }).getByRole('button', { name: 'Cancel', exact: true }).click();
  await row(page, 'claude · readme fix').click();
  await expect(page.locator('.tree-selected')).toHaveText('selected: claude · ended Today 09:12');
  await machine.close();
});

test('M11.1 D11.1: › on a session and a unit of work open their Details', async ({ page, context }) => {
  const machine = await opened(page, context);
  const wide = wideOf(page);
  if (wide) await row(page, 'claude · readme fix').click();
  else await row(page, 'claude · readme fix').getByRole('button', { name: /^Details of/ }).click();
  await expect(page.getByRole('region', { name: /^claude · 3f9c2b71…a21e$/ })).toBeVisible();
  await expect.poll(() => machine.of('read').at(-1)).toEqual(expect.objectContaining({ what: 'session', project: 'weft', session: README_SESSION }));
  if (!wide) await page.goBack();
  if (wide) await row(page, 'health endpoint').click();
  else await row(page, 'health endpoint').getByRole('button', { name: 'Details of health endpoint' }).click();
  await expect(page.getByRole('region', { name: 'health endpoint' })).toBeVisible();
  expect(machine.of('read').at(-1)).toMatchObject({ what: 'work', project: 'weft', unit: 'ask_3' });
  await machine.close();
});

/** A project's sealed units as Done reads them, newest first. */
const doneRows = (n: number) => Array.from({ length: n }, (_, i) => ({
  unit: `ask_${String(n - i).padStart(6, '0')}`, title: `sealed ${n - i}`, harness: 'codex', report: reportOf('nothing'), decision: 'accepted', reason: null, at: '2026-10-08T10:00:00Z', parked: false,
}));
/** `read done` a page of 50 at a time, from `after` on. */
const doneReads = (rows: ReturnType<typeof doneRows>) => (m: Record<string, unknown>) => {
  if (m.what !== 'done') return null;
  const from = m.after ? rows.findIndex((r) => r.unit === m.after) + 1 : 0;
  const page = rows.slice(from, from + 50);
  const next = from + 50 < rows.length ? page.at(-1)!.unit : null;
  return { type: 'ok', req: m.req, done: { total: rows.length, rows: page, next } };
};

test('M11.1 D17.18: the earlier sealed units open Done in the tree\'s place, read a page at a time as it scrolls', async ({ page, context }) => {
  const big = large();
  const sample = atlas();
  sample.tree = [{ ...project('weft', big.sessions.slice(0, 5)), work: { units: [], earlier: 120 } }];
  sample.tree[0].agents = { running: 2, ended: 298, rows: big.sessions.slice(0, 5), earlier: 295 };
  sample.agents = [];
  const machine = await opened(page, context, sample);
  machine.onRead = doneReads(doneRows(120));
  // Folded, they are a count.
  await expect(row(page, '120 sealed earlier')).toHaveText('120 sealed earlier ›');
  const reads = () => machine.of('read').filter((r) => r.what === 'done');
  expect(reads()).toHaveLength(0);
  await row(page, '120 sealed earlier').click();
  await expect(page.getByRole('tree', { name: 'Done' })).toBeVisible();
  await expect(page.locator('.done-row')).toHaveCount(50);
  expect(reads()[0]).toMatchObject({ what: 'done', project: 'weft' });
  expect(reads()[0]).not.toHaveProperty('after');
  await row(page, 'sealed 71').scrollIntoViewIfNeeded();
  await expect(page.locator('.done-row')).toHaveCount(100);
  expect(reads()[1]).toMatchObject({ what: 'done', after: 'ask_000071' });
  await row(page, 'sealed 21').scrollIntoViewIfNeeded();
  await expect(page.locator('.done-row')).toHaveCount(120);
  await expect(row(page, 'sealed 1')).toBeAttached();
  await page.waitForTimeout(300);
  expect(reads()).toHaveLength(3);
  await machine.close();
});

test('M11.1 D11.1: the tree follows the machine', async ({ page, context }) => {
  const sample = atlas();
  const machine = await opened(page, context, sample);
  await expect(page.getByRole('button', { name: 'Notifications 1', exact: true })).toBeVisible();
  const t = sample.tree;
  Object.assign(t[0], { needs: 0, open: 4 });
  Object.assign(t[0].agents.rows[1], { turn: 'working' });
  t[0].work.units.unshift({ unit: 'ask_9', title: 'new work', harness: 'codex', status: { state: 'asking' }, asks: 1, eval: null, seal: null });
  machine.agents = sample.agents.map((a, i) => (i === 0 ? { ...a, turn: 'working' } : a));
  machine.send({ type: 'agents', agents: machine.agents });
  machine.send({ type: 'tree', tree: t });
  await expect(row(page, 'new work')).toContainText('new work·codexasking');
  await expect(row(page, 'claude · fix login').locator('.agent-dot')).toHaveText('●');
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
  await expect(page.locator('[data-needs-you]')).toHaveCount(0);
  await machine.close();
});

test('M11.1 D11.1: ▾ ▸ fold a project, and this browser keeps it; its sealed earlier open Done and ‹ comes back', async ({ page, context }) => {
  const machine = await opened(page, context);
  machine.onRead = doneReads(doneRows(4));
  await row(page, 'docs').click();
  await expect(row(page, 'docs')).toHaveAttribute('aria-expanded', 'false');
  await row(page, '4 sealed earlier').click();
  await expect(page.getByRole('tree', { name: 'Done' })).toBeVisible();
  await expect(page.locator('.done-row')).toHaveCount(4);
  await page.getByRole('button', { name: '‹ weft' }).click();
  await expect(row(page, '4 sealed earlier')).toBeVisible();
  await page.reload();
  await expect(row(page, 'docs')).toHaveAttribute('aria-expanded', 'false');
  await machine.close();
});

test('M2.1 D2.1: the empty tree says nothing is asked', async ({ page, context }) => {
  const machine = await opened(page, context, { agents: [], tree: empty({ key: 'why.start_an_agent' }) }, page.getByText('Nothing asked for yet.'));
  await expect(page.getByText('Nothing asked for yet.')).toBeVisible();
  await machine.close();
});

test('M2.3 D2.3: a harness not set up says where to fix it', async ({ page, context }) => {
  const machine = await opened(page, context, { agents: [], tree: empty({ key: 'why.not_set_up', harness: 'claude' }) }, page.getByText('claude is not set up for RingFrame.'));
  await expect(page.getByText('claude is not set up for RingFrame.')).toBeVisible();
  await expect(page.getByText('Your agent runs here either way. Nothing is written down until it is set up.')).toBeVisible();
  await expect(page.getByText('Set it up on studio, in Settings › Agent apps.')).toBeVisible();
  await machine.close();
});

test('M2.4 D2.4: RingFrame not set up here, the checklist says what it needs until it is', async ({ page, context }) => {
  const unset = (setup: Project['setup']) => empty({ key: 'why.start_an_agent' }, setup);
  const machine = await opened(page, context, { agents: [], tree: unset({ ringframe: true, git: false, commit: false }) });
  await expect(row(page, 'weft')).toBeVisible();
  const checklist = page.getByRole('list', { name: 'RingFrame is not set up here yet.' });
  await expect(page.getByText('RingFrame is not set up here yet.')).toBeVisible();
  await expect(checklist.getByRole('listitem')).toHaveText([/^✓\s*ringframe is installed$/, /^✗\s*a Git repository\s*git init$/, /^✗\s*a first commit\s*commit once$/]);
  await expect(page.getByText('Weft sets it up as soon as these hold.')).toBeVisible();
  machine.send({ type: 'tree', tree: unset({ ringframe: true, git: true, commit: false }) });
  await expect(checklist.getByRole('listitem')).toHaveText([/^✓/, /^✓\s*a Git repository$/, /^✗\s*a first commit\s*commit once$/]);
  machine.send({ type: 'tree', tree: unset({ ringframe: false, git: null, commit: null }) });
  await expect(checklist.getByRole('listitem')).toHaveText([/^✗\s*ringframe is installed\s*run Weft's installer again$/, /^\?\s*a Git repository$/, /^\?\s*a first commit$/]);
  machine.send({ type: 'tree', tree: unset(null) });
  await expect(page.getByText('Nothing asked for yet.')).toBeVisible();
  await expect(checklist).toHaveCount(0);
  await machine.close();
});

/** weft with one session, claude ready, and nothing asked. */
function oneClaude(ask: Project['ask'] = null) {
  const sample = atlas();
  const claude: Session = { ...sample.tree[0].agents.rows[1], turn: 'ready', title: null };
  return { ...sample, agents: [{ ...sample.agents[0], turn: 'ready' as const }], tree: [{ ...project('weft', [claude]), ask }] };
}

test('M2.5: an agent with nothing asked of it says to ask', async ({ page, context }) => {
  const machine = await opened(page, context, oneClaude());
  await expect(page.getByText('Ask for something and Weft writes it down.')).toBeVisible();
  await machine.close();
});

test('M2.8: a tree longer than the screen scrolls, with no markers', async ({ page, context }) => {
  const sample = atlas();
  sample.tree[0].work.units = Array.from({ length: 24 }, (_, i) => ({ unit: `ask_${i + 10}`, title: `task ${i}`, harness: 'claude', status: { state: 'asked' as const }, asks: 1, eval: null, seal: null }));
  const machine = await opened(page, context, sample);
  const tree = page.getByRole('tree', { name: 'Work' });
  await expect(row(page, 'task 23')).toHaveCount(1);
  expect(await tree.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  await expect(page.getByText(/above|more$/)).toHaveCount(0);
  await machine.close();
});

test('M7.1 D7.1: a harness not set up is marked ⚠ on its sessions; Ask on one opens and says where to set it up', async ({ page, context }) => {
  const sample = oneClaude({ key: 'why.not_set_up', harness: 'claude' });
  sample.tree[0].agents.rows[0].ask = { key: 'why.not_set_up', harness: 'claude' };
  const machine = await opened(page, context, sample);
  await expect(row(page, 'claude · no Ask yet').locator('.agent-title')).toHaveText('claude ⚠');
  // The ⚠ says it: no line under it.
  await expect(page.getByText('Ask for something and Weft writes it down.')).toHaveCount(0);
  await row(page, 'claude · no Ask yet').click();
  await expect(row(page, 'claude · no Ask yet')).toHaveAttribute('aria-selected', 'true');
  await bar(page, 'Ask').click();
  // The reading may be wrong: it warns in the sheet, and the Ask still goes.
  const sheet = page.getByRole('dialog', { name: 'What do you want done?' });
  await expect(sheet.locator('.ask-hint')).toHaveText('claude is not set up for RingFrame. Set it up on studio, in Settings › Agent apps.');
  await expect(said(page)).toHaveCount(0);
  await sheet.getByLabel('What do you want done?').fill('add /health');
  await sheet.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect.poll(() => machine.of('act')).toEqual([expect.objectContaining({ act: 'ask', text: 'add /health' })]);
  await machine.close();
});

test('an agent whose harness has named no session yet is under AGENTS, and Ask goes to it', async ({ page, context }) => {
  const fresh = (n: number, harness: string) => ({ ...agent(n, 'weft', harness, 'working'), turn: null as never });
  const agents = [fresh(0, 'antigravity'), fresh(1, 'codex')];
  const rows: Session[] = agents.map((a) => ({ ...sessionOf(a), session: '', turn: null }));
  const machine = await opened(page, context, { agents, tree: [project('weft', rows)] });
  const wide = wideOf(page);
  await expect(page.locator('.tree-section').nth(1)).toHaveText('AGENTS');
  const codex = row(page, 'codex · no Ask yet');
  await expect(codex.locator('.agent-dot')).toHaveText('●');
  await codex.click();
  await expect(codex).toHaveAttribute('aria-selected', 'true');
  await expect(row(page, 'antigravity · no Ask yet')).toHaveAttribute('aria-selected', 'false');
  if (wide) await expect(page.getByLabel("The agent's screen")).toBeVisible();
  await bar(page, 'Ask').click();
  const sheet = page.getByRole('dialog', { name: 'What do you want done?' });
  await expect(sheet.getByRole('button', { name: /^SEND TO/ })).toHaveAccessibleName('SEND TO weft · codex');
  await machine.close();
});
