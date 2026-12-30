import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { AgentSession } from '../src/session';
import { filled, usesOf } from '../src/uses';
import { use } from '../src/words';

use(JSON.parse(readFileSync('web/public/words.json', 'utf8')));

const HOUR = 3_600_000;
const now = Date.UTC(2026, 0, 1, 12); // a Thursday
const session = (told: Partial<AgentSession>) => told as AgentSession;

test('each use is said as its app told it, and what is over is left out', () => {
  const s = session({
    context: { used: 124_400, size: 200_000 },
    limits: [
      { minutes: 300, percent: 41, resets: now + 4 * HOUR },
      { minutes: 10_080, percent: 20, resets: now + 4 * 24 * HOUR },
      { minutes: 43_200, percent: 7, resets: now + 7 * 24 * HOUR },
      { minutes: 45, percent: 1, resets: null },
      { minutes: 1_440, percent: 99, resets: now - 1 },
    ],
  });
  expect(usesOf(s, now, 0).map((u) => [u.name, u.said])).toEqual([
    ['This conversation', '62% full'],
    ['5-hour limit', '41% · resets 16:00'],
    ['Week', '20% · resets Monday'],
    ['30-day limit', '7% · resets Jan 8'],
    ['45-minute limit', '1%'],
  ]);
  expect(usesOf(s, now, 9 * HOUR)[1].said).toBe('41% · resets Friday');
  expect(usesOf(session({}), now, 0)).toEqual([]);
  expect(filled(session({ context: { used: 5, size: 0 } }))).toBeNull();
});
