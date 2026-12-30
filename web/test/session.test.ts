// A headless agent's session on this device: what it needs of the person, how
// that is answered, and its Eval line.
import { readFileSync } from 'node:fs';
import { beforeAll, expect, test } from 'vitest';
import { type Answering, answerOf, answeringOf, asksFor, childOf, choose, chooses, keptOf, landed, lasted, needOf, nowOf, runsIn, sideOf, span, stillOf, write, type AgentSession, whyOf } from '../src/session';
import { evalOf, lineSaid, ready } from '../src/evalline';
import { use } from '../src/words';

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));

const session = (more: Partial<AgentSession> = {}): AgentSession => ({
  pane: 1, harness: 'claude', folder: '/w', session: 's', runs: 'headless', turn: false, asks: [], model: '', models: [], effort: null, efforts: [],
  signed_out: false, hooks_to_review: 0, servers_to_review: 0, error: null, stopped: null, judge: null, unit: 'session:u', eval: { is: 'nothing' }, sending: [], inbox: [], ...more,
});
const run = (more = {}) => ({ id: 7, child: null, tool: 'Bash', input: {}, command: 'cargo publish', for_session: true, ...more });

test('what stops a session is said one thing at a time, the folder and its sign-in first', () => {
  expect(needOf(session())).toBe(null);
  expect(needOf(session({ runs: 'untrusted', asks: [run()] }))).toEqual({ is: 'trust' });
  expect(needOf(session({ signed_out: true, hooks_to_review: 2 }))).toEqual({ is: 'signed_out' });
  expect(needOf(session({ hooks_to_review: 2, servers_to_review: 1 }))).toEqual({ is: 'hooks', n: 2 });
  expect(needOf(session({ servers_to_review: 1 }))).toEqual({ is: 'servers', n: 1 });
  // Put away, they must not hide what the agent asks.
  expect(needOf(session({ hooks_to_review: 2, asks: [run()] }))?.is).toBe('ask');
  expect(needOf(session({ asks: [run()] }))).toEqual({ is: 'ask', id: 7 });
  expect(needOf(session({ runs: 'terminal', asks: [run()] }))).toBe(null);
  expect(needOf(session({ runs: 'ended', signed_out: true }))).toBe(null);
});

test('the side pane has a part for each thing that is there, and guesses nothing its app left out', () => {
  const now = Date.UTC(2026, 0, 1, 12);
  expect(sideOf(session(), now)).toEqual([]);
  const s = session({
    running: [
      { id: 'w', kind: 'wake', name: '', since: now },
      { id: 'c', kind: 'command', name: '', since: now - 61_000, printed: 'ok' },
      { id: 'a', kind: 'agent', name: '', since: now - 3_700_000, doing: { kind: 'thinking', since: now }, stops: true },
    ],
    done: [{ id: 'x', name: 'one', since: 0, at: 5_000 }, { id: 'y', name: 'two', since: 0, at: 5_000, how: 'stopped', said: 'half' }, { id: 'z', name: 'three', since: 0, at: 5_000, how: 'failed' }],
    list: [{ text: 'a', is: 'done' }, { text: 'b', is: 'dropped' }, { text: 'c', is: 'to_do' }],
  });
  expect(runsIn(s)).toBe(2);
  const said = sideOf(s, now).map((g) => [g.title, ...g.rows.map((r) => [r.mark, r.name, r.time, r.under, r.stop].join('|'))]);
  expect(said).toEqual([
    ['Sub Agents', '●|Sub agent|1 h 1 min|Thinking|a', '!|three|5 s|Failed|', '□|two|5 s|Stopped|', '□|one|5 s||'],
    ['Commands', '●|A command|1 min|ok|'],
    ['Waiting for', '◆|Its timer|||'],
    ['Its list · 1 of 2', '✓|a|||', '✗|b|||', '–|c|||'],
  ]);
  expect([0, 59_999, 60_000, 3_600_000].map(span)).toEqual(['0 s', '59 s', '1 min', '1 h 0 min']);
});

test('what it left running is named, and only a subagent keeps it working', () => {
  const runs = (kind: 'agent' | 'command' | 'wake', name = '', at?: number) => ({ id: name + kind, kind, name, since: 1, at });
  expect(stillOf(session())).toBe(null);
  expect(stillOf(session({ running: [runs('command', 'cargo test\n  -p login')] }))).toEqual({ said: 'cargo test still runs', one: true });
  expect(stillOf(session({ running: [runs('agent')] }))).toEqual({ said: 'A subagent still works', one: true });
  expect(stillOf(session({ running: [runs('wake', '', Date.UTC(2026, 0, 1, 9, 5))] }))?.said).toMatch(/^It wakes itself at \d\d:\d5$/);
  expect(stillOf(session({ running: [runs('command', 'ls'), runs('agent')] }))).toEqual({ said: '2 things still run', one: false });
  expect(nowOf(session({ running: [runs('command', 'ls')] }), 'claude')).toBe(null);
  expect(nowOf(session({ running: [runs('agent')] }), 'claude')?.said).toBe('Working');
});

