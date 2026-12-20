// Undo's reads and its act, each on the Eval whose work goes back.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { commitCount, commitsRead, undoMessage } from '../src/undo';
import { use } from '../src/words';

use(JSON.parse(readFileSync('web/public/words.json', 'utf8')));

it('reads the commits an Eval\'s work may go back to and sends the one picked', () => {
  expect(commitsRead('/p', 'evl_1')).toEqual({ type: 'read', what: 'commits', project: '/p', unit: 'evl_1' });
  expect(undoMessage('/p', 'evl_1', 'abc1234')).toEqual({ act: 'undo', project: '/p', eval: 'evl_1', text: 'abc1234' });
  expect([commitCount(1), commitCount(3)]).toEqual(['1 commit', '3 commits']);
});
