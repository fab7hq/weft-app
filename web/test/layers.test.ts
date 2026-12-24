import { expect, test } from 'vitest';
import { escape, opened } from '../src/layers';

test('one menu and one dialog: another of a kind closes the one open, and Escape closes the last opened alone', () => {
  const shut: string[] = [];
  const layer = (kind: 'menu' | 'dialog', name: string) => {
    const gone = opened({ kind, shut: () => (shut.push(name), gone()) });
    return gone;
  };
  expect(escape()).toBe(false);
  layer('dialog', 'eval');
  layer('menu', 'readers');
  layer('menu', 'window');
  expect(shut).toEqual(['readers']);
  expect(escape()).toBe(true);
  expect(shut).toEqual(['readers', 'window']);
  layer('dialog', 'confirm');
  expect(shut).toEqual(['readers', 'window', 'eval']);
  escape();
  expect(shut.at(-1)).toBe('confirm');
  expect(escape()).toBe(false);
});
