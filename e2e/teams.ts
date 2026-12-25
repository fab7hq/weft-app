// Teams as the machine says each one's view, on the sample's day.
import { NOW, WEFT, at, tab, told, type Sample } from './sample';

const teamAgent = (name: string, title: string, state: string, panes: number[], more: Record<string, unknown> = {}) => ({
  name, role: null, state, panes, file: `agents/${name}.md`, does: '',
  execution: { harness: title === 'Codex' ? 'codex' : 'claude', title, model: null, effort: null, route: null, repos: ['.'], needs_me: false },
  ...more,
});
const PRICER = `You find what rival games charge, for each item scout lists.

## How you work

1. Take the list scout made.
2. Find each price.
3. Say which prices you could not find.

## What you hand over

A table: the game, the item, the price, the day you read it.`;
/** A team row as the machine lays it out (weft-core `weave::rows`). */
const teamRow = (kind: string, agent: string | null, more: Record<string, unknown> = {}) => ({
  kind, agent, app: null, mark: null, pane: null, lane: kind === 'lead' ? null : 0, for_each: null, back: null, after: [], changed: false, missing: false, auto: false, ...more,
});
const line = (from: number, to: number, back = false) => ({ from, to, back });
/** Each analyst's rival, its pane, and when it was asked. */
const ANALYSTS: [string, number, number][] = [['Moonlit Farm', 10, NOW - 14 * 60_000], ['Harbor Tycoon', 11, NOW - 13 * 60_000], ['Pixel Siege', 3, NOW - 12 * 60_000]];
/** game research at work — scout, then an analyst for each rival, a pricer and a listener side by side, a
 * designer who waits for the three, a critic whose findings go back to it, and its coach; three runs at once, and one
 * done. */
