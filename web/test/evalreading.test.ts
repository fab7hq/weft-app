// An Eval's page: what was read stays while it is read again, and it is read again while it runs.
import { asked, fresh, messages } from './machine';
import { beforeEach, expect, it, vi } from 'vitest';
import { evalPage } from '../src/evalreading';

vi.mock('../src/machine', () => import('./machine'));
beforeEach(fresh);

const view = (closed: boolean) => ({ type: 'ok', eval_view: { closed }, head: { n: 1 }, agent: 'a' });

it('keeps what was read when the next read fails, and says why until Try again', async () => {
  const p = evalPage('web', 'e1');
  p.open();
  expect(messages()).toEqual([{ type: 'read', what: 'eval_view', project: 'web', eval: 'e1' }]);
  await asked[0]!.answer(view(false));
  p.open();
  await asked[1]!.answer({ type: 'error', code: 'other', message: 'no' });
  expect([p.read.value?.agent, p.failed.value !== null, p.follow()]).toEqual(['a', true, undefined]);
  p.again();
  expect([p.failed.value, p.tries.value]).toEqual([null, 1]);
});

it('hears nothing once closed, nor of a read lost with the connection', async () => {
  const p = evalPage('web', 'e1');
  p.open()();
  await asked[0]!.answer(view(true));
  p.open();
  await asked[1]!.answer({ type: 'error', code: 'unknown', lost: true });
  expect([p.read.value, p.failed.value]).toEqual([null, null]);
});

it('counts the next read two seconds on while the Eval runs, and none once it is closed', async () => {
  const p = evalPage('web', 'e1');
  p.open();
  await asked[0]!.answer(view(false));
  vi.useFakeTimers();
  p.follow();
  p.follow()!();
  vi.advanceTimersByTime(2000);
  vi.useRealTimers();
  expect(p.tries.value).toBe(1);
  p.open();
  await asked[1]!.answer(view(true));
  expect(p.follow()).toBeUndefined();
});
