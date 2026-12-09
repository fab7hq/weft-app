// A team as its screens show it, from the machine's view of it; and the panel
// of the pane that makes or changes a team. As Weft's desktop app.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  PAGE, PANEL, type Team, type View, agentOfPane, byTeam, linesOf, makeVerb, makingOf, needsYou, paneOfAgent, roundOf, summaryOf, teamOf, teamOfAgent, teamOfPane, teamPaneName,
  teamRow, teamWork, teamsAsking, withWeave,
} from '../src/weave';
import { use } from '../src/words';

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Now: Nov 30 2026, 12:00 UTC; the screens read UTC (offset 0). */
const NOW = Date.UTC(2026, 10, 30, 12, 0);
const at = (day: number, h: number, m = 0) => Date.UTC(2026, 10, day, h, m);

/** A row as the machine lays it out. */
const row = (kind: string, agent: string | null, more: Record<string, unknown> = {}) => ({
  kind, agent, app: null, mark: null, pane: null, lane: kind === 'lead' ? null : 0, for_each: null, back: null, after: [], changed: false, missing: false, auto: false, ...more,
});

/** A running team: a lead at work, a builder with two panes, then a reviewer whose findings go back to it, then a
 * promoter with a step staged; a ready card and a proposal. */
function delivery(): Record<string, any> {
  return {
    weave: 'delivery', running: true,
    team: {
      does: 'Fixes the bugs assigned to you on your board', you_decide: 'within_limits',
      on: [{ watch: 'tools/board', every: '10m', next: NOW + 2 * MIN }, { every: '30m', say: 'observation round', next: NOW + 12 * MIN }],
      limits: { silent_after: '10m' },
      steps: [{ agent: 'builder' }, { agent: 'reviewer', after: ['builder'], back: 'builder' }, { agent: 'promoter', after: ['reviewer'] }],
      auto_eval: false, learn: true,
    },
    agents: [
      { name: 'lead', role: 'lead', state: 'working', panes: [1], file: 'agents/lead.md', execution: { title: 'Claude Code' } },
      { name: 'builder', role: null, state: 'working', panes: [2, 3], file: 'agents/builder.md', execution: { title: 'Claude Code' } },
      { name: 'reviewer', role: null, state: 'idle', panes: [], file: 'agents/reviewer.md', execution: { title: 'Codex' } },
      { name: 'promoter', role: null, state: 'waits_for_you', panes: [], file: 'agents/promoter.md', execution: { title: 'Claude Code' } },
    ],
    rows: {
      rows: [
        row('lead', 'lead', { app: 'Claude Code', mark: 'working', pane: 1 }),
        row('step', 'builder', { app: 'Claude Code', mark: 'working', pane: 3 }),
        row('step', 'reviewer', { app: 'Codex', mark: 'not_asked', after: ['builder'], back: 'builder' }),
        row('step', 'promoter', { app: 'Claude Code', mark: 'needs_you', after: ['reviewer'] }),
        row('eval', null),
        row('seal', null),
      ],
      edges: [{ from: 1, to: 2, back: false }, { from: 2, to: 1, back: true }, { from: 2, to: 3, back: false }, { from: 3, to: 4, back: false }, { from: 4, to: 5, back: false }],
      lanes: 1,
    },
    // Oldest first.
    items: {
      ask_1: { state: 'working', said: null, at: at(28, 9, 15), steps: [{ ask: 'ask_1', agent: 'builder', pane: 2 }] },
      ask_2: { state: 'ready', said: 'ready, the reviewer found nothing wrong', learned: 'builder runs the tests first', at: at(29, 9), steps: [{ ask: 'ask_2', agent: 'reviewer', pane: 4 }] },
      ask_3: { state: 'working', said: 'sent it back to builder, a test fails', at: at(30, 9), steps: [{ ask: 'ask_3', agent: 'builder', pane: 3 }] },
      ask_4: { state: 'sealed', said: 'kept', steps: [] },
    },
    staged: [{ id: 'delivery/st-1', agent: 'promoter', item: 'ask_1', text: 'Promote the PROD stop fix\nto PROD.', why: 'you_decide', at: at(30, 11, 40) }],
    cards: [
      { id: 'delivery/c-1', kind: 'ready', item: 'ask_2', text: 'Checked in DEV', at: at(29, 18, 2) },
      { id: 'delivery/c-8', kind: 'proposal', item: 'ask_2', diff: '--- a/agents/builder.md\n+++ b/agents/builder.md\n+Run the tests before you hand back.\n', at: at(30, 8) },
    ],
    making: null,
  };
}

