// An Eval from this device, its page, and the Seal, which is a decision of
// its own: nothing starts before Proceed, and nothing is recorded before Seal.
import { agent, base, button, claudeIs, evalPage, expect, field, item, test, works, type At } from './app';
import { FAILED_VIEW, FOUND, RUNNING_EVAL, STILL_EVAL, VIEW, headOf, item as evalItem } from './evals';
import { CLAUDE, CLAUDE_UNIT } from './sample';

const dialog = (a: At) => a.page.getByRole('dialog', { name: 'Eval this session?' });
const start = (a: At) => a.page.locator('.evline').getByRole('button', { name: 'Eval', exact: true });

test('Eval says what it would read first; Close starts nothing, Proceed starts one', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await start(a).click();
  await expect(dialog(a)).toContainText('3 files changed since the session began');
  await expect(dialog(a)).toContainText('your 2 messages here');
  // A wide window keeps the message field beside it.
  await expect(field(a)).toBeVisible({ visible: a.wide });
  await dialog(a).getByRole('button', { name: 'Close' }).click();
  await expect(dialog(a)).toHaveCount(0);
  expect(a.machine.of('eval')).toHaveLength(0);
  await start(a).click();
  await dialog(a).getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => a.machine.of('eval')).toEqual([expect.objectContaining({ project: 'weft', unit: CLAUDE_UNIT, request: expect.any(String) })]);
});

test('Proceed opens the Eval’s page at once: it opens there, becomes that Eval, and goes back to where it was asked', async ({ begin }) => {
  const a = await begin();
  // Weft answers when the test says.
  a.machine.onEval = () => [];
  await agent(a);
  await start(a).click();
  await dialog(a).getByRole('button', { name: 'Proceed' }).click();
  await expect(a.page.locator('.ev-ring-label')).toHaveText('opening');
  await expect(a.page.locator('.ev-steps')).toContainText('Reading the change and what you asked');
  await expect(a.page.locator('.ev-back')).toHaveText('‹ fix login');
  // Its session goes on under it, as under any Eval's page; its Eval takes no second press, before the machine says a word.
  await expect(field(a)).toBeVisible();
  await expect(a.page.locator('.evline').getByRole('button', { name: 'Eval', exact: true })).toBeDisabled();
  await expect(a.page.locator('.evline-said')).toContainText('Opening the Eval');
  a.machine.send({ type: 'ok', req: a.machine.of('eval')[0].req, answer: { eval: 'evl_new' } });
  await expect(a.page.locator('.ev-ring-label')).toHaveCount(0);
  await expect.poll(() => a.machine.of('read').some((m) => m.what === 'eval_view' && m.eval === 'evl_new')).toBe(true);
  await a.page.locator('.ev-back').click();
  await expect(start(a)).toBeVisible();
});

test('who reads it is picked in the dialog, for this Eval only', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await start(a).click();
  await dialog(a).locator('.reader > button').first().click();
  await a.page.getByRole('option', { name: /Antigravity/ }).click();
  await dialog(a).getByRole('button', { name: 'Proceed' }).click();
  await expect.poll(() => a.machine.of('eval').at(-1)?.harness).toBe('antigravity');
  expect(a.machine.of('set')).toHaveLength(0);
});

test('an Eval the machine would not start says why, and is asked for again only by the person', async ({ begin }) => {
  const a = await begin();
  a.machine.onEval = (m) => [{ type: 'error', req: m.req, code: 'works', message: 'its turn runs' }];
  await agent(a);
  await start(a).click();
  await dialog(a).getByRole('button', { name: 'Proceed' }).click();
  await expect(a.page.getByRole('alert').first()).toBeVisible();
  expect(a.machine.of('eval')).toHaveLength(1);
});

test('an Eval waiting on what stops with projects\' own settings opens Settings', async ({ begin }) => {
  const a = await begin();
  a.machine.settings = { ...a.machine.settings, retired: [{}], what_stops: [{ name: 'weft', said: 'Codex read its Evals' }] };
  a.machine.onEval = (m) => [{ type: 'error', req: m.req, code: 'settings_review', message: 'Read what stops first' }];
  await agent(a);
  await start(a).click();
  await dialog(a).getByRole('button', { name: 'Proceed' }).click();
  await expect(a.page.getByRole('dialog', { name: 'Your projects’ own settings stop' })).toBeVisible();
});