export function gameView(): Record<string, any> {
  const agents = [
    { ...teamAgent('lead', 'Claude Code', 'working', [1]), role: 'lead' },
    teamAgent('scout', 'Codex', 'working', [2]),
    teamAgent('analyst', 'Antigravity', 'working', [10, 11, 3]),
    { ...teamAgent('pricer', 'Grok Build', 'idle', [4]), body: PRICER },
    teamAgent('listener', 'Claude Code', 'working', [5]),
    teamAgent('designer', 'Claude Code', 'idle', []),
    teamAgent('critic', 'Codex', 'idle', []),
    { ...teamAgent('coach', 'Claude Code', 'idle', []), role: 'coach', execution: { ...teamAgent('coach', 'Claude Code', 'idle', []).execution, effort: 'high' } },
  ];
  const ago = (minutes: number) => NOW - minutes * 60_000;
  const done = (agent: string, copies = 1) => ({ agent, mark: 'done', copies });
  const working = (agent: string, copies = 1) => ({ agent, mark: 'working', copies });
  return {
    weave: 'game-research', running: true, trial: false, folder: '.fab7/weaves/game-research', problems: [], files: [],
    team: {
      does: 'Looks at what rival games ship each day and proposes features for ours', you_decide: 'within_limits', starts_work: true,
      on: [{ every: '1d', say: 'Do the day’s round.', next: at(9, 0, -1) }, { at: '15:00', zone: 'Europe/Paris', days: ['mon', 'tue', 'wed', 'thu', 'fri'], say: 'Check the patch notes.' }],
      steps: [{ agent: 'scout' }, { agent: 'analyst', after: ['scout'], for_each: 'rival' }, { agent: 'pricer', after: ['scout'] }, { agent: 'listener', after: ['scout'] }, { agent: 'designer', after: ['analyst', 'pricer', 'listener'] }, { agent: 'critic', after: ['designer'], back: 'designer' }],
      auto_eval: false, auto_coach: false,
    },
    agents,
    rows: {
      rows: [
        teamRow('lead', 'lead', { app: 'Claude Code', mark: 'working', pane: 1, items: ['ask_g3'] }),
        teamRow('step', 'scout', { app: 'Codex', mark: 'working', pane: 2, at_work: 1, items: ['ask_g3'] }),
        ...ANALYSTS.map(([rival, pane, sent], i) => teamRow('step', 'analyst', { name: `analyst.${i + 1}`, app: 'Antigravity', mark: 'working', pane, lane: i, for_each: 'rival', after: ['scout'], at_work: 1, items: ['ask_g1'], title: rival, sent_at: sent })),
        teamRow('step', 'pricer', { app: 'Grok Build', mark: 'idle', pane: 4, lane: 3, after: ['scout'] }),
        teamRow('step', 'listener', { app: 'Claude Code', mark: 'working', pane: 5, lane: 4, after: ['scout'], at_work: 1, items: ['ask_g1'] }),
        teamRow('step', 'designer', { app: 'Claude Code', after: ['analyst.1', 'analyst.2', 'analyst.3', 'pricer', 'listener'], queued: [{ item: 'ask_g1', why: 'after', after: ['analyst.1', 'analyst.2', 'analyst.3', 'listener'] }] }),
        teamRow('step', 'critic', { app: 'Codex', mark: 'idle', after: ['designer'], back: 'designer' }),
        teamRow('coach', 'coach', { app: 'Claude Code', mark: 'idle' }),
      ],
      edges: [...[2, 3, 4, 5, 6].map((i) => line(1, i)), ...[2, 3, 4, 5, 6].map((i) => line(i, 7)), line(7, 8), line(8, 7, true)],
      lanes: 5,
      panes: ANALYSTS.map(([, pane], i) => ({ agent: 'analyst', name: `analyst.${i + 1}`, pane, item: 'ask_g1', mark: 'working' })),
    },
    // Oldest first: WORK lists the newest first.
    items: {
      ask_g2: { title: 'Round · Nov 29', from: 'every', state: 'ready', said: 'ready, critic found nothing to send back', at: at(9, 0, 1), ready_at: at(18, 2, 1), steps: [{ id: 'ask_g2', agent: 'critic', pane: 6, state: 'reported', why: null, reply: null }] },
      ask_g4: { title: 'Patch notes digest', from: 'at', state: 'working', said: 'the patch is announced, not live; scout checks again at 15:00', at: at(8, 10), steps: [{ id: 'ask_g4', agent: 'scout', pane: 2, state: 'reported', why: null, reply: null }] },
      ask_g1: { title: 'Round · Nov 30', from: 'every', state: 'working', said: 'three rivals shipped, one analyst each; pricer and listener alongside', at: at(9), steps: [{ id: 'ask_g5', agent: 'analyst', pane: 3, state: 'delivered', sent_at: ago(12), why: null, reply: null }, { id: 'ask_g6', agent: 'listener', pane: 5, state: 'delivered', sent_at: ago(8), why: null, reply: null }] },
      ask_g3: { title: 'Battle-pass prices', from: 'person', state: 'working', said: "scout finds the three rivals' current passes, then pricer compares", at: at(12, 40), steps: [{ id: 'ask_g3', agent: 'scout', pane: 2, state: 'delivered', sent_at: ago(4), why: null, reply: null }] },
    },
    // Newest first, as the machine says them.
    work: [
      { item: 'ask_g3', state: 'working', at_work: 1, needs: 0, stage: [[working('scout')]], next: { agent: 'pricer', after: [], why: null }, wake: null },
      { item: 'ask_g1', state: 'working', at_work: 4, needs: 0, stage: [[done('scout')], [working('analyst', 3), done('pricer'), working('listener')]], next: { agent: 'designer', after: ['analyst'], why: 'after' }, wake: null },
      { item: 'ask_g4', state: 'pending', at_work: 0, needs: 0, stage: [[done('scout')]], next: null, wake: at(15) },
      { item: 'ask_g2', state: 'done', over: true, at_work: 0, needs: 0, stage: [[done('scout')], [done('analyst', 3), done('pricer'), done('listener')], [done('designer')], [done('critic')]], next: null, wake: null },
    ],
    wakes: [{ item: 'ask_g4', at: at(15), text: "waits for the store's 15:00 update" }],
    coach: { pane: null, round: false, at: at(10, 0, 2), reads_from: 0, issues: [], changes: [{ commit: 'c3', line: 'analyst reads the patch notes first', at: at(10, 0, 2), undone: false, before: { stall: 4 }, after: { stall: 1 } }] },
    went_wrong: [],
    staged: [], queued: [], triggers: [], cards: [],
    making: null,
  };
}
/** game research, small: a lead, a researcher, and a checker whose findings go
 * back to the researcher. `marks`: the lead's, the researcher's and the checker's. */