const TITLES: Record<string, string> = { ask_1: 'Missing PROD stop', ask_2: 'Fill check skip', ask_3: 'Retention job' };
const titles = (item: string) => TITLES[item] ?? null;
const teamAt = (view: Record<string, any>) => teamOf(view, titles, NOW, 0);

/** Where each of what needs you sits in WORK: under its work, or at the top. */
const under = (team: Team) => team.asks.map((n) => (n.under === null ? 'top' : `work ${team.work[n.under].title}`));

describe('a team', () => {
  it('puts what needs you in one list, newest first, each with its time and one button', () => {
    const team = teamAt(delivery());
    expect([team.standing, team.needs, team.does]).toEqual(['working', 2, 'Fixes the bugs assigned to you on your board']);
    expect(team.asks.map((n) => [n.kind, n.title, n.about, n.when, n.act, n.dismiss])).toEqual([
      ['staged', 'Next step waits for your yes: Promote the PROD stop fix', 'Click to read or change it before it goes', 'Today 11:40', 'send', false],
      ['proposal', 'The team can learn from your Seal', 'Run the tests before you hand back.', 'Today 08:00', 'accept', false],
      ['card', 'Ready for Eval', 'The run is over · you start its Eval', 'Yesterday 18:02', 'eval', true],
    ]);
    // Each is a leaf of the work it is about: the work its step is for, the work it was learned from, the work ready.
    expect(under(team)).toEqual(['work Missing PROD stop', 'work Fill check skip', 'work Fill check skip']);
    expect(team.asks[1].text).toContain('+Run the tests');
    // Every card may go unanswered, all at once too; a staged step and a proposal have their Drop.
    expect(team.dismissAll).toBe(true);
    expect(teamAt({ ...delivery(), cards: [] }).dismissAll).toBe(false);
  });

  it('counts a proposal nowhere the person is asked', () => {
    const view = delivery();
    expect(needsYou(view)).toBe(2);
    view.staged = [];
    view.cards = [view.cards[1]];
    expect(needsYou(view)).toBe(0);
    expect(teamRow(view).said).toBe('working');
    expect(teamsAsking({ '/p': [view] })).toEqual([]);
  });

  it("counts nothing of a test round: its findings are the making pane's", () => {
    expect(needsYou({ ...delivery(), trial: true })).toBe(0);
  });

  it('offers Restart, Open and ✕ on what went wrong, and ✕ alone on what asks nothing', () => {
    const view = delivery();
    view.staged = [];
    view.agents[0].state = 'stopped';
    view.agents[1].state = 'stopped_twice';
    view.cards = [
      { id: 'delivery/c-3', kind: 'lead_gone', at: at(30, 11, 22) },
      { id: 'delivery/c-4', kind: 'exited', item: 'ask_1', pane: 2, last: '…', at: at(30, 11, 20) },
      { id: 'delivery/c-5', kind: 'stalled', item: 'ask_2', step: 'ask_2', pane: 4, at: at(30, 11, 2) },
      { id: 'delivery/c-6', kind: 'unproven', step: 'ask_3', pane: 3, at: at(30, 10, 50) },
      { id: 'delivery/c-7', kind: 'watch_failed', watch: 'tools/board', why: 'gh: not logged in to github.com', at: at(30, 10, 30) },
    ];
    const team = teamAt(view);
    expect(team.standing).toBe('waits');
    expect(team.asks.map((n) => [n.title, n.about, n.act, n.dismiss])).toEqual([
      ['Stopped and could not restart', 'The team waits until it runs again', 'restart', true],
      ['Stopped twice', 'On Missing PROD stop', 'open', true],
      ['No news for 10 min', 'On Fill check skip', 'open', true],
      ['A step may not have reached it', 'On Retention job', 'open', true],
      ['Watching tools/board failed', 'gh: not logged in to github.com', null, true],
    ]);
    // Each under the work it is about; what is about no work at the top of WORK.
    expect(under(team)).toEqual(['top', 'work Missing PROD stop', 'work Fill check skip', 'work Retention job', 'top']);
    expect(team.starts[0]).toMatchObject({ failed: true, text: '■ watches tools/board: failed' });
    // A step that may not have reached its agent says so on its row, before the agent's own state.
    // A row whose agent two unread are about says how many.
    expect(team.rows.map((r) => r.state?.said)).toEqual(['● working', '■ 2 need you', '○ not asked yet', '■ waits for you', '○ after the run', '○ after the Eval']);
    view.rows.rows[0].mark = 'needs_you';
    view.rows.rows[1].mark = 'needs_you';
    view.cards = view.cards.filter((c: View) => c.id !== 'delivery/c-6');
    expect(teamAt(view).rows.slice(0, 2).map((r) => [r.state?.said, r.state?.tone])).toEqual([['■ stopped', 'amber'], ['■ stopped twice', 'amber']]);
  });

  it('opens an agent app that asks its person, and ✕ leaves it be', () => {
    const view = delivery();
    view.staged = [];
    view.cards = [
      { id: 'delivery/c-8', kind: 'asks_you', agent: 'builder', item: 'ask_1', step: 'ask_1', pane: 2, at: at(30, 11, 22) },
      { id: 'delivery/c-9', kind: 'asks_you', agent: 'lead', item: null, step: null, pane: 1, at: at(30, 11, 20) },
    ];
    expect(teamAt(view).asks.map((n) => [n.title, n.bell, n.about, n.act, n.dismiss, n.pane])).toEqual([
      ["builder's agent app asks you", 'Its agent app asks you', 'On Missing PROD stop', 'open', true, 2],
      ["lead's agent app asks you", 'Its agent app asks you', '', 'open', true, 1],
    ]);
    expect(under(teamAt(view))).toEqual(['work Missing PROD stop', 'top'], 'under its work, else at the top');
    // Its agent is counted where it waits, not twice.
    expect(needsYou(view)).toBe(0);
  });

  it('lists its work newest first, with its time, what the lead decided and what the team learned', () => {
    const team = teamAt(delivery());
    expect(team.work.map((x) => [x.title, x.agent, x.status, x.tone, x.said, x.when])).toEqual([
      ['Retention job', 'builder', 'working', 'muted', 'lead: sent it back to builder, a test fails', 'Today 09:00'],
      ['Fill check skip', 'reviewer ✓', 'waits for Eval', 'amber', 'lead: ready, the reviewer found nothing wrong · the team learned: builder runs the tests first', 'Yesterday 09:00'],
      // Its staged step is a leaf not read yet.
      ['Missing PROD stop', 'builder', 'needs you', 'amber', null, 'Nov 28 09:15'],
    ]);
    // Its Eval runs on its own: ready work is done.
    const auto = delivery();
    auto.team.auto_eval = true;
    expect(teamAt(auto).work[1].status).toBe('done');
    // A test run has no Eval or Seal: it waits for none.
    const tried = delivery();
    tried.items.ask_2.trial = true;
    expect([teamAt(tried).work[1].status, teamAt(tried).work[1].tone]).toEqual(['test run', 'muted']);
  });

  it('keeps a read notice with its button and no ✕, and counts it nowhere', () => {
    const view = delivery();
    view.cards[0].read = true;
    const team = teamAt(view);
    expect(team.asks.map((n) => [n.type, n.act, n.dismiss, n.read])).toEqual([
      ['staged', 'send', false, false],
      ['proposal', 'accept', false, false],
      ['ready', 'eval', false, true],
    ]);
    expect([team.needs, team.dismissAll]).toEqual([1, false]);
    // Every notice about it read: it still waits for its Eval, muted, and the tree's row says so with ○.
    expect(team.work.map((x) => [x.status, x.tone, x.read])).toEqual([
      ['working', 'muted', false], ['waits for Eval', 'muted', true], ['needs you', 'amber', false],
    ]);
    expect(teamWork([view], 'ask_2', NOW)).toMatchObject({ mark: '○', tone: 'faint' });
    expect(teamWork([delivery()], 'ask_2', NOW)).toMatchObject({ mark: '■', tone: 'amber' });
    // A staged step read counts no more; it keeps its Send.
    view.staged[0].read = true;
    expect([needsYou(view), teamAt(view).asks[0].act, teamRow(view).said]).toEqual([0, 'send', 'working']);
    expect(teamAt(view).work[2].status, 'every leaf read: it works').toBe('working');
  });

  it('says how many need you on a row of the unread only', () => {
    const view = delivery();
    view.staged = [];
    view.cards = [
      { id: 'delivery/c-4', kind: 'exited', item: 'ask_1', pane: 2, last: '…', at: at(30, 11, 20) },
      { id: 'delivery/c-6', kind: 'unproven', step: 'ask_3', pane: 3, at: at(30, 10, 50) },
    ];
    expect(teamAt(view).rows[1].state?.said).toBe('■ 2 need you');
    view.cards[0].read = true;
    expect(teamAt(view).rows[1].state?.said).not.toBe('■ 2 need you');
  });

  it('names whom each is about, for the bell', () => {
    const view = delivery();
    view.cards.push({ id: 'delivery/c-3', kind: 'lead_gone', at: at(30, 11, 22) }, { id: 'delivery/c-7', kind: 'watch_failed', watch: 'tools/board', why: 'no', at: at(30, 10) });
    expect(teamAt(view).asks.map((n) => [n.type, n.who, n.bell, n.at])).toEqual([
      ['staged', 'promoter', 'Next step waits for your yes', at(30, 11, 40)],
      ['lead_gone', 'lead', 'Stopped and could not restart', at(30, 11, 22)],
      ['watch_failed', null, 'Watching tools/board failed', at(30, 10)],
      ['proposal', 'Fill check skip', 'The team can learn from your Seal', at(30, 8)],
      ['ready', 'Fill check skip', 'Ready for Eval', at(29, 18, 2)],
    ]);
  });

  it('says stopped of work its team stopped before it was ready', () => {
    const view = { ...delivery(), running: false, staged: [] };
    view.items.ask_1.state = 'stopped';
    const x = teamAt(view).work.find((i) => i.item === 'ask_1')!;
    expect([x.status, x.tone, x.read]).toEqual(['stopped', 'faint', false]);
  });

  it('puts a failed step under its work with Resume, the lead\'s at the top, and holds the team', () => {
    const view = { ...delivery(), held: true, staged: [] };
    view.items.ask_3.steps[0].cause = 'API error 529, overloaded';
    view.cards = [
      { id: 'delivery/c-10', kind: 'failed', item: 'ask_3', step: 'ask_3', pane: 3, why: 'exited', at: at(30, 11, 30) },
      { id: 'delivery/c-11', kind: 'failed', item: null, step: null, pane: 1, why: 'the lead could not start', at: at(30, 11, 20) },
    ];
    const team = teamAt(view);
    expect(team.standing).toBe('held');
    expect(team.asks.map((n) => [n.title, n.about, n.act, n.dismiss, n.bell, n.who])).toEqual([
      ["builder's step failed: the team is held", 'API error 529, overloaded', 'resume', true, 'Its step failed: the team is held', 'builder'],
      ["lead's step failed: the team is held", 'the lead could not start', 'resume', true, 'Its step failed: the team is held', 'lead'],
    ]);
    expect(under(team)).toEqual(['work Retention job', 'top']);
    expect(needsYou(view)).toBe(2);
    // Held: a work with leaves not read says how many; one with none says held.
    expect(team.work.map((x) => [x.title, x.status, x.tone])).toEqual([
      ['Retention job', 'held · 1 need you', 'amber'],
      ['Fill check skip', 'waits for Eval', 'amber'],
      ['Missing PROD stop', '◌ held', 'muted'],
    ]);
    expect(teamRow(view)).toMatchObject({ shape: '■', tone: 'amber', said: '■ 2' });
  });

  it('says a work waits for a wake: pending until its soonest, unless something needs you', () => {
    const view = { ...delivery(), wakes: [{ item: 'ask_3', at: at(30, 15), text: 'check the store' }, { item: 'ask_3', at: at(30, 14, 30), text: 'again' }] };
    expect(teamAt(view).work.map((x) => [x.status, x.tone])).toEqual([['◆ pending · 14:30', 'orange'], ['waits for Eval', 'amber'], ['needs you', 'amber']]);
    expect(teamWork([view], 'ask_3', NOW)).toMatchObject({ mark: '◆', tone: 'orange' });
    view.wakes.push({ item: 'ask_1', at: at(30, 13), text: 'x' });
    expect(teamAt(view).work[2].status, 'its staged step needs you first').toBe('needs you');
  });

  it('says a team that stops, in its head and in the tree', () => {
    const view = { ...delivery(), stopping: true, staged: [], cards: [] };
    expect(teamAt(view).standing).toBe('stopping');
    expect(teamRow(view)).toEqual({ shape: '◌', tone: 'muted', said: 'stopping', saidTone: 'muted' });
  });

  it('says an `at` trigger: its days, its time and its zone', () => {
    const view = delivery();
    view.team.on = [
      { at: '15:00', zone: 'Europe/Paris', days: ['mon', 'tue', 'wed', 'thu', 'fri'], say: 'x' },
      { at: '09:00', zone: null, days: [], say: 'x' },
      { at: '07:30', zone: 'America/New_York', days: ['sun', 'sat'], say: 'x' },
      { at: '18:00', zone: null, days: ['fri', 'mon', 'wed'], say: 'x' },
    ];
    expect(teamAt(view).starts.map((x) => x.text)).toEqual([
      'Mon–Fri at 15:00 Paris time', 'every day at 09:00', 'Sat, Sun at 07:30 New York time', 'Mon, Wed, Fri at 18:00',
    ]);
  });

  it('says what starts the work on the foot line: each trigger and when it comes next', () => {
    const view = delivery();
    view.team.on = [
      { watch: 'tools/merges', every: '5m', next: NOW + 3 * MIN },
      { every: '1d', say: 'the day’s notes', next: NOW + 9 * HOUR },
      { every: '7d', say: 'the week’s notes', next: NOW + 71 * HOUR },
    ];
    expect(teamAt(view).starts.map((x) => x.text)).toEqual(['watches tools/merges, next in 3 min', 'every day, next at 21:00', 'every 7 days, next in 3 days']);
    expect(teamAt({ ...view, running: false }).starts.map((x) => x.text)).toEqual(['watches tools/merges', 'every day', 'every 7 days']);
  });

  it('reads its settings from team.md: it learns unless told not to', () => {
    expect(teamAt(delivery()).settings).toEqual({ auto_eval: false, learn: true });
    expect(teamAt({ weave: 'x', team: { auto_eval: true, learn: false } }).settings).toEqual({ auto_eval: true, learn: false });
    expect(teamAt({ weave: 'x' }).settings).toEqual({ auto_eval: false, learn: true });
  });

  it('says in the tree how it stands, what needs you, and that a pane changes it', () => {
    expect(teamRow(delivery())).toEqual({ shape: '●', tone: 'teal', said: '■ 2', saidTone: 'amber' });
    expect(teamRow({ ...delivery(), staged: [], cards: [] }).said).toBe('working');
    expect(teamRow({ ...delivery(), staged: [], cards: [], making: { pane: 9, kind: 'change', files: {}, ready: false } }).said).toBe('changing');
    expect(teamRow({ weave: 'r', running: false })).toEqual({ shape: '○', tone: 'muted', said: 'stopped', saidTone: 'muted' });
  });

  it('says in the tree that a team never saved is a draft, and that a test round runs it', () => {
    const making = { pane: 4, kind: 'new', files: { 'team.md': 'new' }, ready: false, testing: false };
    expect(teamRow({ weave: 'fresh', running: false, draft: true, making })).toEqual({ shape: '○', tone: 'muted', said: 'draft', saidTone: 'muted' });
    expect(teamRow({ ...delivery(), draft: true, trial: true, making: { ...making, testing: true } })).toEqual({ shape: '●', tone: 'teal', said: 'testing', saidTone: 'muted' });
  });

  it("marks the tree's WORK row of a team's work, with its time; none for other work", () => {
    expect(teamWork([delivery()], 'ask_2', NOW)).toMatchObject({ mark: '■', tone: 'amber' });
    expect(teamWork([delivery()], 'ask_3', NOW)?.mark).toBe('●');
    expect(teamWork([delivery()], 'ask_9', NOW)).toBeNull();
    const stopped = { ...delivery(), running: false, staged: [] };
    stopped.items.ask_1.state = 'stopped';
    expect(teamWork([stopped], 'ask_1', NOW)).toMatchObject({ mark: '○', tone: 'faint' });
  });

  it('takes a team the machine says is gone out of its project, and puts a view said again in its place', () => {
    const views = [delivery(), { weave: 'fresh', running: false }];
    expect(withWeave(views, { weave: 'fresh', gone: true }).map((v) => v.weave)).toEqual(['delivery']);
    expect(withWeave(views, { weave: 'never', gone: true })).toEqual(views);
    const again = withWeave(views, { weave: 'delivery', running: false });
    expect(again.map((v) => [v.weave, v.running])).toEqual([['delivery', false], ['fresh', false]]);
    expect(withWeave(views, { weave: 'new', running: true }).map((v) => v.weave)).toEqual(['delivery', 'fresh', 'new']);
  });

  it('finds an agent by its pane, and a pane by its agent', () => {
    const agents = [{ agent: 'k1-12', project: 'studio' }, { agent: 'k1-3', project: 'studio' }, { agent: 'k2-3', project: 'other' }];
    expect(agentOfPane(agents, 'studio', 3)).toBe('k1-3');
    expect(agentOfPane(agents, 'studio', 2)).toBeNull();
    expect([paneOfAgent('3f9a1c07b2de-12'), paneOfAgent('nopane')]).toEqual([12, null]);
  });
});

