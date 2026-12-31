// The files an `@` word names: the last word asked for is the one that counts.
import { asked, fresh, messages } from './machine';
import { beforeEach, expect, it, vi } from 'vitest';
import { mentioning } from '../src/mentioning';

vi.mock('../src/machine', () => import('./machine'));
beforeEach(fresh);

const files = (...found: string[]) => ({ type: 'ok', files: found });

it('shows what was found for the last word typed, whichever answer comes first', async () => {
  const names = mentioning();
  names.look('a', { sought: 'r' });
  names.look('a', { sought: 're' });
  expect(messages()).toEqual([{ type: 'read', what: 'files', agent: 'a', q: 'r' }, { type: 'read', what: 'files', agent: 'a', q: 're' }]);
  await asked[1]!.answer(files('readme'));
  await asked[0]!.answer(files('run', 'readme'));
  expect(names.files.value).toEqual({ found: ['readme'], moved: null });
});

it('shows nothing once the field was left, or when nothing is found', async () => {
  const names = mentioning();
  names.look('a', { sought: 'r' });
  names.shut();
  await asked[0]!.answer(files('run'));
  expect(names.files.value).toBeNull();
  names.look('a', { sought: 'x' });
  await asked[1]!.answer(files());
  expect(names.files.value).toBeNull();
});

it('moves round at either end, and starts at the first again at the next letter', async () => {
  const names = mentioning();
  names.look('a', { sought: '' });
  await asked[0]!.answer(files('a', 'b', 'c'));
  names.move(-1);
  expect(names.chosen()).toBe(2);
  names.move(1);
  expect(names.chosen()).toBe(0);
  names.move(1);
  names.look('a', { sought: 'b' });
  expect(names.chosen()).toBe(0);
});