export function smallGame(marks: (string | null)[] = [null, null, null], more: Record<string, unknown>[] = [{}, {}, {}]): Record<string, any> {
  return {
    ...gameView(),
    team: { ...gameView().team, steps: [{ agent: 'researcher' }, { agent: 'checker', after: ['researcher'], back: 'researcher' }] },
    agents: [{ ...teamAgent('lead', 'Claude Code', 'working', [1]), role: 'lead' }, teamAgent('researcher', 'Claude Code', 'working', [2]), teamAgent('checker', 'Codex', 'idle', [])],
    rows: {
      rows: [
        teamRow('lead', 'lead', { app: 'Claude Code', mark: marks[0], ...more[0] }),
        teamRow('step', 'researcher', { app: 'Claude Code', mark: marks[1], ...more[1] }),
        teamRow('step', 'checker', { app: 'Codex', mark: marks[2], after: ['researcher'], back: 'researcher', ...more[2] }),
      ],
      edges: [line(1, 2), line(2, 1, true)],
      lanes: 1,
    },
    items: {}, cards: [],
  };
}
/** delivery at work, with no lead running: what the daemon still puts in front of you. Its lead picks who works. */
export function deliveryView(): Record<string, any> {
  const now = NOW;
  const names = ['builder', 'reviewer', 'observer', 'promoter'];
  const apps = ['Claude Code', 'Codex', 'Codex', 'Claude Code'];
  return {
    weave: 'delivery', running: true, trial: false, folder: '.fab7/weaves/delivery', problems: [], files: [],
    team: {
      does: 'Fixes the bugs assigned to you on your board · you decide each step', you_decide: 'each_step', starts_work: true,
      on: [{ watch: 'your board', every: '10m', next: now + 2 * 60_000 }, { every: '30m', say: 'observation round', next: now + 12 * 60_000 }],
      limits: { agents_at_once: 2, steps_per_item: 4, silent_after: '10m' },
      auto_eval: true, learn: true,
    },
    agents: [
      { ...teamAgent('lead', 'Claude Code', 'working', [11]), role: 'lead' },
      teamAgent('builder', 'Claude Code', 'working', [12, 13]),
      teamAgent('reviewer', 'Codex', 'idle', []),
      teamAgent('observer', 'Codex', 'idle', []),
      teamAgent('promoter', 'Claude Code', 'idle', []),
    ],
    rows: {
      rows: [
        teamRow('lead', 'lead', { app: 'Claude Code', mark: 'working', pane: 11 }),
        ...names.map((n, i) => teamRow('step', n, { app: apps[i], mark: i === 0 ? 'working' : 'idle', pane: i === 0 ? 13 : null })),
      ],
      edges: [],
      lanes: 1,
    },
    items: {
      ask_t3: { title: 'Retention job', from: 'board', state: 'working', said: null, at: at(12, 10), steps: [{ id: 'ask_t3', agent: 'builder', pane: 13, state: 'reported', why: null, reply: null }] },
      ask_t2: { title: 'Fill check skip', from: 'board', state: 'ready', said: 'ready, the reviewer found nothing wrong', at: at(11, 40), steps: [{ id: 'ask_t2', agent: 'reviewer', pane: 4, state: 'reported', why: null, reply: null }] },
      ask_t1: { title: 'Missing PROD stop', from: 'board', state: 'working', said: null, at: at(11, 5), steps: [{ id: 'ask_t1', agent: 'builder', pane: 12, state: 'reported', why: null, reply: null }] },
    },
    staged: [], queued: [], triggers: [], cards: [], making: null,
  };
}
/** A step waiting for your yes, the lead gone, and every healing card, newest first. */
export function healingView(): Record<string, any> {
  const v = deliveryView();
  v.agents[0].state = 'stopped';
  v.agents[0].panes = [];
  v.agents[1].state = 'stopped_twice';
  v.agents[3].state = 'silent';
  v.rows.rows[0] = { ...v.rows.rows[0], mark: 'needs_you', pane: null };
  v.rows.rows[1] = { ...v.rows.rows[1], mark: 'needs_you', pane: 12 };
  v.rows.rows[2] = { ...v.rows.rows[2], mark: 'needs_you', pane: 4 };
  v.rows.rows[3] = { ...v.rows.rows[3], mark: 'needs_you', pane: 6 };
  v.items.ask_t4 = { title: 'Cache warmup', from: 'board', state: 'working', said: null, at: at(11, 50), steps: [{ id: 'ask_t4', agent: 'reviewer', pane: 4, state: 'unproven', why: null, reply: null }] };
  v.staged = [{ id: 'delivery/st-1', agent: 'builder', item: 'ask_t3', text: 'A plan for Retention job\n1. Add the job…', why: 'you_decide', at: at(12, 40) }];
  v.cards = [
    { id: 'delivery/c-3', kind: 'lead_gone', at: at(12, 22) },
    { id: 'delivery/c-4', kind: 'exited', item: 'ask_t1', pane: 12, last: '…', at: at(12, 20) },
    { id: 'delivery/c-5', kind: 'stalled', item: 'ask_t2', step: 'ask_t2', pane: 6, at: at(12, 2) },
    { id: 'delivery/c-7', kind: 'watch_failed', watch: 'your board', why: 'gh: not logged in to github.com', at: at(11, 30) },
  ];
  return v;
}
/** game research held: one analyst's step failed, listener's agent app asks, Battle-pass prices held behind
 * them, the patch notes pending. */