describe("a team's rows", () => {
  it('says each row as the machine laid it out: its app line, its note and its state', () => {
    const team = teamAt(delivery());
    expect(team.rows.map((r) => [r.kind, r.name, r.app, r.note, r.dot, r.pane])).toEqual([
      ['lead', 'lead', 'Claude Code', 'hands out each step', 'working', 1],
      ['step', 'builder', 'Claude Code', '', 'working', 3],
      ['step', 'reviewer', 'Codex', 'findings back to builder', 'ring', null],
      ['step', 'promoter', 'Claude Code', '', 'needs_you', null],
      ['eval', 'Eval', 'the whole run', 'you start it', 'end', null],
      ['seal', 'Seal', 'the whole run', 'you start it', 'end', null],
    ]);
  });

  it('says a step that waits for several, one for each of a kind, one being written; a lead with no steps picks', () => {
    const view = delivery();
    delete view.team.steps;
    view.rows.rows[2] = { ...view.rows.rows[2], after: ['builder', 'promoter'], back: null, for_each: 'rival' };
    view.rows.rows[3] = { ...view.rows.rows[3], app: null, mark: null, missing: true };
    const rows = teamAt(view).rows;
    expect(rows[0].note).toBe('picks who works');
    expect([rows[2].app, rows[2].note]).toEqual(['Codex · ↻ for each rival', 'waits for all 2']);
    expect([rows[3].app, rows[3].faint, rows[3].dot, rows[3].state]).toEqual(['being written…', true, 'ring', null]);
  });

  it('says an Eval that runs on its own; a Seal is always yours', () => {
    const view = delivery();
    view.rows.rows[4].auto = true;
    view.rows.rows[5].auto = true;
    expect(teamAt(view).rows.slice(4).map((r) => r.note)).toEqual(['runs on its own', 'you start it']);
  });

  it('in a test round: what the lead decided, and Eval and Seal faint, not in it', () => {
    const view = { ...delivery(), trial: true, lead: { pane: 1, since: at(30, 10, 31) } };
    const rows = teamAt(view).rows;
    expect(rows[0].note).toBe('decided: sent it back to builder, a test fails');
    expect(rows.slice(4).map((r) => [r.app, r.note, r.state, r.faint])).toEqual([['not in a test round', '', null, true], ['not in a test round', '', null, true]]);
    expect(teamAt(view).starts[0].text).toBe('started by Test · 10:31');
  });

  it('says nothing of when Eval and Seal come while the team is stopped, or beside a pane changing it', () => {
    expect(teamAt({ ...delivery(), running: false }).rows[4].state).toBeNull();
    expect(teamAt({ ...delivery(), making: { pane: 5, kind: 'change', files: {} } }).rows[4].state).toBeNull();
  });
});

