// History's lists: the rows a search finds, what a session's span says, and
// what is left to show.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { type Past, foundIn, idOf, left, spanOf } from '../src/past';
import { use } from '../src/words';

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));

const NOW = Date.UTC(2026, 10, 30, 12, 0);
const at = (day: number, h: number, m = 0) => Date.UTC(2026, 10, day, h, m);
const row = (more: Partial<Past>): Past => ({ id: 'evl_1', earlier: false, title: 'fix login', by: 'claude', at: at(30, 9), decided: 'no decision', found: null, clean: false, ...more });

describe('History', () => {
  it('finds a row by its title, its agent app, its decision or its reason', () => {
    const rows = [row({}), row({ id: 'evl_2', title: 'health', by: 'codex', decided: 'rejected · broke something' })];
    const ids = (q: string) => foundIn(rows, q).map((r) => r.id);
    expect(ids('')).toEqual(['evl_1', 'evl_2']);
    expect(ids('LOGIN')).toEqual(['evl_1']);
    expect(ids('codex')).toEqual(['evl_2']);
    expect(ids('broke')).toEqual(['evl_2']);
    expect(ids('nowhere')).toEqual([]);
  });

  it('says when a session ran, its end by its time alone within one day', () => {
    expect(spanOf(at(30, 9, 2), at(30, 9, 12), NOW, 0)).toBe('Today 09:02 to 09:12');
    expect(spanOf(at(28, 9, 2), at(29, 10), NOW, 0)).toBe('Nov 28 09:02 to Yesterday 10:00');
  });

  it('offers the sessions left, a page at a time', () => {
    expect(left(0, 292)).toEqual({ more: 'Show 50 more', shown: '0 of 292' });
    expect(left(280, 292)).toEqual({ more: 'Show 12 more', shown: '280 of 292' });
    expect(left(292, 292)).toBeNull();
  });

  it('keeps an app\'s id for a session apart from its name', () => {
    expect(idOf('claude/0198-aa/b')).toEqual({ harness: 'claude', session: '0198-aa/b' });
  });
});