export function heldView(): Record<string, any> {
  const v = gameView();
  v.held = true;
  v.agents[0].state = 'idle';
  v.agents[1].state = 'idle';
  v.rows.rows[0] = { ...v.rows.rows[0], mark: null, items: [] };
  v.rows.rows[1] = { ...v.rows.rows[1], mark: 'idle', at_work: 0, items: [] };
  v.rows.rows[2] = { ...v.rows.rows[2], mark: 'reported', at_work: 0, items: [], sent_at: null };
  v.rows.rows[3] = { ...v.rows.rows[3], sent_at: at(12, 22) };
  v.rows.rows[4] = { ...v.rows.rows[4], mark: 'needs_you', needs: 'failed', at_work: 0, items: [], sent_at: null };
  v.rows.rows[5] = { ...v.rows.rows[5], mark: 'reported' };
  v.rows.rows[7] = { ...v.rows.rows[7], queued: [{ item: 'ask_g1', why: 'held', after: [] }] };
  v.items.ask_g1.steps = [
    { id: 'ask_g5', agent: 'analyst', pane: 3, state: 'failed', cause: 'API error 529, overloaded', sent_at: at(12, 19), why: null, reply: null },
    { id: 'ask_g6', agent: 'listener', pane: 5, state: 'delivered', sent_at: at(12, 26), why: null, reply: null },
  ];
  v.items.ask_g3.steps[0].state = 'reported';
  v.work[0] = { ...v.work[0], state: 'held', at_work: 0, stage: [[{ agent: 'scout', mark: 'done', copies: 1 }]], next: { agent: 'pricer', after: [], why: 'held' } };
  v.work[1] = { ...v.work[1], state: 'held', at_work: 0, needs: 2, stage: [[{ agent: 'scout', mark: 'done', copies: 1 }], [{ agent: 'analyst', mark: 'done', copies: 1 }, { agent: 'analyst', mark: 'working', copies: 1 }, { agent: 'analyst', mark: 'failed', copies: 1 }, { agent: 'pricer', mark: 'done', copies: 1 }, { agent: 'listener', mark: 'working', copies: 1 }]], next: { agent: 'designer', after: [], why: 'held' } };
  v.cards = [
    { id: 'game-research/c-11', kind: 'asks_you', agent: 'listener', item: 'ask_g1', pane: 5, text: 'Allow it to fetch the store pages?', at: at(12, 34) },
    { id: 'game-research/c-10', kind: 'failed', item: 'ask_g1', step: 'ask_g5', pane: 3, why: 'exited', at: at(12, 31) },
  ];
  return v;
}
/** game research made in a pane and never saved: a draft, which never runs. */
export function draftView(): Record<string, any> {
  const agents = [{ ...teamAgent('lead', 'Claude Code', 'stopped', []), role: 'lead' }, teamAgent('researcher', 'Claude Code', 'stopped', []), teamAgent('checker', 'Codex', 'stopped', [])];
  return { ...smallGame(), running: false, draft: true, agents };
}
/** The draft in its test round: the lead decided, the researcher at work, the checker not asked yet. */
export function roundView(pane: number): Record<string, any> {
  const v = smallGame(['working', 'working', 'not_asked'], [{ pane: 1 }, { pane: 2 }, {}]);
  return {
    ...v, draft: true, trial: true, cards: [],
    lead: { pane: 1, since: at(10, 31), received: true },
    items: { ask_r1: { from: 'test', state: 'working', said: 'research first, then the check', at: at(10, 31), steps: [{ id: 'ask_r1', agent: 'researcher', pane: 2, state: 'delivered', why: null, reply: null }] } },
    making: { pane, kind: 'new', files: { 'team.md': 'new', 'agents/lead.md': 'new', 'agents/researcher.md': 'new', 'agents/checker.md': 'new' }, ready: true, testing: true },
  };
}

