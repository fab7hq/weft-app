// What this device holds of each agent: what was chosen, what was said and is
// on its way, and the draft; kept as the machine tells of the session again.
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { current } from '../src/machine';
import type { AgentSession, Message } from '../src/session';
import { back, answers, comingOf, forget, heardOf, pick, remaining, reset, setDraft, talkOf, write } from '../src/talks';
import { use } from '../src/words';

// The page's own, which the address asks for as it is read.
vi.hoisted(() => Object.assign(globalThis, { addEventListener: () => {}, history: { state: null, replaceState: () => {}, pushState: () => {} } }));

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));
beforeEach(reset);

const session = (more: Partial<AgentSession> = {}): AgentSession => ({
  pane: 1, harness: 'claude', folder: '/w', session: 's', runs: 'headless', turn: false, asks: [], model: 'opus', models: [], effort: null,
  efforts: [], signed_out: false, hooks_to_review: 0, servers_to_review: 0, error: null, stopped: null, judge: null, unit: 'session:s', eval: null, sending: [], inbox: [], ...more,
});
const ask = (id: number) => ({ id, child: null, tool: 'Bash', command: 'cargo build', for_session: true });
const message = (id: string, at = 1000): Message => ({ id, text: id, at, state: 'handed', team: false });

describe('what an agent asks', () => {
  it('keeps what was chosen while the session is told again, and starts over at the next request', () => {
    heardOf('a', null, session({ asks: [ask(4)] }));
    pick('a', 0, 1, false);
    heardOf('a', session({ asks: [ask(4)] }), session({ asks: [ask(4), ask(5)], turn: true }));
    expect(talkOf('a').answering?.picked).toEqual([[1]]);
    heardOf('a', session({ asks: [ask(4)] }), session({ asks: [ask(5)] }));
    expect(talkOf('a').answering).toMatchObject({ need: { is: 'ask', id: 5 }, picked: [[]] });
    heardOf('a', session({ asks: [ask(5)] }), session());
    expect(talkOf('a').answering).toBeNull();
  });

  it('is there again, as it was chosen, when its answer was not taken', () => {
    heardOf('a', null, session({ asks: [ask(4)] }));
    write('a', 0, 'the tests first', false);
    answers('a');
    expect(talkOf('a').answering).toMatchObject({ sent: true, own: ['the tests first'] });
    back('a');
    expect(talkOf('a').answering).toMatchObject({ sent: false, own: ['the tests first'] });
  });
});

describe('a message on its way', () => {
  it('shows after its agent took it, until the conversation has it', () => {
    heardOf('a', session({ sending: [message('one'), message('two', 5000)] }), session({ sending: [message('two', 5000)] }));
    expect(talkOf('a').landed.map((x) => x.id)).toEqual(['one']);
    heardOf('a', session({ sending: [message('two', 5000)] }), session());
    const landed = talkOf('a').landed;
    const said = (at: number) => ({ kind: 'person' as const, at });
    expect(remaining(landed, [said(-5000)]).map((x) => x.id)).toEqual(['one', 'two']);
    expect(remaining(landed, [said(0), { kind: 'agent', at: 1500 }]).map((x) => x.id)).toEqual(['two']);
    expect(remaining(landed, [said(0), said(5000)])).toEqual([]);
  });

  it('is not taken for the message sent a moment before it', () => {
    const landed = [message('and the tests', 1900)];
    const said = (text: string, at: number) => ({ kind: 'person', text, at });
    const left = (...items: ReturnType<typeof said>[]) => remaining(landed, items).map((x) => x.id);
    expect(left(said('fix it', 1000))).toEqual(['and the tests']);
    // The app's clock is a little behind.
    expect(left(said('fix it', 1000), said('and the tests', 1600))).toEqual([]);
  });

  it('stays until a conversation without times has its words', () => {
    const landed = [message('/plan fix it'), message('go on', 5000)];
    const said = (...texts: string[]) => texts.map((text) => ({ kind: 'person', at: null, text }));
    const left = (...texts: string[]) => remaining(landed, said(...texts)).map((x) => x.id);
    expect(left('hello', 'and then')).toEqual(['/plan fix it', 'go on']);
    expect(left('hello', 'fix it')).toEqual(['go on']);
    expect(left('hello', 'fix it', 'go on')).toEqual([]);
  });

  it('is shown once when the conversation has it before its agent says that it took it', () => {
    const waiting: Message = { ...message('next', 1500), state: 'waiting' };
    const said = { kind: 'person', at: 1200 };
    const shown = (landed: Message[], sending: Message[], items: (typeof said)[]) => comingOf(landed, sending, items).map((x) => [x.message.id, x.sending]);
    expect(shown([], [message('one'), waiting], [])).toEqual([['one', true], ['next', true]]);
    expect(shown([], [message('one'), waiting], [said])).toEqual([['next', true]]);
    expect(shown([message('one')], [message('two', 5000), waiting], [said])).toEqual([['two', true], ['next', true]]);
    expect(shown([message('one')], [message('two', 5000)], [])).toEqual([['one', false], ['two', true]]);
  });

  it('is not put at the end when an older page has it', () => {
    const taken = [message('one'), message('two', 5000), message('three', 9000)];
    const work = { kind: 'agent', at: 8000 };
    const shown = (items: (typeof work)[], older: boolean) => comingOf(taken, [], items, older).map((x) => x.message.id);
    expect(shown([work], true)).toEqual(['three']);
    expect(shown([work, { kind: 'person', at: 9000 }], true)).toEqual([]);
    expect(shown([work], false)).toEqual(['one', 'two', 'three']);
    // Taken after a long wait, and not told as taken yet: it is still on its way.
    expect(comingOf([], [message('held')], [work], true)).toHaveLength(1);
  });

  it('gives its words back before the draft when it could not be taken', () => {
    setDraft('a', 'and then');
    back('a', 'run the tests');
    expect(talkOf('a').draft).toBe('run the tests\nand then');
    setDraft('a', '');
    back('a', 'run the tests');
    expect(talkOf('a').draft).toBe('run the tests');
  });
});

it('forgets every draft when the person leaves', () => {
  const kept = new Map([['weft.drafts', JSON.stringify({ a: 'a secret plan' })]]);
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
  setDraft('b', 'another');
  forget();
  expect([talkOf('b').draft, kept.size]).toEqual(['', 0]);
  vi.unstubAllGlobals();
});

describe('a step picked for the message', () => {
  it('stays with its words until they go, and comes back with them', () => {
    setDraft('a', 'Move the parser', 'plan');
    setDraft('a', 'Move the parser out');
    expect(talkOf('a')).toMatchObject({ draft: 'Move the parser out', step: 'plan' });
    setDraft('a', '', null);
    expect(talkOf('a')).toMatchObject({ draft: '', step: null });
    back('a', 'Move the parser out', 'plan');
    expect(talkOf('a')).toMatchObject({ draft: 'Move the parser out', step: 'plan' });
  });
});

it('two machines whose agents have one name each have their own draft', () => {
  reset();
  const on = (id: string) => void (current.value = { id } as typeof current.value);
  on('one');
  setDraft('weft:0', 'for the first');
  on('two');
  expect(talkOf('weft:0').draft).toBe('');
  on('one');
  expect(talkOf('weft:0').draft).toBe('for the first');
  // A question answered on the machine goes, there as on one machine.
  heardOf('weft:0', null, session({ asks: [ask(4)] }));
  expect(talkOf('weft:0').answering).not.toBeNull();
  heardOf('weft:0', session({ asks: [ask(4)] }), session());
  expect(talkOf('weft:0').answering).toBeNull();
  current.value = null;
  reset();
});
