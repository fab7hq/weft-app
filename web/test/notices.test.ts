// The bell's list, by type: each agent that waits, each team's staged step,
// card and ended work, and each Eval that ended.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { noticesOf } from '../src/notices';
import { use } from '../src/words';

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));

/** Now: Nov 30 2026, 12:00 UTC; the screens read UTC (offset 0). */
const NOW = Date.UTC(2026, 10, 30, 12, 0);
const at = (day: number, h: number, m = 0) => Date.UTC(2026, 10, day, h, m);

const agent = (id: string, project: string, harness: string, turn: string, since: number, more: Record<string, unknown> = {}) =>
  ({ agent: id, project, harness, turn, running: true, since, ...more });

/** game research: a round done, which is work and no notice; its coach turned off, and an older coach that
 * failed, read; delivery: a staged step, a failed step, a lead gone, an app asking, a proposal. */
function weaves(): Record<string, Record<string, any>[]> {
  const row = (kind: string, agent: string | null) => ({ kind, agent, lane: 0, after: [] });
  return {
    '/studio': [
      {
        weave: 'game-research', running: true, team: {}, agents: [{ name: 'lead', role: 'lead', panes: [1] }],
        rows: { rows: [row('lead', 'lead')], edges: [], lanes: 1 },
        items: { ask_g2: { state: 'ready', at: at(29, 9), steps: [] } },
        work: [{ item: 'ask_g2', state: 'done', over: true, at_work: 0, needs: 0, stage: [], next: null, wake: null }],
        staged: [],
        cards: [
          { id: 'g/c-1', kind: 'coach_off', at: at(30, 11, 50) },
          { id: 'g/c-0', kind: 'coach_failed', text: 'the folder does not read', at: at(28, 17, 40), read: true },
        ],
      },
      {
        weave: 'delivery', running: true, team: {},
        agents: [{ name: 'lead', role: 'lead', panes: [11] }, { name: 'builder', panes: [12] }, { name: 'reviewer', panes: [14] }],
        rows: { rows: [row('lead', 'lead'), row('step', 'builder'), row('step', 'reviewer')], edges: [], lanes: 1 },
        items: { ask_d: { state: 'working', at: at(30, 9), steps: [{ id: 'ask_d', agent: 'reviewer', pane: 14, cause: 'API error 529' }] } },
        staged: [{ id: 'd/st-1', agent: 'builder', text: 'A plan\n1.', at: at(30, 11, 40) }],
        cards: [
          { id: 'd/c-5', kind: 'failed', item: 'ask_d', step: 'ask_d', pane: 14, why: 'exited', at: at(30, 11, 35) },
          { id: 'd/c-3', kind: 'lead_gone', at: at(30, 11, 22) },
          { id: 'd/c-9', kind: 'asks_you', agent: 'reviewer', pane: 14, at: at(30, 11, 31) },
          { id: 'd/c-8', kind: 'proposal', diff: '+x', at: at(30, 11, 50) },
        ],
      },
      { weave: 'trying', running: false, team: {}, agents: [], rows: { rows: [], edges: [], lanes: 1 }, staged: [], cards: [], test: { weave: 'trying', trial: true, running: true, staged: [{ id: 't/st', agent: 'x', text: 'x', at: at(30, 11) }] } },
    ],
  };
}