/** Each assignment of Round · Nov 30, once, with its tries. */
const ASSIGNED = [
  { agent: 'scout', app: 'Codex', state: 'done', said: 'Found 3 rivals with news today', reported_at: at(9, 20), try: 1, session: { harness: 'codex', session: 's_scout' } },
  { agent: 'analyst', name: 'analyst.1', app: 'Antigravity', state: 'done', said: 'Moonlit Farm added a fishing season', of: 1, reported_at: at(9, 48), try: 1, pane: 10, session: { harness: 'antigravity', session: 's_analyst_1' } },
  { agent: 'analyst', name: 'analyst.2', app: 'Antigravity', state: 'working', title: 'Harbor Tycoon', of: 1, sent_at: at(12, 22), try: 1, pane: 11, session: { harness: 'antigravity', session: 's_analyst_2' } },
  { agent: 'analyst', name: 'analyst.3', app: 'Antigravity', state: 'failed', title: 'Pixel Siege', of: 1, failed: 1, failed_at: [at(12, 31)], cause: 'API error 529', try: 1, session: { harness: 'antigravity', session: 's_analyst' } },
  { agent: 'pricer', app: 'Grok Build', state: 'done', said: 'Compared the battle-pass prices', reported_at: at(10, 2), try: 1, session: { harness: 'grok', session: 's_pricer' } },
  { agent: 'listener', app: 'Claude Code', state: 'working', title: 'Reading community threads', try: 2, sent_at: at(12, 20), failed_at: [at(11, 58)], pane: 5 },
  { agent: 'designer', app: 'Claude Code', state: 'queued', after: ['analyst.2', 'analyst.3', 'listener'] },
];
const step = (agent: string, app: string, said: string, reported_at: number, more: Record<string, unknown> = {}) => ({ agent, app, state: 'done', said, reported_at, try: 1, session: { harness: 'codex', session: `s_${agent}` }, ...more });
/** game research held, with what it did before: a round done, an audit it could not finish, a round reworked and
 * decided, and older ones. */
