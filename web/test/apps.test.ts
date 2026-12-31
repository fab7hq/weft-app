// How an agent app stands is read from the machine's code, never its words.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appsNeeding, restsFor, standing, type Supported, versionOf } from '../src/apps';
import { use } from '../src/words';

use(JSON.parse(readFileSync('web/public/words.json', 'utf8')));

const app = (harness: string, state: string, not_ready: string | null = null): Supported => ({ harness, title: harness, verified: null, state, not_ready });

describe('an agent app on a machine', () => {
  it('says how it stands and what to do at the machine', () => {
    expect(standing(app('claude', 'ready'))).toMatchObject({ mark: '✓', word: 'Ready', needs: false });
    expect(standing(app('claude', 'behind'))).toMatchObject({ word: 'Needs an update', what: 'Its Weft plugin is out of date. Update it on your machine.', needs: true });
    expect(standing(app('codex', 'signed_out'))).toMatchObject({ word: 'Signed out', what: 'Signed out. Sign in on your machine.', needs: true });
    expect(standing(app('grok', 'not_found'))).toMatchObject({ mark: '□', needs: false });
    expect(standing(app('grok', 'SomethingNew'))).toMatchObject({ mark: '?', word: 'Could not check', needs: false });
  });

  it('needs the person when one of its accounts does, or none is left', () => {
    const one = (name: string, state: string) => ({ id: name, name, state, not_ready: null });
    const two = { ...app('claude', 'ready'), accounts: [one('Personal', 'ready'), one('Work', 'not_set_up')] };
    expect(appsNeeding([two, app('grok', 'ready')])).toEqual({ n: 1, said: '1 needs setting up' });
    expect(standing(app('codex', 'no_account'))).toMatchObject({ word: 'No account', what: 'Add an account on your machine.', needs: true });
  });

  it('says its version and the one Weft was checked on, and nothing where it is not', () => {
    const at = (version: string | null, verified: string | null) => versionOf({ ...app('claude', 'ready'), version, verified });
    expect(at('2.1.361', '2.1.358')).toBe('2.1.361 · verified on 2.1.358');
    expect(at('2.1.361', null)).toBe('2.1.361');
    expect(at(null, '2.1.358')).toBe(null);
  });

  it('counts those that need the person, and names what one needs', () => {
    expect(appsNeeding(null)).toEqual({ n: 0, said: '' });
    expect(appsNeeding([app('a', 'ready'), app('b', 'signed_out')])).toEqual({ n: 1, said: '1 is signed out' });
    expect(appsNeeding([app('a', 'behind'), app('b', 'signed_out')])).toEqual({ n: 2, said: '2 asking' });
  });

  it('says why one cannot start an agent, and nothing where it can or nobody said', () => {
    const list = [app('claude', 'ready'), app('grok', 'signed_out', 'settings.apps.signed_out')];
    expect([restsFor(list, 'grok'), restsFor(list, 'claude'), restsFor(null, 'grok')]).toEqual(['signed out', null, null]);
  });
});
