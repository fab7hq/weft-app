// A Seal's dialog sends the disposition and the reason the person picked.
import { describe, expect, it } from 'vitest';
import { noteFailed, noteOn, questionsRead, reasonsFor, sealMessage } from '../src/seal';

describe('the Seal dialog', () => {
  it('sends the disposition and the reason picked, on the Eval it decides on', () => {
    expect(sealMessage('/p', 'evl_1', 'rejected', 'not_what_i_asked')).toEqual({
      act: 'seal', project: '/p', eval: 'evl_1', text: 'rejected', draft: { reason: 'not_what_i_asked' },
    });
    expect(sealMessage('/p', 'evl_2', 'accepted', null)).toEqual({
      act: 'seal', project: '/p', eval: 'evl_2', text: 'accepted',
    });
  });

  it('sends the answers to its Eval\'s questions with the decision', () => {
    const answers = [{ question: 'q1', answer: 'not_sure', ms: 900 }];
    expect(sealMessage('/p', 'evl_1', 'accepted', null, answers)).toEqual({
      act: 'seal', project: '/p', eval: 'evl_1', text: 'accepted', draft: { answers },
    });
    expect(sealMessage('/p', 'evl_2', 'rejected', 'broke_something', answers).draft).toEqual({ reason: 'broke_something', answers });
    expect(questionsRead('/p', 'evl_1')).toEqual({ type: 'read', what: 'questions', project: '/p', unit: 'evl_1' });
  });

  it('offers a reason only for what is not a yes, from each one\'s own list', () => {
    expect(reasonsFor('accepted')).toEqual([]);
    expect(reasonsFor('rejected')).toEqual(['wrong_approach', 'broke_something', 'not_what_i_asked']);
    expect(reasonsFor('deferred')).toEqual(['finish_later', 'waiting_on_something']);
    expect(reasonsFor('abandoned')).toEqual(['not_needed', 'superseded']);
  });

  it('asks for a Git note only when ticked, on the commit the machine named', () => {
    const git = { commit: '3f2a91c0d4', repo: 'weft' };
    expect(noteOn({ git })).toEqual({ commit: '3f2a91c', repo: 'weft' });
    expect(noteOn({ git: { commit: null, repo: null } })).toBeNull();
    expect(noteOn(undefined)).toBeNull();
    expect(sealMessage('/p', 'evl_1', 'accepted', null, null, true).draft).toEqual({ git_note: true });
    expect(sealMessage('/p', 'evl_1', 'accepted', null).draft).toBeUndefined();
  });

  it('says why a note a recorded Seal asked for was not added', () => {
    const note = { commit: '3f2a91c0d4', repo: 'weft', failed: 'fatal: File exists.\n' };
    expect(noteFailed(note)).toEqual({ on: { commit: '3f2a91c', repo: 'weft' }, why: 'fatal: File exists' });
    expect(noteFailed({ ...note, commit: null, repo: null })).toEqual({ on: null, why: 'fatal: File exists' });
    expect(noteFailed({ ...note, failed: null })).toBeNull();
    expect(noteFailed(null)).toBeNull();
  });
});
