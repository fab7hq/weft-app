// What each step sends, as the machine says it, and a rule changed among the others.
import { describe, expect, it } from 'vitest';
import { type StepSet, sentBy, stepOf, whole, withRule } from '../src/steps';

const review: StepSet = {
  step: 'review',
  rules: [{ text: 'Change no file.', on: true }, { text: 'No.', on: false }, { text: 'Leave out style.', on: true }],
  commands: { codex: { command: '/review', adds: 'Review what is not committed.' }, antigravity: { command: '' } },
  changed: false,
};

describe('a step', () => {
  it('sends its command, the words, and the rules that are on', () => {
    expect(whole('The login', sentBy(review, 'codex'))).toBe('/review The login\n\nReview what is not committed.\nChange no file.\nLeave out style.');
    expect(whole('The login', sentBy(review, 'antigravity'))).toBe('The login\n\nChange no file.\nLeave out style.');
    expect(whole('The login', sentBy({ ...review, rules: [] }, 'antigravity'))).toBe('The login');
  });

  it('is one of the four, or none', () => {
    expect([stepOf('plan'), stepOf('ship'), stepOf(undefined)]).toEqual(['plan', null, null]);
  });
});

describe('a rule', () => {
  it('is changed in its place, added at the end, and goes once its text is emptied', () => {
    const { rules } = review;
    expect(withRule(rules, 1, { on: true })[1]).toEqual({ text: 'No.', on: true });
    expect(withRule(rules, 1, { text: 'Yes.' })[1]).toEqual({ text: 'Yes.', on: false });
    expect(withRule(rules, 3, { text: 'More.' })).toEqual([...rules, { text: 'More.', on: true }]);
    expect(withRule(rules, 0, { text: ' ' })).toEqual(rules.slice(1));
    expect(withRule(rules, 3, { text: '' })).toEqual(rules);
  });
});
