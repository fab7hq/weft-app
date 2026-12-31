// Making a team: its pane opens once the machine lists its agent, and Save goes to the team, if the person is still there.
import { asked, fresh, messages } from './machine';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { Making } from '../src/making';
import { go, here, reset } from '../src/nav';
import { agents, weaves } from '../src/said';
import { makingOfAgent, saveMaking, startMaking, testMaking } from '../src/teams';
import { use } from '../src/words';

vi.mock('../src/machine', () => import('./machine'));

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));
const page = { name: 'new_team', machine: 'mac', project: 'web' } as const;
const agent = { agent: 'web-7', project: 'web', harness: 'claude', running: true, turn: 'ready' } as never;
beforeEach(() => {
  fresh();
  agents.value = [];
  weaves.value = {};
  reset({ name: 'tree', machine: 'mac' });
  go(page);
});

it('opens the pane in place of the page once its agent is listed', async () => {
  const why = startMaking('mac', 'web', 'claude');
  expect(messages()).toMatchObject([{ type: 'weave', project: 'web' }]);
  await asked[0]!.answer({ type: 'ok', answer: { pane: 7 } });
  expect([await why, here()]).toEqual([null, page]);
  agents.value = [agent];
  expect(here()).toEqual({ name: 'agent', machine: 'mac', agent: 'web-7' });
  expect(makingOfAgent('web-7')).toMatchObject({ project: 'web', making: { pane: 7, kind: 'new' } });
});

it('leaves the person where they went, and says why it did not start', async () => {
  void startMaking('mac', 'web', 'claude');
  go({ name: 'history', machine: 'mac', project: 'web' });
  await asked[0]!.answer({ type: 'ok', answer: { pane: 7 } });
  agents.value = [agent];
  expect(here()?.name).toBe('history');
  const why = startMaking('mac', 'web', 'claude');
  await asked[1]!.answer({ type: 'ok', answer: { why: 'No room' } });
  expect(await why).toBeTruthy();
});

it('goes to the team once saved, and stays with why when it was not', async () => {
  const making = { pane: 7, name: 'news' } as Making;
  const no = saveMaking('mac', 'web', making);
  expect(messages()).toEqual([{ type: 'weave', project: 'web', verb: { verb: 'apply', making: 7 } }]);
  await asked[0]!.answer({ type: 'ok', answer: { applied: false, why: 'It does not read' } });
  expect([!!(await no), here()]).toEqual([true, page]);
  const yes = saveMaking('mac', 'web', making);
  await asked[1]!.answer({ type: 'ok', answer: { applied: true } });
  expect([await yes, here()]).toEqual([null, { name: 'team', machine: 'mac', project: 'web', weave: 'news' }]);
  void testMaking('web', 'news');
  expect(messages()[2]).toEqual({ type: 'weave', project: 'web', verb: { verb: 'test', name: 'news' } });
});