describe("the rows' lines", () => {
  // Card 20.1: the lead; scout; then analyst, pricer and listener side by side; designer waits for the three; critic's
  // findings go back to designer; then Eval and Seal.
  const lanes = [null, 0, 0, 1, 2, 0, 0, 0, 0].map((lane) => ({ lane: lane ?? 0 }));
  const edges = [
    [1, 2], [1, 3], [1, 4], [2, 5], [3, 5], [4, 5], [5, 6], [6, 7], [7, 8],
  ].map(([from, to]) => ({ from, to, back: false })).concat([{ from: 6, to: 5, back: true }]);
  const { paths, width } = linesOf(lanes, edges, 3, PAGE);
  const d = paths.map((p) => p.d);

  it('goes straight down within a lane, to Eval and on to Seal', () => {
    expect(d.slice(0, 1)).toEqual(['M18 60 V100']);
    expect(d).toContain('M18 220 V260');
    expect(d).toContain('M18 260 V300');
    expect(d).toContain('M18 300 V340');
  });

  it('bends out at once to a later lane (a fork), and in at the end to an earlier one (a join)', () => {
    expect(d.slice(1, 3)).toEqual(['M18 60 L34 76 V140', 'M18 60 L50 76 V180']);
    expect(d.slice(3, 6)).toEqual(['M18 100 V220', 'M34 140 V204 L18 220', 'M50 180 V204 L18 220']);
  });

  it('draws findings going back dashed, past every lane, with an arrowhead at the earlier dot', () => {
    expect(paths.slice(-2)).toEqual([
      { d: 'M22 260 H58 V220 H26', dashed: true },
      { d: 'M30 216 L25 220 L30 224', dashed: false },
    ]);
    expect(width).toBe(64);
  });

  it('beside a pane, a loop back of one lane still clears the dot', () => {
    const one = linesOf([{ lane: 0 }, { lane: 0 }, { lane: 0 }], [{ from: 2, to: 1, back: true }], 1, PANEL);
    expect(one.paths[0].d).toBe('M20 130 H34 V78 H24');
  });
});

