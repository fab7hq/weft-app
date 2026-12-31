import { expect, test } from 'vitest';
import { goes } from '../src/keys';

test('the arrows go through a list and stop at its ends', () => {
  expect(goes('ArrowDown', -1, 3)).toBe(0);
  expect(goes('ArrowDown', 2, 3)).toBe(2);
  expect(goes('ArrowUp', 0, 3)).toBe(0);
  expect(goes('Home', 2, 3)).toBe(0);
  expect(goes('End', 0, 3)).toBe(2);
  expect(goes('a', 0, 3)).toBeNull();
});