test('files it may not need are each skipped with their own line; it is counted again, the reader picked kept', async ({ begin }) => {
  const a = await begin(claudeIs({}, {}, (s) => {
    const r = s.reads.reviews[CLAUDE_UNIT].review as { to_read: unknown; skip: unknown[] };
    r.to_read = { files: 1217, not_read: 0 };
    r.skip = [
      { kind: 'untracked_bulk', path: 'output/', files: 1212, bytes: 0, kinds_of_files: [], fix: { file: '.gitignore', line: '/output/' } },
      { kind: 'large_text', path: 'tests/orders.json', files: 1, bytes: 1_200_000, kinds_of_files: [], fix: { file: '.gitattributes', line: 'tests/orders.json linguist-generated=true' } },
    ];
  }));
  const review = () => a.machine.reads.reviews[CLAUDE_UNIT].review as { skip: unknown[] };
  a.machine.onSkip = (m) => {
    if (m.file === '.gitattributes') return [{ type: 'error', req: m.req, code: 'refused', message: 'the file is not yours to write' }];
    review().skip = review().skip.slice(1);
    return [{ type: 'ok', req: m.req, findings: [] }];
  };
  await agent(a);
  await start(a).click();
  await expect(dialog(a)).toContainText('1,213 files it may not need to read');
  const rows = dialog(a).locator('.skip-row');
  await expect(rows).toHaveText([/output\/ 1,212 files Git does not track\.gitignore\/output\/Add to \.gitignore/, /tests\/orders\.json 1 MB of text/]);
  await dialog(a).locator('.reader > button').first().click();
  await a.page.getByRole('option', { name: /Antigravity/ }).click();
  await button(a, 'Add to .gitignore').click();
  await expect(rows).toHaveCount(1);
  expect(a.machine.of('skip_add')).toEqual([expect.objectContaining({ project: 'weft', file: '.gitignore', line: '/output/' })]);
  await expect(dialog(a).locator('.reader > button').first()).toContainText('Antigravity');
  // One the machine would not write says why, and stays.
  await button(a, 'Add to .gitattributes').click();
  await expect(dialog(a).getByRole('alert')).toHaveText('RingFrame said no');
  await expect(rows).toHaveCount(1);
});

test('nothing to check, or a turn still running: Eval waits', async ({ begin }) => {
  const a = await begin(claudeIs(works));
  await agent(a);
  await expect(start(a)).toBeDisabled();
  a.machine.told(CLAUDE, { turn: false, eval: { is: 'nothing' } }, { stands: { mark: 'idle', said: 'idle' } });
  await expect(a.page.locator('.evline')).toContainText('nothing to check yet');
  await expect(start(a)).toBeDisabled();
  a.machine.told(CLAUDE, { eval: { is: 'check', files: 1 } });
  await expect(start(a)).toBeEnabled();
});

test('an Eval that reads is watched on its page and stopped only after a yes', async ({ begin }) => {
  const a = await begin(claudeIs({ eval: { is: 'reading', eval: 'evl_run', since: 0, files: 3 } as never }, {}, (s) => void (s.reads.evals.evl_run = RUNNING_EVAL)));
  a.machine.onAct = (m) => [{ type: 'ok', req: m.req, answer: { pending: 'p1' } }];
  await agent(a);
  await a.page.locator('.evline-said').click();
  await expect(a.page.getByText('The rest appear here when the first read is in.')).toBeVisible();
  a.machine.reads.evals.evl_run = STILL_EVAL;
  await expect(a.page.locator('.ev-again').first()).toBeVisible();
  await button(a, 'Eval reads. Stop it').click();
  await expect.poll(() => a.machine.of('act')).toEqual([expect.objectContaining({ act: 'stop', project: 'weft', eval: 'evl_run' })]);
  expect(a.machine.of('resolve')).toHaveLength(0);
});

