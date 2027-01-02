import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { AgentSession } from '../src/session';
import { conversation, filled, type Limit, limitsOf } from '../src/uses';
import { use } from '../src/words';

use(JSON.parse(readFileSync('web/public/words.json', 'utf8')));

const HOUR = 3_600_000;
const now = Date.UTC(2026, 0, 1, 12); // a Thursday
const session = (told: Partial<AgentSession>) => told as AgentSession;
const said = (limits: Limit[], offset = 0) => limitsOf(limits, now, offset).map((g) => [g.name, ...g.limits.map((u) => [u.name, u.said, u.percent])]);

test('how full a conversation is, once its app tells it', () => {
  expect(conversation(session({ context: { used: 124_400, size: 200_000 } }))).toEqual({ name: 'This conversation', said: '62% full', percent: 62 });
  expect(conversation(session({}))).toBeNull();
  expect(filled(session({ context: { used: 5, size: 0 } }))).toBeNull();
});

test('each limit is said by what is left, and one that is over is left out', () => {
  const limits = [
    { minutes: 300, percent: 41, resets: now + 4 * HOUR },
    { minutes: 10_080, percent: 20, resets: now + 4 * 24 * HOUR },
    { minutes: 10_080, model: 'Fable', percent: 0, resets: now + 4 * 24 * HOUR },
    { minutes: 43_200, percent: 7, resets: now + 7 * 24 * HOUR },
    { minutes: 45, percent: 100, resets: null },
    { minutes: 1_440, percent: 99, resets: now - 1 },
    { plan: 'Free', percent: 3 },
    { minutes: 2_880, count: 12 },
    { minutes: 300 },
    {},
  ];
  expect(said(limits)).toEqual([[
    null,
    ['5-hour limit', '59% left · resets 16:00', 59],
    ['Week', '80% left · resets Monday', 80],
    ['Week · Fable', '100% left · resets Monday', 100],
    ['Month', '93% left · resets Jan 8', 93],
    ['45-minute limit', '0% left', 0],
    ['Free plan', '97% left', 97],
    ['2-day limit', '12 left', null],
    ['5-hour limit', 'not known', null],
    ['Limit', 'not known', null],
  ]]);
  expect(said([limits[0]], 9 * HOUR)).toEqual([[null, ['5-hour limit', '59% left · resets Friday', 59]]]);
  expect(limitsOf(undefined, now, 0)).toEqual([]);
});

test('the models that share limits have them under their name', () => {
  const limits = [{ group: 'A', minutes: 300, percent: 2 }, { group: 'A', minutes: 10_080, percent: 1 }, { group: 'B', minutes: 300, percent: 0 }];
  expect(said(limits)).toEqual([['A', ['5-hour limit', '98% left', 98], ['Week', '99% left', 99]], ['B', ['5-hour limit', '100% left', 100]]]);
});
