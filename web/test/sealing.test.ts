// The Seal's dialog: its questions read first, each answered, then all sent at once; not taken, it is back as it was.
import { asked, fresh, link, messages, settled } from './machine';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { sealDialog, sealing } from '../src/sealing';
import { decidedAt } from '../src/seal';
import { failed } from '../src/waits';
import { use } from '../src/words';

vi.mock('../src/machine', () => import('./machine'));

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));
beforeEach(() => (fresh(), (failed.value = null), (decidedAt.value = 0)));

const on = (id = 'e1') => (sealing.value = { project: 'web', eval: id, title: 'Fix it' });
const none = { type: 'ok', questions: { questions: [] } };
const question = { id: 'q1', behaviour: 'It retries.', answers: ['intended', 'not_intended', 'not_sure', 'words'] };

it('says why the questions could not be read, never that there are none, and seals nothing then', async () => {
  const d = sealDialog();
  link.value = 'reconnecting';
  d.read(on());
  await settled();
  expect(d.questions.value).toMatchObject({ failed: expect.any(String) });
  await d.seal(sealing.value!);
  expect([asked, d.sent.value]).toEqual([[], false]);
  d.again();
  expect([d.questions.value, d.tries.value]).toEqual(['reading', 1]);
});

it('takes no questions of a Seal that is no longer open', async () => {
  const d = sealDialog();
  const first = on();
  d.read(first)();
  d.read(on('e2'));
  await asked[0]!.answer(none);
  expect(d.questions.value).toBe('reading');
  await asked[1]!.answer(none);
  expect(d.questions.value).toBeNull();
});

it('is back as it was when the Seal was not taken, and closes once it is', async () => {
  const d = sealDialog();
  d.read(on());
  await asked[0]!.answer(none);
  d.pick('rejected');
  void d.seal(sealing.value!);
  expect([d.sent.value, asked[1]!.message.eval]).toEqual([true, 'e1']);
  await asked[1]!.answer({ type: 'error', code: 'unreached', message: 'no' });
  expect([d.sent.value, !!d.why.value, failed.value, d.disposition.value, decidedAt.value]).toEqual([false, true, null, 'rejected', 0]);
  void d.seal(sealing.value!);
  expect(d.why.value).toBeNull();
  await asked[2]!.answer({ type: 'ok' });
  expect([sealing.value, d.disposition.value, d.sent.value, decidedAt.value > 0]).toEqual([null, 'accepted', false, true]);
});

it('closes no other Seal opened while one was on its way', async () => {
  const d = sealDialog();
  d.read(on());
  await asked[0]!.answer(none);
  void d.seal(sealing.value!);
  const next = on('e2');
  await asked[1]!.answer({ type: 'ok' });
  expect(sealing.value).toBe(next);
});

it('goes with every answer, or not at all', async () => {
  const d = sealDialog();
  d.read(on());
  await asked[0]!.answer({ type: 'ok', questions: { questions: [question] } });
  await d.seal(sealing.value!);
  expect(asked).toHaveLength(1);
  d.words.value = 'only once';
  d.next();
  void d.seal(sealing.value!);
  expect(JSON.stringify(asked[1]!.message)).toContain('only once');
  await asked[1]!.answer({ type: 'ok' });
});

it('shows a Seal opened while another is on its way', async () => {
  const d = sealDialog();
  d.read(on());
  await asked[0]!.answer(none);
  void d.seal(sealing.value!);
  expect(d.sent.value).toBe(true);
  d.read(on('e2'));
  expect(d.sent.value).toBe(false);
});