test('a reader being watched goes back to its Eval’s page when it is done', async ({ begin }) => {
  const a = await begin(claudeIs({ eval: { is: 'reading', eval: 'evl_run', since: 0, files: 3 } as never }, {}, (s) => void (s.reads.evals.evl_run = RUNNING_EVAL)));
  await agent(a);
  await a.page.locator('.evline-said').click();
  const own = a.machine.agents;
  a.machine.agents = [...own, { ...own[0], agent: '99', judge: 'evl_run' }];
  a.machine.send({ type: 'agents', agents: a.machine.agents });
  await a.page.locator('.ev-watch').click();
  await expect(a.page.locator('.ev-watch')).toHaveCount(0);
  a.machine.agents = own;
  a.machine.send({ type: 'agents', agents: a.machine.agents });
  await expect(a.page.getByText('The rest appear here when the first read is in.')).toBeVisible();
});

test('what to look at, what was not checked, what is settled; each opens to its lines', async ({ begin }) => {
  const a = await begin(claudeIs({ eval: { is: 'found', eval: 'evl_1', found: FOUND } }));
  await evalPage(a, 'evl_1');
  await expect(a.page.locator('.ev-sec')).toHaveText(['To look at', 'Not checked', 'Settled']);
  await item(a, 'Sessions end after 1 hour, not 24').click();
  await expect(a.page.locator('.ev-big')).toHaveText('Signed-in sessions end after 1 hour instead of 24.');
  await button(a, 'The lines that show it ›').click();
  await expect(a.page.getByText('src/auth/session.ts')).toBeVisible();
  await expect(a.page.locator('.ev-line').first()).toBeVisible();
});

test('an Eval that failed says why nothing was read, and another may be started', async ({ begin }) => {
  const line = { is: 'failed', eval: 'evl_1', at: 0, files: 3 };
  const head = headOf({ eval: 'failed 11:39', failed: true, may_seal: false });
  const a = await begin(claudeIs({ eval: line as never }, {}, (s) => void (s.reads.evals.evl_1 = { ...s.reads.evals.evl_1, view: FAILED_VIEW, head } as never)));
  await evalPage(a, 'evl_1');
  await expect(a.page.locator('.ev-detail')).toHaveText('■ FailedNothing was read.Claude Code answered, but its answers did not match the files.It had 10,412 lines to read.');
  await expect(a.page.locator('.evline-said')).toContainText('3 files to check');
  await expect(button(a, 'Eval')).toBeEnabled();
});

test('the checks a change took out of a test are shown, a line each', async ({ begin }) => {
  const gone = evalItem('gone|uptime.test.js', 'look', '2 checks removed from uptime.test.js', { gone: ['expect(rows).toHaveLength(3)', 'expect(day).toBe(1)'] });
  const a = await begin(claudeIs({ eval: { is: 'found', eval: 'evl_1', found: FOUND } }, {}, (s) => void (s.reads.evals.evl_1 = { ...s.reads.evals.evl_1, view: { ...VIEW, items: [gone] } } as never)));
  await evalPage(a, 'evl_1');
  if (!a.wide) await item(a, '2 checks removed from uptime.test.js').click();
  await expect(a.page.locator('.ev-code')).toHaveText('- expect(rows).toHaveLength(3)\n- expect(day).toBe(1)');
});

test('a finding is quoted into the message to its agent, and sent by the person', async ({ begin }) => {
  const a = await begin(claudeIs({ eval: { is: 'found', eval: 'evl_1', found: FOUND } }));
  await evalPage(a, 'evl_1');
  await item(a, 'Sessions end after 1 hour, not 24').click();
  await button(a, 'Quote in message').click();
  await expect(field(a)).toHaveValue(/^> Signed-in sessions end after 1 hour instead of 24\.\n/);
  expect(a.machine.of('text')).toHaveLength(0);
});

test('an Eval from before a change says so, and the session can have another', async ({ begin }) => {
  const a = await begin(claudeIs({ eval: { is: 'more', eval: 'evl_1', files: 2 } }));
  await agent(a);
  await expect(a.page.locator('.evline')).toContainText('2 files changed since');
  await expect(start(a)).toBeEnabled();
});

