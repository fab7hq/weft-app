// What a refusal says beside a button: a word by its code, a team's problems
// as file:line why, Weft said no for a code with no word.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { refused } from '../src/refused';
import { use } from '../src/words';

use(JSON.parse(readFileSync('web/public/words.json', 'utf8')));

test('a refusal says the word for its code, not its message', () => {
  expect(refused({ type: 'error', code: 'not_running', message: 'game-research does not run, so it has nothing to stop' })).toBe('Not running');
  expect(refused({ type: 'error', code: 'unknown_weave', message: 'no .fab7/weaves/x/team.md in /a or above' })).toBe('No such team');
});

test('a code with no word says Weft said no', () => {
  expect(refused({ type: 'error', code: 'held', message: 'Not started: Weft did not answer' })).toBe('Weft said no');
  expect(refused({ type: 'error', message: 'no code' })).toBe('Weft said no');
});

test('a Save refused for its problems says each as file:line why, never its fix', () => {
  const message = JSON.stringify([
    { file: 'agents/scout.md', line: 3, check: 'harness', why: 'no app named claud', fix: 'Write claude' },
    { file: 'team.md', line: null, why: 'no lead', fix: 'Name a lead' },
  ]);
  expect(refused({ type: 'error', code: 'weave_unreadable', message })).toBe('agents/scout.md:3 no app named claud · team.md no lead');
});

test('problems that are not a list say the word for the code', () => {
  expect(refused({ type: 'error', code: 'weave_unreadable', message: '[not json' })).toBe('team.md unreadable');
  expect(refused({ type: 'error', code: 'weave_unreadable', message: '[]' })).toBe('team.md unreadable');
});

test('a press that could not reach Weft says No connection', () => {
  expect(refused(null)).toBe('No connection');
  expect(refused({ type: 'error', code: 'unknown', lost: true, message: 'Not known: the connection closed.' })).toBe('No connection');
});
