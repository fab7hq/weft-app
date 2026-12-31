// The table of acts: a button that waits looks as before for half a second,
// then shows it; it takes no second press; why it failed stays until the next
// press; and an act holds its own button and no other's.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { use } from '../src/words';
import { QUIET_MS, keyOf, press, read, shows, waits, whyOf } from '../src/acts';

beforeEach(() => (use({ 'refused.unreached': 'No connection' }), void vi.useFakeTimers()));
afterEach(() => void vi.useRealTimers());

/** An act whose answer the test gives. */
function later() {
  let answer!: (why: string | null) => void;
  const act = vi.fn(() => new Promise<string | null>((done) => (answer = done)));
  return { act, answer: (why: string | null) => answer(why) };
}

const TEAM = 'team weft/garden';
const RUN = keyOf(TEAM, 'run');

test('shows nothing for its first half second, then that it waits, and takes no second press', async () => {
  const a = later();
  const pressed = press(TEAM, 'run', a.act);
  expect([waits(RUN), shows(RUN)]).toEqual([true, false]);
  vi.advanceTimersByTime(QUIET_MS - 1);
  expect(shows(RUN)).toBe(false);
  vi.advanceTimersByTime(1);
  expect(shows(RUN)).toBe(true);
  expect(await press(TEAM, 'run', a.act)).toBe(undefined);
  expect(a.act).toHaveBeenCalledTimes(1);
  a.answer(null);
  expect(await pressed).toBe(null);
  expect([waits(RUN), shows(RUN), whyOf(RUN)]).toEqual([false, false, null]);
});

test('a quick answer never shows', async () => {
  await press(TEAM, 'save', async () => null);
  vi.advanceTimersByTime(QUIET_MS * 2);
  expect(shows(keyOf(TEAM, 'save'))).toBe(false);
});

test('an act on one team leaves the same act on another free, and its other acts too', async () => {
  const [a, b, c] = [later(), later(), later()];
  const all = [press(TEAM, 'run', a.act), press('team weft/research', 'run', b.act), press(TEAM, 'delete', c.act)];
  expect([a.act, b.act, c.act].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  a.answer('Already running');
  await all[0];
  expect([whyOf(RUN), whyOf(keyOf('team weft/research', 'run'))]).toEqual(['Already running', null]);
  expect([waits(keyOf('team weft/research', 'run')), waits(keyOf(TEAM, 'delete'))]).toEqual([true, true]);
  b.answer(null);
  c.answer(null);
  await Promise.all(all);
  read(TEAM);
  expect(whyOf(RUN)).toBe(null);
});

test('a failure puts it back at rest and says why beside it, until the next press', async () => {
  const a = later();
  const pressed = press(TEAM, 'run', a.act);
  vi.advanceTimersByTime(QUIET_MS);
  a.answer('Not started');
  expect(await pressed).toBe('Not started');
  expect([shows(RUN), whyOf(RUN)]).toEqual([false, 'Not started']);
  const again = later();
  const next = press(TEAM, 'run', again.act);
  expect(whyOf(RUN)).toBe(null);
  again.answer(null);
  await next;
  // An act that throws says why too.
  expect(await press(TEAM, 'run', async () => { throw new TypeError('Failed to fetch'); })).toBe('No connection');
  expect(whyOf(RUN)).toBe('No connection');
  read(TEAM);
});