const QUESTIONS = [
  { id: 'q1', ask: 'did_you_want', behaviour: 'The sign-in page remembers the last email address typed on this device.', why: 'You weren’t sure last time, so it’s asked again.', asked_before: { decision: 'sel_1/d1', seal: 'sel_1', date: '2026-11-10' } },
  { id: 'q2', ask: 'what_did_you_mean', behaviour: 'What you meant by “show an error”.', readings: ['A short message under the field.', 'A banner across the top.'] },
];
const sealing = (questions: unknown[]) => base((s) => {
  s.reads.questions = { evl_1: questions };
  s.sessions[CLAUDE].session.eval = { is: 'found', eval: 'evl_1', found: FOUND };
});
async function toSeal(a: At) {
  await evalPage(a, 'evl_1');
  await button(a, 'Seal').click();
  return a.page.getByRole('dialog', { name: /^Seal/ });
}
const acts = (a: At) => a.machine.of('act');

test('a Seal asks one question at a time, then shows every answer; only Seal records them', async ({ begin }) => {
  const a = await begin(sealing(QUESTIONS));
  const seal = await toSeal(a);
  const next = seal.getByRole('button', { name: 'Next', exact: true });
  await expect(seal).toContainText('Question 1 of 2');
  await expect(seal.locator('.seal-before')).toHaveText('Asked before · not sure on 10 Nov');
  // Next waits for an answer.
  await next.click();
  await expect(seal).toContainText('Question 1 of 2');
  await seal.getByRole('radio', { name: 'Not wanted' }).click();
  await next.click();
  await expect(seal.getByRole('radio')).toHaveText([...QUESTIONS[1].readings!, 'Your own words…', 'Not sure']);
  await seal.getByRole('radio', { name: 'Your own words…' }).click();
  await seal.getByRole('textbox', { name: 'Your own words…' }).fill('In red, under the field.');
  await next.click();
  await expect(seal).toContainText('All 2 answered');
  await expect(seal.locator('.seal-pill')).toHaveText(['Not wanted', '“In red, under the field.”']);
  // Change goes back to its question, its answer kept.
  await seal.getByRole('button', { name: `Change: ${QUESTIONS[0].behaviour}` }).click();
  await expect(seal.getByRole('radio', { name: 'Not wanted' })).toHaveAttribute('aria-checked', 'true');
  await seal.getByRole('radio', { name: 'I wanted this' }).click();
  await next.click();
  await next.click();
  await seal.getByRole('radio', { name: 'Rejected' }).click();
  await seal.getByRole('radio', { name: 'Not what I asked' }).click();
  expect(acts(a)).toHaveLength(0);
  await seal.getByRole('button', { name: 'Seal', exact: true }).click();
  await expect.poll(() => acts(a)).toEqual([expect.objectContaining({
    act: 'seal', project: 'weft', eval: 'evl_1', text: 'rejected',
    draft: { reason: 'not_what_i_asked', answers: [
      { question: 'q1', answer: 'wanted', ms: expect.any(Number) },
      { question: 'q2', answer: 'words', words: 'In red, under the field.', ms: expect.any(Number) },
    ] },
  })]);
  await expect(seal).toHaveCount(0);
  // Nothing was sent to the agent.
  expect(a.machine.of('text')).toHaveLength(0);
});

test('leaving a Seal records nothing', async ({ begin }) => {
  const a = await begin(sealing(QUESTIONS));
  const seal = await toSeal(a);
  await seal.getByRole('radio', { name: 'Not sure' }).click();
  await seal.getByRole('button', { name: 'Close' }).click();
  await expect(seal).toHaveCount(0);
  expect(acts(a)).toHaveLength(0);
});

test('an Eval that asked nothing keeps the Seal to one decision', async ({ begin }) => {
  const a = await begin(sealing([]));
  const seal = await toSeal(a);
  await expect(seal.getByRole('radio', { name: 'Accepted' })).toHaveAttribute('aria-checked', 'true');
  await seal.getByRole('button', { name: 'Seal', exact: true }).click();
  await expect.poll(() => acts(a)).toEqual([expect.objectContaining({ act: 'seal', eval: 'evl_1', text: 'accepted' })]);
  expect(acts(a)[0].draft).toBeUndefined();
});

