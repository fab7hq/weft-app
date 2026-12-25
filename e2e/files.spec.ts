// The files an agent named, opened from its message over the conversation:
// each kind drawn, and what is said of one that cannot be.
import type { Locator } from '@playwright/test';
import { button, codex, expect, open, row, test, type At } from './app';
import * as files from './viewer-files';

const name = (n: files.Named) => n.path.split('/').pop()!;
async function opened(a: At, n: files.Named): Promise<Locator> {
  a.machine.files = { ...(await files.served()), ...a.machine.files };
  await codex(a);
  return show(a, n);
}
async function show(a: At, n: files.Named): Promise<Locator> {
  await a.page.locator('.convo-file', { has: a.page.locator('.convo-file-name').getByText(name(n), { exact: true }) }).click();
  const viewer = a.page.getByRole('dialog', { name: name(n) });
  await expect(viewer).toBeVisible();
  return viewer;
}
const drawn = (viewer: Locator) => expect(viewer.locator('.viewer-cover')).toHaveCount(0);

test('a page, a sheet, code and a notebook are drawn; closing comes back to the conversation', async ({ begin }) => {
  const a = await begin(files.reporting);
  await drawn(await opened(a, files.REPORT));
  for (const n of [files.Q3, files.SCRIPT, files.NOTEBOOK_FILE]) {
    await a.page.goBack();
    await expect(a.page.getByRole('dialog')).toHaveCount(0);
    await drawn(await show(a, n));
  }
  await a.page.goBack();
  await expect(a.page.getByText('Add a chart of revenue by region, and a page I can send to the team')).toBeVisible();
});

test('Refresh shows the file as it is now', async ({ begin }) => {
  const a = await begin(files.reporting);
  const viewer = await opened(a, files.SCRIPT);
  await drawn(viewer);
  // An edit that keeps its size, then one that does not.
  const was = a.machine.files[files.SCRIPT.path];
  const same = Buffer.from(was.bytes.toString().replace(/^./, '#'));
  a.machine.files[files.SCRIPT.path] = { ...was, bytes: same };
  await viewer.getByRole('button', { name: 'Refresh' }).click();
  await expect(viewer.locator('.viewer-body')).toContainText(same.toString().split('\n')[0]);
  const now = Buffer.from('print("the newest version")\n');
  a.machine.files[files.SCRIPT.path] = { ...was, bytes: now, size: now.length };
  await viewer.getByRole('button', { name: 'Refresh' }).click();
  await expect(viewer).toContainText('the newest version');
  await expect(viewer).toContainText(`${now.length} B`);
});

test('a PDF says its pages', async ({ begin }) => {
  const a = await begin(files.reporting);
  const viewer = await opened(a, files.BOARD);
  await expect(viewer.locator('.viewer-count')).toHaveText('1 / 6');
  await drawn(viewer);
});

test('a file on its way says how much came; one of no known kind says it cannot be shown', async ({ begin }) => {
  const a = await begin(files.reporting);
  await expect((await opened(a, files.ORDERS)).getByText('Loading 61 of 184 MB')).toBeVisible();
  await a.page.goBack();
  await expect((await show(a, files.DECK)).getByText("deck.pptx can't be shown here.")).toBeVisible();
});

test('a file moved or deleted since says so', async ({ begin }) => {
  const a = await begin(files.reporting);
  a.machine.files = await files.served();
  delete a.machine.files[files.REPORT.path];
  await codex(a);
  await expect((await show(a, files.REPORT)).getByText('out/report.md was moved or deleted.')).toBeVisible();
});

test('a file an ended session named opens, and closing comes back to that session', async ({ begin }) => {
  const a = await begin(() => {
    const s = files.reporting();
    const key = Object.keys(s.conversations).find((k) => k.startsWith('grok/'))!;
    s.conversations[key] = [...s.conversations[key], { id: '99.0', kind: 'agent', at: files.REPORT.modified, text: 'Wrote `out/report.md`.', refs: [files.REPORT] }];
    return s;
  });
  a.machine.files = { ...(await files.served()), ...a.machine.files };
  await open(a);
  await row(a, 'History').click();
  await row(a, 'lint pass · grok').click();
  await drawn(await show(a, files.REPORT));
  expect(a.machine.of('read').filter((m) => m.what === 'file').at(-1)).toMatchObject({ project: 'weft', session: expect.stringMatching(/^grok\//), path: files.REPORT.path });
  await a.page.goBack();
  await expect(a.page.getByRole('dialog')).toHaveCount(0);
  await expect(button(a, 'Resume')).toBeVisible();
});
