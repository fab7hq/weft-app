// An Eval's dialog: what it would read, against what, what can't be checked,
// and who reads it.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { type Review, openMessage, readerOf, rowsOf } from '../src/evalask';
import type { AgentSession } from '../src/session';
import { use } from '../src/words';

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));

const NOW = Date.UTC(2026, 11, 20, 12, 0);
const review = (more: Partial<Review> = {}): Review => ({
  cutoff: '2026-12-20T11:24:00Z', start: { from: 'session' }, unattributed: [], gaps: [], to_read: { files: 3, not_read: 1 }, messages: 2, decisions: 4, ...more,
});

describe('what an Eval would read', () => {
  it('says the files and since when, what you asked, and the decisions of the project', () => {
    expect(rowsOf(review(), 'session:s', 'weft', NOW, 0)).toEqual([
      { name: 'Reads', strong: '3 files', rest: 'changed since the session began, as they were at 11:24', faint: '1 more is generated or binary, so not read' },
      { name: 'Against', strong: 'your 2 messages here', rest: 'and 4 earlier decisions in weft' },
    ]);
  });

  it('says since the last Eval, or that it is one item of a team', () => {
    expect(rowsOf(review({ start: { from: 'eval' } }), 'session:s', 'weft', NOW, 0)[0].rest).toContain('since the last Eval');
    expect(rowsOf(review(), 'item:i', 'weft', NOW, 0)[0].rest).toContain('changed for this work');
  });

  it("names what can't be checked, one to a row, and who changed the rest nobody knows", () => {
    const rows = rowsOf(review({ gaps: ['the tests did not run'], unattributed: ['a.rs', 'b.rs'], messages: 0, decisions: 0 }), 'session:s', 'weft', NOW, 0);
    expect(rows.slice(1)).toEqual([
      { name: 'Against', strong: 'nothing you asked for is known', rest: '' },
      { name: 'Can’t check', strong: 'the tests did not run', rest: '' },
      { name: 'Can’t check', strong: 'a.rs, b.rs', rest: 'changed by nobody known' },
    ]);
  });
});

const session = (harness: string, more: Partial<AgentSession> = {}): AgentSession => ({
  pane: 1, harness, folder: '/w', session: 's', runs: 'headless', turn: false, asks: [], model: 'opus', models: [{ id: 'opus', name: 'Opus 5.5' }, { id: 'haiku', name: 'Haiku' }], effort: 'high',
  efforts: [{ id: 'low', name: 'low' }, { id: 'high', name: 'high' }], signed_out: false, hooks_to_review: 0, servers_to_review: 0, error: null, stopped: null, judge: null, unit: 'session:s', eval: null, sending: [], inbox: [], ...more,
});

describe('who reads it', () => {
  const all = [session('codex', { model: 'gpt', models: [{ id: 'gpt', name: 'GPT' }], effort: 'low' }), session('claude-code')];
  const none = { harness: null, model: null, effort: null };

  it("is the work's own app, on what its session runs on", () => {
    const r = readerOf({}, 'claude-code', none, all);
    expect(r).toMatchObject({ harness: 'claude-code', model: { name: 'Opus 5.5' }, effort: { name: 'high' }, set: false });
    expect(openMessage('/w', 'session:s', 'r1', r)).toEqual({ type: 'eval', project: '/w', unit: 'session:s', request: 'r1', harness: 'claude-code', model: 'opus', effort: 'high' });
  });

  it('is who settings say, and what they say it runs on is not sent again', () => {
    const r = readerOf({ routing: { eval: 'codex' }, eval: { debate: { read: { model: 'gpt-big' } } } }, 'claude-code', none, all);
    expect(r).toMatchObject({ harness: 'codex', model: { id: 'gpt-big', name: 'gpt-big' }, set: true });
    expect(openMessage('/w', 'u', 'r', r)).toEqual({ type: 'eval', project: '/w', unit: 'u', request: 'r', harness: 'codex' });
  });

  it('is who the person picks, on its own model, whose efforts are known only where a session runs on it', () => {
    const r = readerOf({ eval: { debate: { harness: 'codex', read: { model: 'gpt-big' } } } }, 'codex', { ...none, harness: 'claude-code', model: 'haiku' }, all);
    expect(r).toMatchObject({ harness: 'claude-code', model: { name: 'Haiku' }, effort: null, efforts: [], set: false });
  });
});
