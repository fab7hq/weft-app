import { describe, expect, it } from 'vitest';
import { mentionAt, put } from '../src/mention';

describe('a file named in the message field', () => {
  it('is the word at the caret that starts with @', () => {
    expect(mentionAt('look at @src/lo', 15)).toEqual({ from: 8, sought: 'src/lo' });
    expect(mentionAt('@', 1)).toEqual({ from: 0, sought: '' });
    expect(mentionAt('a line\n@x', 9)).toEqual({ from: 7, sought: 'x' });
    expect(mentionAt('mail me@home', 12)).toBeNull();
    expect(mentionAt('@src done', 9)).toBeNull();
  });

  it('takes the place of what was typed for it', () => {
    expect(put('look at @lo please', { from: 8, sought: 'lo' }, 'src/login.rs')).toEqual({ text: 'look at @src/login.rs please', caret: 21 });
    expect(put('@lo', { from: 0, sought: 'lo' }, 'src/login.rs')).toEqual({ text: '@src/login.rs ', caret: 14 });
  });
});