describe("a team's panes", () => {
  const all = { studio: [delivery(), { weave: 'notes', agents: [{ name: 'writer', panes: [7] }] }] };

  it('lists each pane the lead’s agents work in, two copies of one agent both, in their own words', () => {
    const view = delivery();
    view.rows.panes = [
      { agent: 'builder', pane: 2, item: 'ask_1', mark: 'silent' },
      { agent: 'builder', pane: 3, item: 'ask_3', mark: 'working' },
      { agent: 'reviewer', pane: 4, item: 'ask_2', mark: 'reported' },
    ];
    expect(teamAt(view).panes.map((p) => [p.agent, p.pane, p.item, p.state.said, p.state.tone])).toEqual([
      ['builder', 2, 'ask_1', '■ no news for 10 min', 'amber'],
      ['builder', 3, 'ask_3', '● working', 'teal'],
      ['reviewer', 4, 'ask_2', '✓ reported', 'plain'],
    ]);
    expect(teamAt(delivery()).panes, 'none told: none').toEqual([]);
  });

  it('names a team agent’s pane `<team> · <agent>`, by any of its panes, and no other pane', () => {
    expect(teamOfPane(all.studio, 2)).toEqual({ weave: 'delivery', agent: 'builder', rank: 1 });
    expect(teamOfPane(all.studio, 1)).toEqual({ weave: 'delivery', agent: 'lead', rank: 0 });
    expect(teamOfPane(all.studio, 9)).toBeNull();
    expect(teamPaneName(teamOfAgent(all, 'studio', 'k1-7')!)).toBe('notes · writer');
    expect([teamOfAgent(all, 'other', 'k1-7'), teamOfAgent(all, 'studio', null), teamOfAgent(all, 'studio', 'k1-9')]).toEqual([null, null, null]);
  });

  it('puts each team’s panes together where its first one is, the lead first, the rest in their order', () => {
    const a = (agent: string, project = 'studio') => ({ agent, project });
    const list = [a('k1-9'), a('k1-3'), a('k2-1', 'other'), a('k1-7'), a('k1-1'), a('k1-8')];
    expect(byTeam(list, all).map((x) => x.agent)).toEqual(['k1-9', 'k1-1', 'k1-3', 'k2-1', 'k1-7', 'k1-8']);
  });
});

