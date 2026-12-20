// words.json is the language pack: replaced on the server, the next load shows the new word.
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, open, test } from './app';

const served = 'web/dist/words.json';

test('a replaced words.json shows its word after a reload', async ({ begin }) => {
  const a = await begin();
  await open(a);
  const search = a.page.getByRole('searchbox').first();
  await expect(search).toHaveAttribute('placeholder', 'Search agents and teams');
  const kept = readFileSync(served, 'utf8');
  const word = 'tree.search_placeholder';
  try {
    writeFileSync(served, JSON.stringify({ ...JSON.parse(kept), [word]: 'Find one' }));
    // The dev server notices the file within a moment, as a deploy would replace it.
    await expect.poll(async () => (await (await a.page.request.get('/words.json')).json())[word]).toBe('Find one');
    await a.page.reload();
    await expect(search).toHaveAttribute('placeholder', 'Find one');
  } finally {
    writeFileSync(served, kept);
  }
});