test('a command is allowed once, for the session, or refused, and nothing goes before it is chosen', () => {
  const s = session({ asks: [run()] });
  const [c] = chooses(s.asks[0], 'claude');
  expect(c.options.map((o) => o.label)).toEqual(['Allow cargo publish once', 'Allow cargo publish for this session', 'Deny']);
  let a = answeringOf(s)!;
  expect(answerOf(a, s)).toBe(null);
  a = choose(a, 0, 1, false);
  expect(answerOf(a, s)).toEqual({ verb: { verb: 'answer', ask: 7, allow: true, for_session: true, picked: [] }, words: null });
  expect(keptOf(s, answerOf(a, s)!.verb, '11:28')).toBe('You allowed cargo publish for this session, 11:28');
  a = choose(a, 0, 2, false);
  expect(answerOf(a, s)!.verb.allow).toBe(false);
});

test('words written in place of an answer refuse the command and are the next message', () => {
  const s = session({ asks: [run()] });
  let a = choose(answeringOf(s)!, 0, 0, false);
  a = write(a, 0, 'Use a dry run', false);
  expect(a.picked[0]).toEqual([]);
  expect(answerOf(a, s)).toEqual({ verb: { verb: 'answer', ask: 7, allow: false, for_session: false, picked: [] }, words: 'Use a dry run' });
});

test('a yes that allows more than the command says so, and a tool with none is named', () => {
  const wide = chooses(run({ also: { cwd: '/' } }), 'claude')[0];
  expect(wide.options[0].label).toBe('Allow all of this once');
  const tool = chooses(run({ command: null }), 'claude')[0];
  expect(tool.options.map((o) => o.label)).toEqual(['Allow it once', 'Deny']);
});

test('every question is answered before any goes, by its options or the person’s own words', () => {
  const q = (text: string, many: boolean) => ({ text, many, options: [{ label: 'Teal', about: '' }, { label: 'Blue', about: 'calm' }] });
  const s = session({ asks: [{ id: 3, child: null, questions: [q('Which?', true), q('And then?', false)] }] });
  let a: Answering = answeringOf(s)!;
  a = choose(choose(a, 0, 0, true), 0, 1, true);
  expect(answerOf(a, s)).toBe(null);
  a = write(a, 1, 'Neither', false);
  expect(answerOf(a, s)!.verb.picked).toEqual([['Teal', 'Blue'], ['Neither']]);
  a = choose(a, 0, 0, true);
  expect(answerOf(a, s)!.verb.picked).toEqual([['Blue'], ['Neither']]);
});

test('a message its agent took is shown until the conversation has it; one it may not have is not', () => {
  const m = (id: string) => ({ id, text: id, at: 5, state: 'handed' as const, team: false });
  const was = session({ sending: [m('a'), m('b'), m('c')] });
  const now = session({ sending: [m('c')], inbox: [{ ...m('b'), state: 'unconfirmed' }] });
  expect(landed(was, now).map((x) => x.id)).toEqual(['a']);
  expect(landed(was, session({ ...now, runs: 'ended' }))).toEqual([]);
});

test('a message that is not with its agent says why, and when one that waits goes', () => {
  const x = (state: 'waiting' | 'not_sent' | 'unconfirmed', gone?: string) => ({ id: 'a', text: 'a', at: 5, state, team: false, ...(gone && { gone }) });
  const ask = { id: 1, child: null, tool: 'Bash', input: {} };
  expect(whyOf(session(), x('unconfirmed'))).toBe('claude may have it');
  expect(whyOf(session(), x('not_sent', 'colours.png'))).toBe('colours.png is gone');
  expect(whyOf(session(), x('not_sent'))).toBe('claude could not take it');
  expect(whyOf(session({ runs: 'terminal' }), x('waiting'))).toBe('goes when claude’s terminal closes');
  expect(whyOf(session({ runs: 'ended' }), x('waiting'))).toBe('goes when claude runs again');
  expect(whyOf(session({ asks: [ask] }), x('waiting'))).toBe('goes once you answer claude');
});

