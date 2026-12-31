// An act on an Eval, the pending it leaves, and Undo.
import { asked, fresh, link, messages } from './machine';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, resolve, shown } from '../src/pending';
import { decidedAt } from '../src/seal';
import { undo, undoing, putBack } from '../src/undoing';
import { failed } from '../src/waits';
import { use } from '../src/words';

vi.mock('../src/machine', () => import('./machine'));

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));
beforeEach(() => (fresh(), (failed.value = null), (shown.value = null), (undoing.value = null), (decidedAt.value = 0)));

const stop = { act: 'stop', project: 'web', eval: 'e1' };
const commit = { id: 'c1', short: 'c1', subject: 'Start', when: '', start: true };

it('sends an act once until it is answered, and shows the pending it staged', async () => {
  void act(stop);
  expect(await act(stop)).toBeNull();
  expect(messages()).toEqual([{ type: 'act', ...stop }]);
  await asked[0]!.answer({ type: 'ok', pending: 'p1' });
  expect(shown.value).toBe('p1');
});

it('keeps a pending that was not taken, and says why', async () => {
  shown.value = 'p1';
  const no = resolve('p1', true);
  expect(messages()).toEqual([{ type: 'resolve', pending: 'p1', yes: true }]);
  await asked[0]!.answer({ type: 'error', code: 'unreached', message: 'no' });
  expect([shown.value, !!(await no)]).toEqual(['p1', true]);
  const yes = resolve('p1', false);
  await asked[1]!.answer({ type: 'ok' });
  expect([shown.value, await yes]).toEqual([null, null]);
});

it('opens Undo only on commits with the one the work started on', async () => {
  void undo('web', 'e1');
  await asked[0]!.answer({ type: 'ok', commits: { commits: [{ ...commit, start: false }] } });
  expect([undoing.value, !!failed.value]).toEqual([null, true]);
  void undo('web', 'e1');
  await asked[1]!.answer({ type: 'ok', commits: { commits: [commit] } });
  expect(undoing.value).toEqual({ project: 'web', eval: 'e1', commits: [commit] });
  void putBack('web', 'e1', commit);
  expect([messages()[2]?.type, decidedAt.value]).toEqual(['act', 0]);
  await asked[2]!.answer({ type: 'ok' });
  expect(decidedAt.value).toBeGreaterThan(0);
});

it('says so when nothing can be sent', async () => {
  link.value = 'reconnecting';
  await undo('web', 'e1');
  expect(failed.value).toBeTruthy();
});