export function waitingView(): Record<string, any> {
  const v = heldView();
  v.work[1].stage[1][4] = { agent: 'listener', mark: 'working', copies: 1, try: 2 };
  v.work[1].assigned = ASSIGNED.map((x) => ({ ...x }));
  const done = (agent: string, copies = 1) => ({ agent, mark: 'done', copies });
  const round = [[done('scout')], [done('analyst', 3), done('pricer'), done('listener')], [done('designer')], [done('critic')]];
  const over = (item: string, state: string, more: Record<string, unknown>) => ({ item, state, over: true, at_work: 0, needs: 0, next: null, wake: null, last: null, ...more });
  Object.assign(v.items.ask_g2, { ready_at: at(12, 14, 1), said: 'Two rivals added daily duo rewards. Proposes a shared streak for friends, in proposals/2026-11-29.md.' });
  v.work[3].assigned = [step('scout', 'Codex', 'Found 3 rivals with news today', at(9, 12, 1)), step('analyst', 'Antigravity', 'Wrote 3 of 3 rival reports', at(10, 5, 1)), step('pricer', 'Grok Build', 'Compared the battle-pass prices', at(10, 20, 1)), step('listener', 'Claude Code', 'Read 4 community threads', at(10, 41, 1)), step('designer', 'Claude Code', 'Wrote one proposal', at(11, 40, 1)), step('critic', 'Codex', 'Every claim has its source', at(12, 8, 1))];
  v.items.ask_g0 = { title: 'Store page audit', from: 'person', state: 'not_done', said: 'critic sent it back 3 times, our limit. 2 prices still have no source.', at: at(16, 20, 1), ready_at: at(18, 2, 1), steps: [] };
  v.items.ask_f9 = { title: 'Round · Nov 28', from: 'every', state: 'ready', said: 'Proposes a weekly duo quest. Every rival price now links to its store page.', at: at(9, 0, 2), ready_at: at(15, 40, 2), steps: [] };
  v.work.push(
    over('ask_g0', 'not_done', {
      stage: [[done('scout')], [done('pricer')]], last: { agent: 'critic', said: '2 prices still have no source' },
      assigned: [step('scout', 'Codex', 'Listed 14 store pages', at(16, 31, 1)), step('pricer', 'Grok Build', 'Found the source of 12 of 14 prices', at(17, 50, 1), { of: 3, times: 3 }), step('critic', 'Codex', '2 prices still have no source', at(17, 58, 1), { of: 3, times: 3 })],
    }),
    over('ask_f9', 'done', { stage: round, assigned: [step('scout', 'Codex', 'Found 3 rivals with news today', at(9, 20, 2)), step('pricer', 'Grok Build', 'Linked every price to its store page', at(15, 22, 2))] }),
    ...Array.from({ length: 14 }, (_, i) => {
      v.items[`ask_e${i}`] = { title: `Round ${14 - i}`, from: 'every', state: 'ready', said: 'ready', at: at(9, 0, 3 + i), ready_at: at(12, 0, 3 + i), steps: [] };
      return over(`ask_e${i}`, 'done', { stage: round, assigned: [] });
    }),
  );
  const read = (id: string, opened: number, found: string, seal: string | null) => ({ eval: id, at: opened, found, clear: found === 'nothing found', seal, decision: seal && seal.split(' ')[0] });
  v.evals = { ask_f9: { now: read('evl_1', at(16, 10, 2), '1 found', 'rejected · broke something'), before: [read('evl_1', at(11, 2, 2), '2 found', 'rejected · broke something')] } };
  return v;
}

