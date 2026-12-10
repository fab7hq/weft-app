// The Ask sheet: what it sends from the route, plan and rules the person kept.
import { describe, expect, it } from 'vitest';
import { askPause, canAsk, draftOf, isIn, moreCount, readInStages, routeLabel, rulesPending, sensing, shownRules, type Sheet } from '../src/ask';

const rule = (id: string) => ({ id, label: id, text: `${id} text`, family: null, layer: 'shipped' });
const ids = (n: number) => Array.from({ length: n }, (_, i) => `r${i}`);
const sheet: Sheet = {
  routes: ['native_plan', 'native_goal'], route: 'native_plan', tasks: ['plan', 'implement'], task: 'plan',
  plan: { slug: 'x', path: 'plans/x/plan.md', title: 'X' }, plans: [{ slug: 'x', path: 'plans/x/plan.md', title: 'X' }],
  practices: ['a', 'b', 'c', 'd', 'e'].map(rule), route_rules: [rule('step')],
};
/** A sheet of 14 practices of which Sense proposed the first `n`. */
const sensed = (n: number): Sheet => ({ ...sheet, practices: ids(14).map(rule), proposed: ids(n), senses: true });

describe('the Ask sheet', () => {
  it('names a route as a word', () => {
    expect(routeLabel('native_goal')).toBe('Goal');
    expect(routeLabel('human_handoff')).toBe('Human handoff');
  });

  it('sends the route, its task, the plan shown or picked, and every practice kept', () => {
    expect(draftOf(sheet, { plan: undefined, picked: new Map([['a', true], ['c', true]]) })).toEqual({
      route: 'native_plan', task: 'plan', plan: 'plans/x/plan.md', rules: ['a', 'c'],
    });
    expect(draftOf(sheet, { plan: null, picked: new Map() }).plan).toBeNull();
  });

  it('without Sense keeps no practice until the person puts one in', () => {
    expect(shownRules(sheet, new Map(), true)).toHaveLength(0);
    expect(draftOf(sheet, { plan: undefined, picked: new Map() }).rules).toEqual([]);
    const picked = new Map([['b', true]]);
    expect(shownRules(sheet, picked, false).map((r) => r.id)).toEqual(['b']);
    expect(moreCount(sheet, picked, false)).toBe(4);
  });

  it('with Sense keeps only what it proposed, with 0, 1 or 12 of 14', () => {
    for (const [n, shown, more] of [[0, 0, 14], [1, 1, 13], [12, 3, 11]] as const) {
      const s = sensed(n);
      expect(shownRules(s, new Map(), false)).toHaveLength(shown);
      expect(moreCount(s, new Map(), false)).toBe(more);
      expect(draftOf(s, { plan: undefined, picked: new Map() }).rules).toEqual(ids(n));
    }
  });

  it('lets the person add a practice Sense left out and take out one it proposed', () => {
    const s = sensed(1);
    const picked = new Map([['r0', false], ['r5', true]]);
    expect(isIn(s, picked, 'r0')).toBe(false);
    expect(isIn(s, picked, 'r5')).toBe(true);
    expect(draftOf(s, { plan: undefined, picked }).rules).toEqual(['r5']);
  });

  it('asks only once a route is picked', () => {
    expect(canAsk(sheet)).toBe(true);
    expect(canAsk({ ...sheet, route: null })).toBe(false);
    expect(canAsk(null)).toBe(true);
  });

  it('shows Sense at work while the sheet is for other words', () => {
    const s = { ...sensed(1), senses: true };
    expect(sensing(s, 'old words', 'new words')).toBe(true);
    expect(sensing(s, 'new words', 'new words')).toBe(false);
    expect(sensing(s, 'old', '   ')).toBe(false);
    expect(sensing({ ...s, senses: false }, 'old', 'new')).toBe(false);
    expect(sensing(null, null, 'new')).toBe(false);
  });

  it('reads words once the person stops typing, and no words at once', () => {
    expect(askPause('fix the login')).toBe(1500);
    expect(askPause('  ')).toBe(0);
  });

  it("waits for the rules while the sheet holds Sense's heads alone", () => {
    expect(rulesPending({ ...sheet, stage: 'heads' })).toBe(true);
    expect(rulesPending({ ...sheet, stage: 'full' })).toBe(false);
    expect(rulesPending(sheet)).toBe(false);
    expect(rulesPending(null)).toBe(false);
  });

  it('reads the heads, then the whole sheet, showing each as it comes', async () => {
    const asked: string[] = [];
    const shown: unknown[] = [];
    const read = async (stage: 'heads' | 'full') => (asked.push(stage), { stage });
    await readInStages(read, () => true, (r) => (shown.push(r), true));
    expect(asked).toEqual(['heads', 'full']);
    expect(shown).toEqual([{ stage: 'heads' }, { stage: 'full' }]);
  });

  it('drops an answer for words that changed, and reads no further', async () => {
    let current = true;
    const asked: string[] = [];
    const shown: unknown[] = [];
    const read = async (stage: 'heads' | 'full') => {
      asked.push(stage);
      current = false;
      return { stage };
    };
    await readInStages(read, () => current, (r) => (shown.push(r), true));
    expect(asked).toEqual(['heads']);
    expect(shown).toEqual([]);
  });

  it('ends the reading at a stage it refuses', async () => {
    const asked: string[] = [];
    await readInStages(async (stage) => (asked.push(stage), null), () => true, (r) => r !== null);
    expect(asked).toEqual(['heads']);
  });
});
