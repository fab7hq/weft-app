// A button that waits for Weft's answer: as before for half a second, then
// the bar; no second press while it waits; why it failed, until the next press.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Busy, QUIET_MS } from '../src/busy';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** An act whose answer the test gives. */
function later() {
  let answer!: (why: string | null) => void;
  const act = vi.fn(() => new Promise<string | null>((done) => (answer = done)));
  return { act, answer: (why: string | null) => answer(why) };
}

test('shows nothing for its first half second, then that it waits, and takes no second press', async () => {
  const b = new Busy(() => {});
  const a = later();
  const pressed = b.press('run', a.act);
  expect([b.waits('run'), b.shows('run')]).toEqual([true, false]);
  vi.advanceTimersByTime(QUIET_MS - 1);
  expect(b.shows('run')).toBe(false);
  vi.advanceTimersByTime(1);
  expect(b.shows('run')).toBe(true);
  expect(await b.press('run', a.act)).toBe(undefined);
  expect(a.act).toHaveBeenCalledTimes(1);
  a.answer(null);
  expect(await pressed).toBe(null);
  expect([b.waits('run'), b.shows('run'), b.why('run')]).toEqual([false, false, null]);
});

test('a quick answer never shows', async () => {
  const b = new Busy(() => {});
  await b.press('save', async () => null);
  vi.advanceTimersByTime(QUIET_MS * 2);
  expect(b.shows('save')).toBe(false);
});

test('a failure puts it back at rest and says why beside it, until the next press', async () => {
  const b = new Busy(() => {});
  const a = later();
  const pressed = b.press('run', a.act);
  vi.advanceTimersByTime(QUIET_MS);
  a.answer('Not started: Weft did not answer');
  expect(await pressed).toBe('Not started: Weft did not answer');
  expect([b.shows('run'), b.why('run'), b.why('delete')]).toEqual([false, 'Not started: Weft did not answer', null]);
  const again = later();
  const next = b.press('run', again.act);
  expect(b.why('run')).toBe(null);
  again.answer(null);
  await next;
  // An act that throws says why too.
  expect(await b.press('run', async () => { throw new Error('no connection'); })).toBe('no connection');
  expect(b.why('run')).toBe('no connection');
});
