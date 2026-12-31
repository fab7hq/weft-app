// Starting an agent, and a session again: its page opens only if the person is still where they asked.
import { asked, fresh, link, messages } from './machine';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { go, here, reset } from '../src/nav';
import { resume, startAgent } from '../src/starting';
import { works } from '../src/waits';
import { use } from '../src/words';

vi.mock('../src/machine', () => import('./machine'));

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));
beforeEach(() => (fresh(), reset({ name: 'tree', machine: 'mac' })));

const page = { name: 'start', machine: 'mac', from: 'web', project: 'web' } as const;

it('opens the new agent in place of the page it was asked on', async () => {
  go(page);
  void startAgent('mac', 'web', 'claude', 'work');
  expect(messages()).toEqual([{ type: 'start', project: 'web', harness: 'claude', account: 'work' }]);
  expect(works.value).toMatchObject([{ of: 'start web claude', about: 'web' }]);
  await asked[0]!.answer({ type: 'ok', agent: 'a1' });
  expect([here(), works.value]).toEqual([{ name: 'agent', machine: 'mac', agent: 'a1' }, []]);
});

it('leaves the person where they went meanwhile', async () => {
  go(page);
  void startAgent('mac', 'web', 'claude', undefined);
  go({ name: 'agent', machine: 'mac', agent: 'other' });
  await asked[0]!.answer({ type: 'ok', agent: 'a1' });
  expect(here()).toEqual({ name: 'agent', machine: 'mac', agent: 'other' });
});

it('goes to the agent that holds a session already', async () => {
  void resume('mac', 'web', 'claude', 's1');
  expect(messages()).toEqual([{ type: 'start', project: 'web', harness: 'claude', resume: 's1' }]);
  await asked[0]!.answer({ type: 'error', code: 'running', agent: 'a2' });
  expect(here()).toEqual({ name: 'agent', machine: 'mac', agent: 'a2' });
});

it('sends nothing while not connected', async () => {
  link.value = 'reconnecting';
  await startAgent('mac', 'web', 'claude', undefined);
  expect([asked, here()?.name]).toEqual([[], 'tree']);
});