/** game research at rest: today's round stopped by the person, its test round and its coach at work beside it. */
export function stoppedView(): Record<string, any> {
  const done = (agent: string) => ({ agent, mark: 'done', copies: 1 });
  const row = (kind: string, agent: string, app: string, mark = 'idle') => ({ kind, agent, app, mark, pane: null, lane: 0, for_each: null, back: null, changed: false, missing: false, after: [], at_work: 0, items: [], queued: [] });
  const agents = [['lead', 'lead', 'Claude Code'], ['scout', null, 'Codex'], ['designer', null, 'Claude Code'], ['coach', 'coach', 'Claude Code']] as const;
  const work = (item: string, state: string, more: Record<string, unknown>) => ({ item, state, over: true, at_work: 0, needs: 0, next: null, wake: null, last: null, assigned: [], ...more });
  return {
    weave: 'game-research', running: true, trial: false, folder: '.fab7/weaves/game-research', problems: [], files: [],
    team: { name: 'game-research', does: 'Looks at what rival games ship each day and proposes features for ours', you_decide: 'within_limits', limits: { silent_after: '10m' }, auto_eval: false, auto_coach: true,
      on: [{ at: '09:00', next: at(9, 0, -1) }], steps: [{ agent: 'scout', after: [] }, { agent: 'designer', after: ['scout'] }] },
    agents: agents.map(([name, role, title]) => ({ name, role, state: role === 'coach' ? 'working' : 'idle', panes: [], execution: { harness: 'claude', title, effort: role === 'coach' ? 'high' : null } })),
    items: {
      r23: { title: 'Round · Dec 23', state: 'done', said: 'Proposes one feature.', at: at(9, 0, 1), ready_at: at(10, 0, 1), steps: [] },
      r24: { title: 'Round · Dec 24', state: 'stopped', said: null, at: at(9, 0), ready_at: null, resumes: true, stopped_at: at(12, 31), steps: [] },
      t1: { title: 'Look around.', trial: true, state: 'working', said: null, at: at(12, 41), ready_at: null, steps: [] },
    },
    staged: [], cards: [], wakes: [], making: null, went_wrong: [],
    coach: { pane: null, round: true, at: at(10, 0, 7), reads_from: at(10, 0, 7), issues: [], changes: [{ commit: 'c1', line: 'scout names its sources', at: at(10, 0, 7), undone: false, before: {}, after: {} }] },
    rows: { rows: [row('lead', 'lead', 'Claude Code'), row('step', 'scout', 'Codex'), row('step', 'designer', 'Claude Code'), row('coach', 'coach', 'Claude Code', 'working')], edges: [{ from: 1, to: 2, back: false }], lanes: 1, panes: [] },
    work: [
      work('t1', 'testing', { over: false, at_work: 1, stage: [[done('scout')], [{ agent: 'designer', mark: 'working', copies: 1 }]] }),
      work('r24', 'stopped', { stage: [[done('scout')], [{ agent: 'designer', mark: 'stopped', copies: 1 }]], assigned: [
        step('scout', 'Codex', 'Listed what 6 rivals shipped since yesterday', at(9, 14)),
        { agent: 'designer', app: 'Claude Code', state: 'stopped', title: 'Propose features from what scout found', try: 1, session: { harness: 'claude', session: 's_designer' } },
        { agent: 'critic', app: 'Codex', state: 'queued', title: 'Check each proposal against its source', after: ['designer'] },
      ] }),
      work('r23', 'done', { stage: [[done('scout')], [done('designer')]] }),
    ],
  };
}

/** The sample with these teams in weft, and a pane for each agent of theirs that runs. */
export function withTeams(s: Sample, views: Record<string, any>[]): Sample {
  s.weaves = { weft: views };
  const apps: Record<string, string> = { 'Claude Code': 'claude', Codex: 'codex', Antigravity: 'antigravity', 'Grok Build': 'grok' };
  for (const v of views) {
    for (const r of v.rows.rows as { agent: string | null; app: string; pane: number | null; mark: string | null }[]) {
      if (r.pane === null || !r.agent) continue;
      const agent = `${WEFT}-${r.pane + 20}`;
      const works = r.mark === 'working';
      s.agents.push(tab(agent, 'weft', apps[r.app], works ? 'working' : 'ready'));
      s.sessions[agent] = told(agent, apps[r.app], { turn: works });
      s.conversations[agent] = [];
    }
  }
  // The panes of a view are its machine's numbers; the sample's own agents have the first ones.
  for (const v of views) shift(v);
  return s;
}
function shift(x: any): void {
  if (Array.isArray(x)) return x.forEach(shift);
  if (!x || typeof x !== 'object') return;
  for (const [k, y] of Object.entries(x)) {
    if (k === 'pane' && typeof y === 'number') x[k] = y + 20;
    else if (k === 'panes' && Array.isArray(y) && y.every((n) => typeof n === 'number')) x[k] = y.map((n) => n + 20);
    else shift(y);
  }
}
/** A team whose agents are in no tab of their own. */
export function resting(v: Record<string, any>): Record<string, any> {
  for (const r of v.rows.rows) r.pane = null;
  for (const a of v.agents) a.panes = [];
  return v;
}

