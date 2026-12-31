// Asking for an Eval: its page opens at once, and becomes the Eval's, goes, or gives way to what is asked first.
import { asked, fresh, messages, settled } from './machine';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { askEval, asked as dialog, evalOpens, pick, openMenu, proceed } from '../src/evalasking';
import { go, here, reset, stack } from '../src/nav';
import { failed } from '../src/waits';
import { use } from '../src/words';

vi.mock('../src/machine', () => import('./machine'));

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));
beforeEach(() => (fresh(), (failed.value = null), reset({ name: 'agent', machine: 'mac', agent: 'a' })));

const reader = { harness: 'codex', model: { id: 'm', name: 'M' }, models: [], effort: null, efforts: [] };
const opening = { name: 'eval_opening', machine: 'mac', project: 'web', unit: 'session:s', from: 'Fix it' };
/** Asked, and Proceed pressed: the answer to come is the last. */
function proceeds() {
  askEval('web', 'session:s', 'claude', 'Fix it');
  void proceed(dialog.value!, reader);
  return asked.at(-1)!;
}

it('reads what it would read, the settings and the readers, and nothing starts', () => {
  askEval('web', 'session:s', 'claude', 'Fix it');
  expect(messages()).toEqual([{ type: 'settings' }, { type: 'settings', what: 'harnesses' }, { type: 'read', what: 'review', project: 'web', unit: 'session:s' }]);
});

it('takes no answer meant for a dialog opened before', async () => {
  askEval('web', 'session:s', 'claude', 'Fix it');
  askEval('web', 'session:t', 'claude', 'Next');
  await asked[2]!.answer({ type: 'ok', review: { review: 'old' } });
  expect(dialog.value).toMatchObject({ unit: 'session:t', read: { got: null } });
});

it('picks a model of the reader shown, and lets the model go with another reader', () => {
  askEval('web', 'session:s', 'claude', 'Fix it');
  openMenu('model');
  pick('m2', reader);
  expect(dialog.value).toMatchObject({ menu: null, picked: { harness: 'codex', model: 'm2', effort: null } });
  openMenu('reader');
  pick('claude', reader);
  expect(dialog.value?.picked).toEqual({ harness: 'claude', model: null, effort: null });
});

it('shows its page at once, then the Eval in its place', async () => {
  const open = proceeds();
  expect([dialog.value, here(), evalOpens('web', 'session:s')]).toEqual([null, opening, true]);
  await open.answer({ type: 'ok', answer: { eval: 'e1' } });
  expect([here(), evalOpens('web', 'session:s')]).toEqual([{ name: 'eval', machine: 'mac', project: 'web', eval: 'e1' }, false]);
});

it('becomes the Eval under a page the person went on to', async () => {
  const open = proceeds();
  go({ name: 'agent', machine: 'mac', agent: 'b' });
  await open.answer({ type: 'ok', answer: { eval: 'e1' } });
  expect(stack.value.map((v) => v.name)).toEqual(['agent', 'eval', 'agent']);
});

it('goes when it did not open, and says why', async () => {
  await proceeds().answer({ type: 'error', code: 'unreached', message: 'no' });
  expect(here()).toEqual({ name: 'agent', machine: 'mac', agent: 'a' });
  expect(failed.value).toBeTruthy();
});

it('gives way to the settings to be read first, unless the person went on', async () => {
  await proceeds().answer({ type: 'error', code: 'settings_review' });
  expect([here(), failed.value]).toEqual([{ name: 'settings', machine: 'mac', section: 'eval' }, null]);
  reset({ name: 'agent', machine: 'mac', agent: 'a' });
  const open = proceeds();
  go({ name: 'agent', machine: 'mac', agent: 'b' });
  await open.answer({ type: 'error', code: 'settings_review' });
  await settled();
  expect(stack.value.map((v) => v.name)).toEqual(['agent', 'agent']);
  expect(failed.value).toBeTruthy();
});
