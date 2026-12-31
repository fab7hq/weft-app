// The search in History: sent once typing rests, a page at a time, and only the last one counts.
import { asked, fresh, link, messages } from './machine';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { lookIn, looked, more, moreAsks, search } from '../src/history';
import { use } from '../src/words';

vi.mock('../src/machine', () => import('./machine'));

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));
beforeEach(() => {
  fresh();
  looked.value = { ...looked.value, project: '' };
  lookIn('web');
});

const page = (sessions: string[], next: string | null, total: number) => ({ type: 'ok', sessions: { rows: sessions.map((session) => ({ harness: 'claude', session })), next, total } });
const rows = () => looked.value.rows.map((r) => r.session);

it('searches once typing rests, and lets the pages go when nothing is looked for', () => {
  vi.useFakeTimers();
  search('web', 'f')!();
  search('web', 'fi');
  expect(asked).toEqual([]);
  vi.advanceTimersByTime(200);
  vi.useRealTimers();
  expect(messages()).toEqual([{ type: 'read', what: 'sessions', project: 'web', q: 'fi' }]);
  expect(search('web', 'fi')).toBeUndefined();
  search('web', '');
  expect(looked.value).toMatchObject({ of: '', rows: [], total: null });
});

it('adds the next page to those shown', async () => {
  void more('web', 'fix');
  await asked[0]!.answer(page(['1'], 'c', 2));
  void more('web', 'fix');
  expect(messages()[1]).toEqual({ type: 'read', what: 'sessions', project: 'web', q: 'fix', after: 'c' });
  await asked[1]!.answer(page(['2'], null, 2));
  expect([rows(), looked.value.next, looked.value.asking]).toEqual([['1', '2'], null, false]);
});

it('changes nothing with the answer to another search, or for another project', async () => {
  void more('web', 'a');
  void more('web', 'b');
  await asked[0]!.answer(page(['a'], null, 1));
  expect(rows()).toEqual([]);
  lookIn('docs');
  await asked[1]!.answer(page(['b'], null, 1));
  expect([looked.value.project, rows()]).toEqual(['docs', []]);
});

it('says why a page did not come, and asks for the same one again', async () => {
  void more('web', 'fix');
  await asked[0]!.answer(page(['1'], 'c', 2));
  link.value = 'reconnecting';
  await more('web', 'fix');
  expect(looked.value).toMatchObject({ asking: false, next: 'c' });
  expect([rows(), !!looked.value.failed]).toEqual([['1'], true]);
});

it('reads the next Asks of a Seal, or none', async () => {
  const got = moreAsks('web', 's1', 'c');
  expect(messages()).toEqual([{ type: 'read', what: 'seal', project: 'web', seal: 's1', after: 'c' }]);
  await asked[0]!.answer({ type: 'error', code: 'other' });
  expect(await got).toBeNull();
});
