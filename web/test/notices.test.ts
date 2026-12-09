// The bell's list: each agent that waits, and each team's staged step and
// card but a proposal and an agent app that asks, the unread first, each
// newest first.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { noticeTime, noticesOf } from '../src/notices';
import { use } from '../src/words';

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));

/** Now: Nov 30 2026, 12:00 UTC; the screens read UTC (offset 0). */
const NOW = Date.UTC(2026, 10, 30, 12, 0);
const at = (day: number, h: number, m = 0) => Date.UTC(2026, 10, day, h, m);

const agent = (id: string, project: string, harness: string, turn: string, since: number, more: Record<string, unknown> = {}) =>
  ({ agent: id, project, harness, turn, running: true, since, ...more });

/** game research: a round ready for review, which is work and no notice; its coach turned off, and an older coach that
 * failed, read; delivery: a staged step, a failed step, a lead gone, an app asking, a proposal. */
function weaves(): Record<string, Record<string, any>[]> {
  const row = (kind: string, agent: string | null) => ({ kind, agent, lane: 0, after: [] });
  return {
    '/studio': [
      {
        weave: 'game-research', running: true, team: {}, agents: [{ name: 'lead', role: 'lead', panes: [1] }],
        rows: { rows: [row('lead', 'lead')], edges: [], lanes: 1 },
        items: { ask_g2: { state: 'ready', at: at(29, 9), steps: [] } },
        work: [{ item: 'ask_g2', state: 'review', at_work: 0, needs: 0, stage: [], next: null, wake: null }],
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
        items: { ask_d: { state: 'working', at: at(30, 9), steps: [{ ask: 'ask_d', agent: 'reviewer', pane: 14, cause: 'API error 529' }] } },
        staged: [{ id: 'd/st-1', agent: 'builder', text: 'A plan\n1.', at: at(30, 11, 40) }],
        cards: [
          { id: 'd/c-5', kind: 'failed', item: 'ask_d', step: 'ask_d', pane: 14, why: 'exited', at: at(30, 11, 35) },
          { id: 'd/c-3', kind: 'lead_gone', at: at(30, 11, 22) },
          { id: 'd/c-9', kind: 'asks_you', agent: 'reviewer', pane: 14, at: at(30, 11, 31) },
          { id: 'd/c-8', kind: 'proposal', diff: '+x', at: at(30, 11, 50) },
        ],
      },
      { weave: 'trying', trial: true, running: true, team: {}, agents: [], rows: { rows: [], edges: [], lanes: 1 }, staged: [{ id: 't/st', agent: 'x', text: 'x', at: at(30, 11) }], cards: [] },
    ],
  };
}

const TITLES: Record<string, string> = { ask_g2: 'Round · Nov 29', ask_g1: 'Round · Nov 28' };

describe('the bell', () => {
  it('lists the unread first, newest first, then the read; never a run ready for review, a proposal, an app that asks, or a test round', () => {
    const agents = [
      agent('w-0', '/studio/weft', 'claude', 'waiting', at(30, 11, 44)),
      agent('w-1', '/studio/weft', 'codex', 'working', at(30, 11)),
      agent('f-0', 'fab7', 'codex', 'waiting', at(27, 16, 10), { read: true }),
      agent('w-2', '/studio/weft', 'claude', 'waiting', at(30, 11), { running: false }),
      // The reviewer's pane, whose app asks: listed as its agent, by its team's name.
      agent('s-14', '/studio', 'codex', 'waiting', at(30, 11, 31)),
    ];
    const list = noticesOf(agents, weaves(), (a) => (a === 'w-0' ? 'fix login' : null), () => (item) => TITLES[item] ?? null, NOW, 0);
    expect(list.map((n) => [n.where, n.title, n.when, n.read])).toEqual([
      ['game research · coach', 'Two changes undone: the coach no longer changes the team on its own', '11:50', false],
      ['weft · claude · fix login', 'Waits for your input', '11:44', false],
      ['delivery · builder', 'Next step waits for your yes', '11:40', false],
      ['delivery · reviewer', 'Its step failed: the team is held', '11:35', false],
      ['delivery · reviewer', 'Waits for your input', '11:31', false],
      ['delivery · lead', 'Stopped and could not restart', '11:22', false],
      ['game research · coach', "The coach's change did not read, twice", 'Nov 28 17:40', true],
      ['fab7 · codex', 'Waits for your input', 'Nov 27 16:10', true],
    ]);
    // What a click acts on: the agent, or the team's notice by its id.
    expect(list[1]).toMatchObject({ kind: 'agent', agent: 'w-0' });
    expect(list[2]).toMatchObject({ kind: 'team', project: '/studio', weave: 'delivery', id: 'd/st-1', coach: false });
    // The coach's card opens its screen.
    expect(list[0]).toMatchObject({ kind: 'team', weave: 'game-research', id: 'g/c-1', coach: true });
  });

  it('says the time alone today', () => {
    expect(noticeTime(at(30, 9, 5), NOW, 0)).toBe('09:05');
    expect(noticeTime(at(29, 9, 5), NOW, 0)).toBe('Yesterday 09:05');
    expect(noticeTime(0, NOW, 0)).toBe('');
  });
});
