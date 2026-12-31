// A conversation as it is read: its newest page, what is added, older pages, and what it follows.
import { asked, fresh, messages, says, sent, settled } from './machine';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { transcript } from '../src/transcript';
import { use } from '../src/words';

vi.mock('../src/machine', () => import('./machine'));

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));
beforeEach(fresh);

const said = (id: string) => ({ id, kind: 'agent', at: 1, text: id });
const page = (ids: string[], more: Record<string, unknown> = {}) => ({ type: 'ok', conversation: { readable: true, items: ids.map(said), before: null, after: 'end', ...more } });
const ids = (t: ReturnType<typeof transcript>) => t.items.value.map((i) => i.id);

it('reads the newest page, then follows from its end, and no more once closed', async () => {
  const t = transcript('a');
  const shows = vi.fn(() => expect(t.readable.value).toBeNull());
  const stop = t.open(shows);
  expect(messages()).toEqual([{ type: 'read', what: 'conversation', agent: 'a', child: undefined }]);
  await asked[0]!.answer(page(['1', '2']));
  expect(shows).toHaveBeenCalledTimes(1);
  expect(ids(t)).toEqual(['1', '2']);
  expect(sent).toEqual([{ type: 'follow', agent: 'a', after: 'end' }]);
  says({ agent: 'b', items: [said('x')] });
  says({ agent: 'a', items: [said('3')] });
  expect(ids(t)).toEqual(['1', '2', '3']);
  stop();
  expect(sent.at(-1)).toEqual({ type: 'follow', agent: null });
  says({ agent: 'a', items: [said('4')] });
  expect(ids(t)).toEqual(['1', '2', '3']);
});

it('changes nothing with a page that comes after it was closed', async () => {
  const t = transcript('a');
  t.open(() => {})();
  await asked[0]!.answer(page(['1']));
  expect([t.readable.value, ids(t), sent]).toEqual([null, [], []]);
});

it('reads one older page at a time, and one that failed only on Try again', async () => {
  const t = transcript('a');
  const stop = t.open(() => {});
  await asked[0]!.answer(page(['3'], { before: 'b3' }));
  const above = vi.fn();
  void t.older(above);
  void t.older(above);
  expect(messages().slice(1)).toEqual([{ type: 'read', what: 'conversation', agent: 'a', child: undefined, before: 'b3' }]);
  await asked[1]!.answer({ type: 'error', code: 'other', message: 'no' });
  expect(t.failed.value?.older).toBe(true);
  void t.older(above);
  expect(asked).toHaveLength(2);
  t.again(above);
  expect([t.failed.value, asked.length, above.mock.calls.length]).toEqual([null, 3, 0]);
  await asked[2]!.answer(page(['2']));
  expect([ids(t), t.before(), above.mock.calls.length]).toEqual([['2', '3'], null, 1]);
  void t.older(above);
  expect(asked).toHaveLength(3);
  stop();
});

it('says a first page that failed, and counts Try again; an ended session is not followed', async () => {
  const t = transcript('claude/s', undefined, 'web');
  const stop = t.open(() => {});
  expect(messages()[0]).toEqual({ type: 'read', what: 'conversation', project: 'web', session: 'claude/s' });
  await asked[0]!.answer({ type: 'error', code: 'other', message: 'no' });
  expect([t.failed.value?.older, t.tries.value]).toEqual([false, 0]);
  t.again(() => {});
  expect([t.failed.value, t.tries.value]).toEqual([null, 1]);
  stop();
  const next = t.open(() => {});
  await asked[1]!.answer(page(['1']));
  await settled();
  expect([ids(t), sent]).toEqual([['1'], []]);
  next();
});
