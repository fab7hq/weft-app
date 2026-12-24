// Where the person is: one stack, and what a late answer may do to it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { View } from '../src/nav';

const depth = { at: 0 };
vi.stubGlobal('addEventListener', () => {});
vi.stubGlobal('history', {
  pushState: () => depth.at++, replaceState: () => {}, back: () => depth.at--, go: (n: number) => (depth.at += n),
});
const nav = await import('../src/nav');

const tree: View = { name: 'tree', machine: 'm1' };
const team: View = { name: 'team', machine: 'm1', project: 'weft', weave: 'delivery' };
const work: View = { name: 'team_work', machine: 'm1', project: 'weft', weave: 'delivery', item: 'ask_1' };
const opening: View = { name: 'eval_opening', machine: 'm1', project: 'weft', unit: 'item:ask_1', from: 'Poem' };
const eval_: View = { name: 'eval', machine: 'm1', project: 'weft', eval: 'evl_1' };
const settings: View = { name: 'settings', machine: 'm1' };

describe('the stack of places', () => {
  beforeEach(() => {
    depth.at = 0;
    nav.reset(tree);
  });

  it('says whether the person is still where they asked', () => {
    nav.go(eval_);
    const here = nav.still();
    nav.swap({ ...eval_, at: 'i2' } as View);
    expect(here()).toBe(true);
    nav.go(settings);
    expect(here()).toBe(false);
  });

  it('forgets a team that is gone, the browser’s own steps with it', () => {
    for (const v of [team, work, settings]) nav.go(v);
    nav.forget(nav.ofTeam('weft', 'delivery'));
    expect(nav.stack.value).toEqual([tree, settings]);
    expect(depth.at).toBe(1);
  });

  it('puts an Eval in the place it opened in, wherever that stands now', () => {
    for (const v of [work, opening, settings]) nav.go(v);
    nav.put(opening, eval_);
    expect(nav.stack.value).toEqual([tree, work, eval_, settings]);
  });
});