test('a Git note is asked for with a tick, on the commit named; one not added is said once, and not tried again', async ({ begin }, info) => {
  const git = { commit: '3f2a91c0d4', repo: 'weft' };
  const a = await begin(base((s) => {
    s.reads.questions = { evl_1: QUESTIONS };
    s.reads.commits = { evl_1: git };
    s.sessions[CLAUDE].session.eval = { is: 'found', eval: 'evl_1', found: FOUND };
  }));
  a.machine.onAct = (m) => [{ type: 'ok', req: m.req, pending: null, note: { ...git, failed: 'fatal: File exists.' } }];
  const seal = await toSeal(a);
  for (const answer of ['Not wanted', 'Not sure']) {
    await seal.getByRole('radio', { name: answer }).click();
    await seal.getByRole('button', { name: 'Next', exact: true }).click();
  }
  const tick = seal.getByRole('checkbox', { name: 'Add Git note for this Seal to 3f2a91c in weft' });
  await expect(tick).not.toBeChecked();
  await tick.check();
  await a.page.screenshot({ path: info.outputPath('tick.png') });
  await seal.getByRole('button', { name: 'Seal', exact: true }).click();
  await expect.poll(() => acts(a).map((m) => m.draft)).toEqual([expect.objectContaining({ git_note: true })]);
  const line = a.page.getByRole('alert').filter({ hasText: 'The Git note was not added to 3f2a91c in weft.' });
  await expect(line).toContainText('fatal: File exists. Your Seal is recorded.');
  await a.page.screenshot({ path: info.outputPath('failed.png') });
  await line.getByRole('button', { name: 'Close' }).click();
  await expect(line).toHaveCount(0);
  expect(acts(a)).toHaveLength(1);
});

test('a long answer stays beside its question, never over it', async ({ begin }) => {
  const long = 'The initial critique listing each concept’s flaws and suggested scope cuts needed to be saved as a permanent document in the project.';
  const a = await begin(sealing([{ ...QUESTIONS[1], readings: ['Short.', long] }]));
  const seal = await toSeal(a);
  await seal.getByRole('radio', { name: long }).click();
  await seal.getByRole('button', { name: 'Next', exact: true }).click();
  const box = async (c: string) => (await seal.locator(c).first().boundingBox())!;
  const [text, answer, pill] = [await box('.seal-row-text'), await box('.seal-row-answer'), await box('.seal-pill')];
  expect(answer.x >= text.x + text.width || answer.y >= text.y + text.height).toBe(true);
  expect(pill.x + pill.width).toBeLessThanOrEqual(answer.x + answer.width + 0.5);
});

test('a Seal the machine does not take is back with every answer, and says why', async ({ begin }) => {
  const a = await begin(sealing(QUESTIONS));
  let held = true;
  a.machine.onAct = (m) => [held ? { type: 'error', req: m.req, code: 'busy', message: 'the ledger is in use' } : { type: 'ok', req: m.req, pending: null }];
  const seal = await toSeal(a);
  const next = seal.getByRole('button', { name: 'Next', exact: true });
  await seal.getByRole('radio', { name: 'Not wanted' }).click();
  await next.click();
  await seal.getByRole('radio', { name: 'Not sure' }).click();
  await next.click();
  const send = seal.getByRole('button', { name: 'Seal', exact: true });
  await send.click();
  await expect(seal.getByRole('alert')).toBeVisible();
  await expect(seal.locator('.seal-pill')).toHaveText(['Not wanted', 'Not sure']);
  held = false;
  await send.click();
  await expect(seal).toHaveCount(0);
  expect(acts(a)).toHaveLength(2);
  expect(acts(a)[1].draft).toEqual(acts(a)[0].draft);
});

test('questions that were not read are never taken for none', async ({ begin }) => {
  const a = await begin(sealing(QUESTIONS));
  let cut = true;
  a.machine.onRead = (m) => (m.what === 'questions' && cut ? (a.machine.drop(), {}) : null);
  const seal = await toSeal(a);
  await expect(seal.getByRole('alert')).toBeVisible();
  await expect(seal.getByRole('button', { name: 'Seal', exact: true })).toHaveCount(0);
  cut = false;
  await expect(async () => {
    await seal.getByRole('button', { name: 'Try again' }).click();
    await expect(seal).toContainText('Question 1 of 2', { timeout: 1_000 });
  }).toPass();
});