/** game research on, with nothing at work: its next run at 13:00. */
export function readyView(): Record<string, any> {
  const v = resting(gameView());
  v.items = {};
  v.work = [];
  for (const x of v.agents) x.state = 'idle';
  for (const r of v.rows.rows) (r.mark = 'idle'), (r.at_work = 0), (r.items = []), (r.queued = []);
  v.team.on = [{ every: '1d', say: 'Do the day’s round.', next: at(13, 0) }];
  return v;
}

/** game research's coach proposing a change, after what went wrong since its last round, with its earlier changes. */
export function coaching(s: Sample): Sample {
  const v = resting(gameView());
  v.agents[7].panes = [8];
  v.rows.rows[9].pane = 8;
  v.coach = {
    pane: 8, round: true, at: at(10, 0, 2), reads_from: at(10, 0, 2), issues: [],
    changes: [
      { commit: 'c1', line: 'listener reads Discord too', at: at(10, 0, 8), undone: true, undone_at: at(10, 0, 6), before: {}, after: { stall: 2 } },
      { commit: 'c2', line: 'critic checks one rival at a time', at: at(10, 0, 5), undone: false, before: { send_back: 5 }, after: { send_back: 2 } },
      { commit: 'c3', line: 'analyst reads the patch notes first', at: at(10, 0, 2), undone: false, before: { stall: 4 }, after: { stall: 1 } },
    ],
  };
  v.went_wrong = [
    { kind: 'send_back', count: 3, cases: [
      { item: 'ask_g2', agent: 'pricer', by: 'critic', step: 'ask_g2', text: 'The price in euros has no source', at: at(9, 41, 2) },
      { item: 'ask_g2', agent: 'pricer', by: 'critic', step: 'ask_g2', text: '2 of 9 prices have no source', at: at(11, 2, 1) },
      { item: 'ask_g3', agent: 'pricer', by: 'critic', step: 'ask_g3', text: 'The battle-pass price has no source', at: at(12, 20) },
    ] },
    { kind: 'stall', count: 1, cases: [{ item: 'ask_g1', agent: 'analyst', step: null, text: null, at: at(9, 40) }] },
    { kind: 'typed', count: 1, cases: [{ item: 'ask_g3', agent: 'scout', step: null, text: null, at: at(12, 50) }] },
  ];
  v.cards = [{ id: 'game-research/c-9', kind: 'proposal', line: 'pricer cites the store page for every price', at: at(12, 55), edits: [
    { file: 'agents/pricer.md', lines: [[' ', '## How you work'], [' ', '1. Take the list scout made.'], ['-', '2. Find each price.'], ['+', '2. Find each price, and give the store page it is on.'], ['+', '3. A price with no page is reported as missing, never guessed.']] },
    { file: 'team.md', lines: [[' ', 'critic checks that:'], ['+', '- every price has its store page']] },
  ] }];
  withTeams(s, [v]);
  s.conversations[`${WEFT}-28`] = [
    { id: '0.0', kind: 'person', at: at(9), text: 'Read all the team’s work since your last round (Nov 28) and propose one change' },
    { id: '1.0', kind: 'agent', at: at(9, 4), text: '6 runs since Nov 28. The largest group: critic sent pricer back 3 times, each for a price with no source. I propose that pricer cites the store page for every price.' },
  ];
  return s;
}