test('the Eval line says what there is to check, and opens the Eval it is about', () => {
  const now = Date.UTC(2026, 11, 20, 11, 30);
  const said = (e: AgentSession['eval'], on?: string) => lineSaid(e, 'claude', now, 3_600_000, on);
  expect(said({ is: 'nothing' })).toBe('nothing to check yet');
  expect(said({ is: 'works' })).toBe('when claude finishes');
  expect(said({ is: 'check', files: 1 })).toBe('1 file to check');
  expect(said({ is: 'reading', eval: 'e', files: 3, since: now - 78_000 })).toBe('reading 3 files · 1:18');
  expect(said({ is: 'found', eval: 'e', found: '5 to look at' })).toBe('5 to look at');
  expect(said({ is: 'found', eval: 'e', found: '5 to look at' }, 'e')).toBe('nothing changed since');
  expect(said({ is: 'more', eval: 'e', files: 2 })).toBe('2 files changed since the last');
  expect(said({ is: 'more', eval: 'e', files: 2 }, 'e')).toBe('2 files changed since this one');
  expect(said({ is: 'stopped', at: now - 180_000, files: 3 })).toBe('stopped at 12:27 · 3 files to check');
  expect(said({ is: 'failed', eval: 'e', at: now - 180_000, files: 3 })).toBe('failed at 12:27 · 3 files to check');
  expect(ready({ is: 'failed', eval: 'e', at: 0, files: 3 })).toBe(true);
  expect(said(null)).toBe('not known yet');
  expect([ready({ is: 'more', eval: 'e', files: 2 }), ready({ is: 'works' }), ready(null)]).toEqual([true, false, false]);
  expect([evalOf({ is: 'more', eval: 'e', files: 2 }), evalOf({ is: 'check', files: 1 })]).toEqual(['e', null]);
});

test('the line under its messages says what its turn does, by its app\'s events, and never guesses', () => {
  const working = session({ turn: true });
  const said = (s: AgentSession) => nowOf(s, 'claude') && (({ mark, said, tool, code, since }) => ({ mark, said, tool, code, since }))(nowOf(s, 'claude')!);
  expect(said(session({ runs: 'starting', turn: null }))).toEqual({ mark: 'works', said: 'Starting claude', tool: null, code: null, since: null });
  expect(said(session({ turn: true, doing: { kind: 'thinking', since: 4 } }))).toEqual({ mark: 'works', said: 'Thinking', tool: null, code: null, since: 4 });
  expect(said(session({ turn: true, doing: { kind: 'tool', tool: 'Bash', arg: 'cargo test -p login', since: 9 } })))
    .toEqual({ mark: 'works', said: 'Running Bash', tool: 'Bash', code: 'cargo test -p login', since: 9 });
  expect(said(session({ turn: true, doing: { kind: 'tool', tool: 'Read', arg: '', since: 9 } }))?.code).toBe(null);
  expect(said(session({ turn: true, doing: { kind: 'writing', since: 2 } }))).toEqual({ mark: 'works', said: 'Writing', tool: null, code: null, since: null });
  // The app says nothing more: Working.
  expect(said(working)?.said).toBe('Working');
  // A subagent at work after the turn ended.
  expect(said(session({ running: [{ id: 'c1', kind: 'agent', name: '', since: 1 }] }))?.said).toBe('Working');
  // At rest, in its own terminal, or not known: no line.
  expect(nowOf(session(), 'claude')).toBe(null);
  expect(nowOf(session({ runs: 'terminal', turn: true }), 'claude')).toBe(null);
  expect(nowOf(session({ turn: null }), 'claude')).toBe(null);
});

test('the line names a request while one waits, a command\'s first line as code', () => {
  const asking = session({ turn: true, doing: { kind: 'thinking', since: 1 }, asks: [run({ command: 'rm it\nand more' })] });
  expect(nowOf(asking, 'claude')).toEqual({ mark: 'needs', said: 'Asks to run Bash', tool: 'Bash', code: 'rm it', since: null });
  expect(nowOf(session({ asks: [run({ command: null, tool: 'Edit' })] }), 'claude')?.said).toBe('Asks to use Edit');
  expect(nowOf(session({ asks: [{ id: 3, child: null, questions: [] }] }), 'claude')?.said).toBe('Asks a question');
  expect(nowOf(session({ signed_out: true }), 'claude')).toMatchObject({ mark: 'needs', said: 'Asks to sign in' });
  expect(asksFor(session({ hooks_to_review: 1 }))).toBe('asks about its setup');
  // A turn that runs comes before what its app asks in its own terminal.
  expect(nowOf(session({ turn: true, hooks_to_review: 1 }), 'claude')?.said).toBe('Working');
});

test('its seconds show from 3 s on', () => {
  expect(lasted(null, 10_000)).toBe(null);
  expect(lasted(10_000, 12_999)).toBe(null);
  expect(lasted(10_000, 13_000)).toBe('3 s');
  expect(lasted(10_000, 22_400)).toBe('12 s');
});

test('a sub agent says how it stands until nothing is told of it', () => {
  const s = session({
    running: [{ id: 'a', kind: 'agent', name: 'Look\nround', since: 0 }, { id: 'b', kind: 'command', name: 'ls', since: 0 }],
    done: [{ id: 'c', name: '', since: 0, at: 120_000, how: 'stopped', said: '' }, { id: 'd', name: '', since: 0, at: 120_000, said: '' }],
  } as Partial<AgentSession>);
  const of = (id: string) => {
    const c = childOf(s, id, 130_000);
    return c && [c.name, c.said, c.works];
  };
  expect(['a', 'b', 'c', 'd', 'e'].map(of)).toEqual([['Look', 'working · 2 min', true], null, ['Sub agent', 'stopped · 2 min', false], ['Sub agent', 'ended · 2 min', false], null]);
});