describe('making or changing a team', () => {
  it('starts the agent on a new team, or on the team it changes', () => {
    expect(makeVerb('claude')).toEqual({ verb: 'make', harness: 'claude' });
    expect(makeVerb('codex', 'game-research')).toEqual({ verb: 'make', harness: 'codex', name: 'game-research' });
  });

  it('shows the panel of the pane a view names, its files team.md first, Test and Save once the team reads', () => {
    const view = { ...delivery(), making: { pane: 5, kind: 'new', files: { 'agents/lead.md': 'new', 'team.md': 'new', 'agents/checker.md': 'gone' }, ready: false } };
    const p = makingOf([view], [], 'studio', 5)!;
    expect([p.kind, p.ready, p.testing, p.name]).toEqual(['new', false, false, 'delivery']);
    expect(p.files.map((f) => [f.file, f.word, f.tone])).toEqual([
      ['team.md', '✓', 'teal'],
      ['agents/lead.md', '✓', 'teal'],
      ['agents/checker.md', 'removed', 'muted'],
    ]);
    view.making.ready = true;
    expect(makingOf([view], [], 'studio', 5)!.ready).toBe(true);
    (view.making as Record<string, unknown>).testing = true;
    expect(makingOf([view], [], 'studio', 5)!.testing).toBe(true);
    expect(makingOf([view], [], 'studio', 6)).toBeNull();
  });

  it('shows an empty panel beside the pane this device made until a view names it', () => {
    const made = [{ project: 'studio', pane: 8, kind: 'change' as const, name: 'delivery' }];
    expect(makingOf([delivery()], made, 'studio', 8)).toEqual({ pane: 8, kind: 'change', view: null, name: 'delivery', files: [], ready: false, testing: false });
    expect(makingOf([delivery()], made, 'other', 8)).toBeNull();
  });

  it("says on the phone's one line what a change changed, else what starts the team and every agent", () => {
    const change = { ...delivery(), making: { pane: 5, kind: 'change', files: { 'team.md': 'changed', 'agents/reviewer.md': 'changed' }, ready: true } };
    change.rows.rows[2].changed = true;
    expect(summaryOf(teamAt(change), 'change')).toEqual({ line: 'Watches tools/board · Every 30 min · reviewer', changed: true });
    expect(summaryOf(teamAt({ ...change, making: { ...change.making, files: {} } }), 'change').changed).toBe(true);
    const all = 'Watches tools/board · Every 30 min · lead · builder · reviewer · promoter';
    expect(summaryOf(teamAt(delivery()), 'change')).toEqual({ line: all, changed: false });
    expect(summaryOf(teamAt(change), 'new')).toEqual({ line: all, changed: false });
  });

  it("says on the phone's one line of a test round the steps at work, else the lead, else what it decided", () => {
    const view = { ...delivery(), draft: true, trial: true, staged: [], cards: [] };
    expect(roundOf(teamAt(view))).toEqual({ line: 'builder working', working: true });
    view.rows.rows[1].mark = 'reported';
    expect(roundOf(teamAt(view))).toEqual({ line: 'lead working', working: true });
    view.rows.rows[0].mark = null;
    expect(roundOf(teamAt(view))).toEqual({ line: 'decided: sent it back to builder, a test fails', working: false });
  });
});