describe('the bell', () => {
  const none = { before: 0, ids: {} };
  const said = (list: ReturnType<typeof noticesOf>) => list.map((n) => [n.type, n.state, n.where, n.title, n.when]);

  it('lists by type, newest first in each; never what was closed, a proposal, an app that asks, or a test round', () => {
    const agents = [
      agent('w-0', '/studio/weft', 'claude', 'waiting', at(30, 11, 44)),
      agent('w-1', '/studio/weft', 'codex', 'working', at(30, 11)),
      agent('f-0', 'fab7', 'codex', 'waiting', at(27, 16, 10)),
      agent('w-2', '/studio/weft', 'claude', 'waiting', at(30, 11), { running: false }),
      // The reviewer's pane, whose app asks: its team's, named by it.
      agent('s-14', '/studio', 'codex', 'waiting', at(30, 11, 31)),
    ];
    const asks = (a: string) => (a === 's-14' ? 'Run git push?' : a === 'f-0' ? 'Sign in to Codex again?' : null);
    const views = weaves();
    views['/studio'][0].items.ask_g2.ready_at = at(29, 11);
    const evals = { '/studio': [{ eval: 'evl_1', unit: 'item:ask_g2', state: 'done' as const, title: '1 to look at', at: at(29, 11, 2), harness: null, session: null }], fab7: [{ eval: 'evl_2', unit: 'session:s', state: 'failed' as const, title: 'Nothing was read', at: at(30, 9), harness: 'codex', session: 'fix login' }] };
    const of = (away: Parameters<typeof noticesOf>[3]) => noticesOf(agents, views, evals, away, (a) => (a === 'w-0' ? 'fix login' : null), asks, () => [], NOW, 0);
    const list = of(none);
    expect(said(list)).toEqual([
      ['agent', 'asks', 'weft · claude · fix login', 'Waits for your input', '11:44'],
      ['agent', 'asks', 'fab7 · codex', 'Sign in to Codex again?', 'Nov 27 16:10'],
      ['team', 'failed', 'game research · coach', 'Two changes undone: it no longer coaches on its own', '11:50'],
      ['team', 'asks', 'delivery · builder', 'Send the next step?', '11:40'],
      ['team', 'asks', 'delivery · reviewer', 'Stopped, and the team waits for it', '11:35'],
      ['team', 'asks', 'delivery · reviewer', 'Run git push?', '11:31'],
      ['team', 'asks', 'delivery · lead', 'Stopped and could not restart', '11:22'],
      ['team', 'done', list[7].where, 'Its result is ready', 'Yesterday 11:00'],
      ['eval', 'failed', 'fab7 · codex · fix login', 'Nothing was read', '09:00'],
      ['eval', 'done', list[7].where, '1 to look at', 'Yesterday 11:02'],
    ]);
    // What a click acts on.
    expect(list[0].about).toEqual({ is: 'agent', agent: 'w-0' });
    expect(list[3].about).toEqual({ is: 'team', project: '/studio', weave: 'delivery', id: 'd/st-1', coach: false });
    // The coach's card opens its screen.
    expect(list[2].about).toMatchObject({ is: 'team', weave: 'game-research', id: 'g/c-1', coach: true });
    expect(list[7].about).toEqual({ is: 'work', project: '/studio', weave: 'game-research', item: 'ask_g2' });

    // Put away here or on another device, what happened goes; what asks stays. The same of a machine that keeps none.
    const ids = Object.fromEntries(list.filter((n) => n.type === 'eval').map((n) => [n.id, n.at]));
    expect(of({ before: 0, ids }).some((n) => n.type === 'eval')).toBe(false);
    const asking = said(list).filter(([, state]) => state === 'asks');
    expect(said(of({ before: NOW, ids: {} }))).toEqual(asking);
    expect(said(of(null))).toEqual(asking);
  });

  it('has each message that stays until the person acts, and none that goes by itself', () => {
    const x = (id: string, state: 'waiting' | 'not_sent' | 'unconfirmed', team = false) => ({ id, text: id, at: at(30, 11), state, team });
    const messages = () => [x('a', 'unconfirmed'), x('b', 'not_sent'), x('c', 'waiting'), x('d', 'not_sent', true)];
    const agents = [agent('w-0', '/studio/weft', 'claude', 'ready', at(30, 11))];
    const of = (ids: Record<string, number>) => said(noticesOf(agents, {}, {}, { before: 0, ids }, () => null, () => null, messages, NOW, 0));
    const again = ['agent', 'asks', 'weft · claude', 'Send your message again?', '11:00'];
    expect(of({})).toEqual([again, ['agent', 'failed', 'weft · claude', 'Your message was not sent', '11:00']]);
    expect(of({ 'message a': at(30, 11), 'message b': at(30, 11) })).toEqual([again]);
  });
});
