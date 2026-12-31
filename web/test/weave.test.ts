// A team as its screens show it, from the machine's view of it; and the panel
// of the pane that makes or changes a team. As Weft's desktop app.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { coachOf } from '../src/coach';
import { makeVerb, makingOf, roundOf, summaryOf } from '../src/making';
import { linesOf, PAGE, PANEL, PHONE } from '../src/teamlines';
import { agentOfPane, byTeam, paneOfAgent, teamOfAgent, teamOfPane, teamPaneName } from '../src/teampanes';
import { type View, withWeave } from '../src/teamread';
import { headOf, stateOfAgent, teamRow } from '../src/teamstands';
import { endedOf, stepsDone } from '../src/teamwork';
import { earlierOf, memberOf, needsYou, type Team, teamOf } from '../src/weave';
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

/** A running team: a lead at work, a builder with two panes on two runs, then a reviewer whose findings go back to it,
 * then a promoter with a step staged; a run done, and the coach's proposal. */
function delivery(): Record<string, any> {
  return {
    weave: 'delivery', running: true,
    team: {
      does: 'Fixes the bugs assigned to you on your board', you_decide: 'within_limits',
      on: [{ watch: 'tools/board', every: '10m', next: NOW + 2 * MIN }, { every: '30m', say: 'observation round', next: NOW + 12 * MIN }],
      limits: { silent_after: '10m' },
      steps: [{ agent: 'builder' }, { agent: 'reviewer', after: ['builder'], back: 'builder' }, { agent: 'promoter', after: ['reviewer'] }],
      auto_eval: false, auto_coach: false,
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
        row('step', 'builder', { app: 'Claude Code', mark: 'working', pane: 3, at_work: 2, items: ['ask_1', 'ask_3'] }),
        row('step', 'reviewer', { app: 'Codex', mark: 'not_asked', after: ['builder'], back: 'builder' }),
        row('step', 'promoter', { app: 'Claude Code', mark: 'needs_you', after: ['reviewer'] }),
      ],
      edges: [{ from: 1, to: 2, back: false }, { from: 2, to: 1, back: true }, { from: 2, to: 3, back: false }],
      lanes: 1,
    },
    // Oldest first.
    items: {
      ask_1: { state: 'working', said: null, at: at(28, 9, 15), steps: [{ id: 'ask_1', agent: 'builder', pane: 2 }] },
      ask_2: { state: 'ready', said: 'ready, the reviewer found nothing wrong', at: at(29, 9), ready_at: at(29, 11, 2), steps: [{ id: 'ask_2', agent: 'reviewer', pane: 4 }] },
      ask_3: { state: 'working', said: 'sent it back to builder, a test fails', at: at(30, 9), steps: [{ id: 'ask_3', agent: 'builder', pane: 3 }] },
    },
    staged: [{ id: 'delivery/st-1', agent: 'promoter', item: 'ask_1', text: 'Promote the PROD stop fix\nto PROD.', why: 'you_decide', at: at(30, 11, 40) }],
    cards: [
      { id: 'delivery/c-1', kind: 'exited', item: 'ask_1', pane: 2, last: '…', at: at(29, 18, 2) },
      { id: 'delivery/c-8', kind: 'proposal', line: 'builder runs the tests before it hands back', edits: [{ file: 'agents/builder.md', lines: [['+', 'Run the tests before you hand back.']] }], at: at(30, 8) },
    ],
    // The runs, newest first, as the machine says them.
    work: [
      { item: 'ask_3', state: 'working', at_work: 1, needs: 0, stage: [[{ agent: 'builder', mark: 'working', copies: 1 }]], next: { agent: 'reviewer', after: ['builder'], why: null }, wake: null },
      { item: 'ask_2', state: 'done', over: true, at_work: 0, needs: 0, stage: [[{ agent: 'reviewer', mark: 'done', copies: 1 }]], next: null, wake: null },
      { item: 'ask_1', state: 'needs_you', at_work: 1, needs: 2, stage: [[{ agent: 'builder', mark: 'working', copies: 1 }]], next: { agent: 'promoter', after: [], why: 'you_decide' }, wake: null },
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
  it('puts what needs you in one list, newest first, each with its time and one button; work done asks nothing, and the coach\'s proposal waits on its screen', () => {
    const team = teamAt(delivery());
    expect([team.standing, team.needs, team.does]).toEqual(['working', 2, 'Fixes the bugs assigned to you on your board']);
    expect(team.asks.map((n) => [n.kind, n.title, n.about, n.when, n.act, n.dismiss])).toEqual([
      ['staged', 'Next step waits for your yes: Promote the PROD stop fix', 'Click to read or change it before it goes', 'Today 11:40', 'send', false],
      ['card', 'Stopped twice', 'On Missing PROD stop', 'Yesterday 18:02', 'open', true],
    ]);
    // Each is a leaf of the work it is about.
    expect(under(team)).toEqual(['work Missing PROD stop', 'work Missing PROD stop']);
    // A step that would go without a lost one names it.
    const lost = delivery();
    (lost.staged as Record<string, unknown>[])[0].lost = ['analyst.2'];
    expect(teamAt(lost).asks[0].about).toBe('analyst.2 gave no report. Proceed goes on without it');
    // One whose agent could not be started says so.
    (lost.staged as Record<string, unknown>[])[0].why = 'not_started';
    expect(teamAt(lost).asks[0].about).toBe('Weft could not start promoter. Proceed tries again');
  });

  it('says a running team with nothing at work is ready, not working', () => {
    const view: any = { weave: 'plant-watering', running: true, team: { does: 'Says whether to water' }, items: {}, staged: [], cards: [],
      agents: [{ name: 'gardener', state: 'idle', panes: [] }] };
    expect(teamRow(view)).toEqual({ shape: '○', tone: 'teal', said: '', saidTone: 'muted' });
    view.items = { i1: { state: 'working', steps: [] } };
    expect(teamRow(view)).toMatchObject({ shape: '●', said: 'working' });
    view.items = { i1: { state: 'done', steps: [] } };
    view.agents[0].state = 'working';
    expect(teamRow(view)).toMatchObject({ shape: '●', said: 'working' });
  });

  it('says when a ready team runs next, offers Start while nothing is at work, and Stop only while a run is', () => {
    const view: any = { weave: 'release-notes', running: true, team: { does: 'Writes the notes', on: [{ at: '07:00', next: at(30, 13) }, { every: '1d', next: at(30, 18) }] }, items: {}, staged: [], cards: [],
      agents: [{ name: 'lead', role: 'lead', state: 'idle', panes: [] }] };
    expect(headOf(teamAt(view), NOW, 0)).toEqual({ said: '○ ready · next Today 13:00', tone: 'teal', act: 'run' });
    // Its time in the tree, the soonest of its triggers'.
    expect(teamRow(view, false, NOW, 0)).toEqual({ shape: '○', tone: 'teal', said: '13:00', saidTone: 'muted' });
    // Next tomorrow, or on a later day: its date.
    view.team.on = [{ at: '07:00', next: Date.UTC(2026, 11, 1, 7) }];
    expect(headOf(teamAt(view), NOW, 0).said).toBe('○ ready · next Tomorrow 07:00');
    view.team.on = [{ at: '07:00', next: Date.UTC(2026, 11, 2, 7) }];
    expect(headOf(teamAt(view), NOW, 0).said).toBe('○ ready · next Dec 2 07:00');
    // No schedule: ready, and nothing in the tree.
    view.team.on = [];
    expect(headOf(teamAt(view), NOW, 0)).toEqual({ said: '○ ready', tone: 'teal', act: 'run' });
    expect(teamRow(view, false, NOW, 0).said).toBe('');
    // A run at work: Stop.
    view.items = { i1: { state: 'working', steps: [] } };
    expect(headOf(teamAt(view), NOW, 0)).toEqual({ said: '● working', tone: 'teal', act: 'stop' });
    expect(headOf(teamAt({ ...view, stopping: true }), NOW, 0).act).toBe('stop');
    // Off: Start switches it on and starts a run.
    expect(headOf(teamAt({ ...view, items: {}, running: false }), NOW, 0)).toEqual({ said: '○ stopped', tone: 'muted', act: 'run' });
    // A draft has neither.
    expect(headOf(teamAt({ ...view, items: {}, running: false, draft: true }), NOW, 0)).toEqual({ said: '○ draft', tone: 'muted', act: null });
  });

  it('ends what starts a team with Start once saved, and a draft with its first run once saved', () => {
    const view = (on: unknown[], draft = false): any => ({ weave: 'r', running: !draft, draft, team: { on }, items: {}, staged: [], cards: [], agents: [] });
    expect(teamAt(view([{ at: '06:30', zone: 'Asia/Ho_Chi_Minh' }])).then).toBe('or Start');
    expect(teamAt(view([{ at: '06:30Z' }], true)).then).toBe('first run at 06:30 once saved');
    expect(teamAt(view([{ every: '2h' }], true)).then).toBe('first run in 2 h once saved');
    expect(teamAt(view([{ watch: 'tools/board' }])).then).toBe(null);
    expect(teamAt(view([])).then).toBe(null);
    expect(teamAt({ ...view([{ every: '2h' }]), trial: true }).then).toBe(null);
  });

  it('counts a proposal nowhere the person is asked', () => {
    const view = delivery();
    expect(needsYou(view)).toBe(2);
    view.staged = [];
    view.cards = [view.cards[1]];
    expect(needsYou(view)).toBe(0);
    expect(teamRow(view)).toMatchObject({ said: 'working', saidTone: 'muted' });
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
    expect(team.rows.map((r) => r.state?.said)).toEqual(['● deciding', '■ 2 asks', '○ not asked yet', '■ waits for you']);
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

  it('lists every run, newest first: its state and its time', () => {
    const team = teamAt(delivery());
    expect(team.work.map((x) => [x.title, x.status, x.tone, x.over, x.when])).toEqual([
      ['Retention job', '● working', 'teal', false, 'Today 09:00'],
      ['Fill check skip', '✓ done', 'teal', true, 'Yesterday 09:00'],
      // Its staged step is a leaf not read yet.
      ['Missing PROD stop', '■ asks', 'amber', false, 'Nov 28 09:15'],
    ]);
    const more = delivery();
    more.work[0].at_work = 4;
    expect([teamAt(more).work[0].status, teamAt(more).work[0].tone]).toEqual(['● 4 at work', 'teal']);
    more.work[1].state = 'trial';
    expect([teamAt(more).work[1].status, teamAt(more).work[1].tone]).toEqual(['ended', 'muted']);
  });

  it("says each run's stage: its steps in the order sent, side by side or one after another, then what comes next", () => {
    const view = delivery();
    view.work[0].stage = [
      [{ agent: 'scout', mark: 'done', copies: 1 }],
      [{ agent: 'analyst', mark: 'working', copies: 3 }, { agent: 'pricer', mark: 'done', copies: 1 }, { agent: 'listener', mark: 'working', copies: 1 }],
    ];
    view.work[0].next = { agent: 'designer', after: ['analyst'], why: 'after' };
    const text = (g: { text: string }[][]) => g.map((x) => x.map((e) => e.text).join(' · ')).join(' › ');
    const [round, ready, first] = teamAt(view).work;
    expect(text(round.stage)).toBe('scout ✓ › analyst ● ×3 · pricer ✓ · listener ● › designer ◌ after analyst');
    expect(round.stage[1].map((e) => e.tone)).toEqual(['teal', 'muted', 'teal']);
    // A phone counts the steps done, once there are two, and names what comes next alone.
    expect(text(round.phone)).toBe('✓ 2 › analyst ● ×3 · listener ● › designer ◌');
    expect(text(first.stage)).toBe('builder ● › promoter ◌ next');
    expect(text(ready.stage)).toBe('reviewer ✓');
    // A step that failed.
    view.work[2].stage = [[{ agent: 'builder', mark: 'failed', copies: 1 }]];
    expect(teamAt(view).work[2].stage[0][0]).toEqual({ text: 'builder ■', tone: 'amber' });
  });

  it('says of work done its result, how each was read, and on its row what you decided', () => {
    const view = delivery();
    expect(teamAt(view).work[1]).toMatchObject({ done: true, said: { by: 'lead', when: 'Yesterday 11:02', text: 'ready, the reviewer found nothing wrong' }, now: null, before: [] });
    expect(endedOf(teamAt(view).work[1]).map((e) => e.text)).toEqual(['Yesterday 09:00']);
    const read = { eval: 'evl_1', at: at(29, 10), found: '1 found', clear: false, seal: 'rejected · broke something', decision: 'rejected' };
    view.evals = { ask_2: { now: read, before: [{ ...read, eval: 'evl_0', at: at(28, 9) }] } };
    const x = teamAt(view).work[1];
    expect(endedOf(x)).toEqual([{ text: 'rejected', tone: 'faint' }, { text: '1 found', tone: 'amber' }, { text: 'Yesterday 09:00', tone: 'faint' }]);
    expect(x.before.map((e) => [e.eval, e.when])).toEqual([['evl_0', 'Nov 28 09:00']]);
    view.evals.ask_2.now = { ...read, clear: true, found: 'nothing found', seal: null, decision: null };
    expect(endedOf(teamAt(view).work[1])[0]).toEqual({ text: 'nothing found', tone: 'faint' });
  });

  it('says of work not done why, in the words of the agent that last spoke of it', () => {
    const view = delivery();
    view.work[1] = { ...view.work[1], state: 'not_done', stage: [[{ agent: 'builder', mark: 'done', copies: 1 }]], last: { agent: 'reviewer', said: '2 prices still have no source\nSee it.' } };
    const x = teamAt(view).work[1];
    expect([x.status, x.tone, x.over, x.done]).toEqual(['□ not done', 'red', true, false]);
    expect(x.stage.at(-1)).toEqual([{ text: 'reviewer: 2 prices still have no source', tone: 'muted' }]);
  });

  it('folds away all but the newest three that are over, but what asks the person', () => {
    const view = delivery();
    for (let n = 1; n <= 5; n++) {
      view.items[`old_${n}`] = { state: 'ready', at: at(20 - n, 9), steps: [] };
      view.work.push({ item: `old_${n}`, state: 'done', over: true, at_work: 0, stage: [], next: null, wake: null });
    }
    view.cards.push({ id: 'delivery/c-9', kind: 'stalled', item: 'old_5', pane: 2, at: NOW });
    expect([...earlierOf(teamAt(view))]).toEqual(['old_3', 'old_4']);
  });

  it('says an agent as its file has it', () => {
    const view = delivery();
    view.agents[1] = { ...view.agents[1], body: 'You fix.', execution: { title: 'Claude Code', effort: 'high' } };
    expect(memberOf(view, 'builder')).toEqual({ name: 'builder', app: 'Claude Code · effort high', file: 'agents/builder.md', body: 'You fix.' });
    expect(memberOf(view, 'nobody')).toBeNull();
  });

  it('says what an agent asks, as the agent asks it', () => {
    const view = { ...delivery(), staged: [], cards: [{ id: 'delivery/c-2', kind: 'asks_you', agent: 'builder', item: 'ask_1', pane: 2, at: at(30, 11) }] };
    const asking = teamOf(view, titles, NOW, 0, (pane) => (pane === 2 ? 'asks to run git push' : null)).asks[0];
    expect([asking.title, asking.bell, asking.act]).toEqual(['builder asks to run git push', 'Asks to run git push', 'open']);
    expect(teamAt(view).asks[0].title).toBe("builder's agent app asks you");
  });

  it('names a work by its own title, and each agent it was given to once, with its tries', () => {
    const view = delivery();
    view.items.ask_3.title = 'Round · Nov 30';
    view.work[0].assigned = [
      { agent: 'scout', app: 'Codex', state: 'done', said: 'Found 3 rivals\nmore', reported_at: at(30, 9, 20), try: 1, session: { harness: 'codex', session: 's_1' } },
      { agent: 'analyst', app: 'Grok Build', state: 'failed', title: 'Write the reports', failed: 1, failed_at: [at(30, 11, 31)], cause: 'API error 529', try: 1 },
      { agent: 'listener', app: 'Claude Code', state: 'working', title: 'Read the threads', try: 2, sent_at: at(30, 11, 20), failed_at: [at(29, 11, 58)], pane: 6 },
      { agent: 'designer', app: 'Claude Code', state: 'queued', after: ['a', 'b', 'c'] },
      { agent: 'pricer', app: 'Codex', state: 'done', said: 'Found 12', times: 3, reported_at: at(30, 10), try: 1 },
    ];
    const x = teamAt(view).work[0];
    expect([x.title, x.when, stepsDone(x)]).toEqual(['Round · Nov 30', 'Today 09:00', '2 of 5 steps done']);
    expect(x.given.map((g) => [g.agent, g.text, g.asides, g.pane, g.session])).toEqual([
      ['scout', 'Found 3 rivals', ['Codex · done 09:20'], null, 'codex/s_1'],
      ['analyst', 'Write the reports', ['Grok Build · 1 failed 11:31, API error 529'], null, null],
      ['listener', '● Read the threads', ['Claude Code · try 2, since 11:20', 'Try 1 stopped before finishing, Yesterday 11:58'], 6, null],
      ['designer', 'waits for all 3', ['Claude Code'], null, null],
      ['pricer', 'Found 12', ['Codex · 3 times, done 10:00'], null, null],
    ]);
    view.work[0].stage = [[{ agent: 'listener', mark: 'working', copies: 1, try: 2 }]];
    expect(teamAt(view).work[0].stage[0][0].text).toBe('listener ● try 2');
  });

  it('keeps a read notice with its button and no ✕, and counts it nowhere', () => {
    const view = delivery();
    view.cards[0].read = true;
    const team = teamAt(view);
    expect(team.asks.map((n) => [n.type, n.act, n.dismiss, n.read])).toEqual([
      ['staged', 'send', false, false],
      ['exited', 'open', false, true],
    ]);
    expect(team.needs).toBe(1);
    // A staged step read counts no more; it keeps its Send.
    view.staged[0].read = true;
    expect([needsYou(view), teamAt(view).asks[0].act, teamRow(view).said]).toEqual([0, 'send', 'working']);
    expect(teamAt(view).work[2].status, 'every leaf read: it works').toBe('● working');
  });

  it('says how many ask on a row of the unread only', () => {
    const view = delivery();
    view.staged = [];
    view.cards = [
      { id: 'delivery/c-4', kind: 'exited', item: 'ask_1', pane: 2, last: '…', at: at(30, 11, 20) },
      { id: 'delivery/c-6', kind: 'unproven', step: 'ask_3', pane: 3, at: at(30, 10, 50) },
    ];
    expect(teamAt(view).rows[1].state?.said).toBe('■ 2 asks');
    view.cards[0].read = true;
    expect(teamAt(view).rows[1].state?.said).not.toBe('■ 2 asks');
  });

  it('names whom each is about, for the bell', () => {
    const view = delivery();
    view.cards.push({ id: 'delivery/c-3', kind: 'lead_gone', at: at(30, 11, 22) }, { id: 'delivery/c-7', kind: 'watch_failed', watch: 'tools/board', why: 'no', at: at(30, 10) });
    expect(teamAt(view).asks.map((n) => [n.type, n.who, n.bell, n.at])).toEqual([
      ['staged', 'promoter', 'Send the next step?', at(30, 11, 40)],
      ['lead_gone', 'lead', 'Stopped and could not restart', at(30, 11, 22)],
      ['watch_failed', null, 'Watching tools/board failed', at(30, 10)],
      ['exited', 'builder', 'Stopped twice', at(29, 18, 2)],
    ]);
  });

  it("opens the coach's screen from its cards: it failed twice, or two Undos turned it off on its own", () => {
    const view = { ...delivery(), staged: [] };
    view.agents.push({ name: 'mentor', role: 'coach', state: 'idle', panes: [], file: 'agents/mentor.md', execution: { title: 'Claude Code' } });
    view.cards = [
      { id: 'delivery/c-12', kind: 'coach_off', at: at(30, 11, 50) },
      { id: 'delivery/c-13', kind: 'coach_failed', text: 'agents/lead.md does not read', at: at(30, 11, 40) },
      { id: 'delivery/c-14', kind: 'coach_held', text: 'a hook refused', at: at(30, 11, 30) },
    ];
    expect(teamAt(view).asks.map((n) => [n.title, n.about, n.act, n.dismiss, n.who, n.under])).toEqual([
      ['Two changes undone: it no longer coaches on its own', '', 'coach', true, 'mentor', null],
      ["The coach's change did not read, twice", 'agents/lead.md does not read', 'coach', true, 'mentor', null],
      ["The coach did not start: Git did not commit the team's files", 'a hook refused', 'coach', true, 'mentor', null],
    ]);
    expect(needsYou(view)).toBe(3);
  });

  it('says stopped of work its team stopped before it was ready', () => {
    const view = { ...delivery(), running: false, staged: [] };
    view.work[2].state = 'stopped';
    const x = teamAt(view).work.find((i) => i.item === 'ask_1')!;
    expect([x.status, x.tone]).toEqual(['□ stopped', 'muted']);
  });

  it('puts a failed step under its work with Resume, the lead\'s at the top, and holds the team', () => {
    const view = { ...delivery(), held: true, staged: [] };
    view.work[0].state = 'held';
    view.work[2].state = 'held';
    view.items.ask_3.steps[0].cause = 'API error 529, overloaded';
    view.cards = [
      { id: 'delivery/c-10', kind: 'failed', item: 'ask_3', step: 'ask_3', pane: 3, why: 'exited', at: at(30, 11, 30) },
      { id: 'delivery/c-11', kind: 'failed', item: null, step: null, pane: 1, why: 'the lead could not start', at: at(30, 11, 20) },
    ];
    const team = teamAt(view);
    expect(team.standing).toBe('held');
    expect(team.asks.map((n) => [n.title, n.about, n.act, n.dismiss, n.bell, n.who])).toEqual([
      ["builder's step failed: the team is held", 'API error 529, overloaded', 'resume', true, 'Stopped, and the team waits for it', 'builder'],
      ["lead's step failed: the team is held", 'the lead could not start', 'resume', true, 'Stopped, and the team waits for it', 'lead'],
    ]);
    expect(under(team)).toEqual(['work Retention job', 'top']);
    expect(needsYou(view)).toBe(2);
    // Held: a work with leaves not read says how many; one with none says held.
    expect(team.work.map((x) => [x.title, x.status, x.tone])).toEqual([
      ['Retention job', 'held · 1 ask', 'amber'],
      ['Fill check skip', '✓ done', 'teal'],
      ['Missing PROD stop', '◌ held', 'muted'],
    ]);
    expect(teamRow(view)).toMatchObject({ shape: '■', tone: 'amber', said: '■ 2' });
    // The agent whose step failed says so in its row; what a held work does next waits, held.
    view.rows.rows[1].mark = 'needs_you';
    expect(teamAt(view).rows[1].state?.said).toBe('■ 1 failed');
    expect(teamAt(view).work[0].stage.at(-1)).toEqual([{ text: 'reviewer ◌ held', tone: 'muted' }]);
    // Between its turns, the lead of a running team is idle, with no dot.
    view.rows.rows[0].mark = null;
    expect([teamAt(view).rows[0].state?.said, teamAt(view).rows[0].dot]).toEqual(['○ ready', null]);
  });

  it('says a work waits for a wake: pending until its soonest, unless something asks the person', () => {
    const view = { ...delivery(), wakes: [{ item: 'ask_3', at: at(30, 15), text: 'check the store' }, { item: 'ask_3', at: at(30, 14, 30), text: 'again' }] };
    view.work[0] = { ...view.work[0], state: 'pending', wake: at(30, 14, 30), next: null };
    const team = teamAt(view);
    expect(team.work.map((x) => [x.status, x.tone])).toEqual([['◆ pending · 14:30', 'orange'], ['✓ done', 'teal'], ['■ asks', 'amber']]);
    // Its stage ends with what it waits for.
    expect(team.work[0].stage.at(-1)).toEqual([{ text: 'again', tone: 'muted' }]);
    view.work[2] = { ...view.work[2], state: 'pending', wake: at(30, 13) };
    expect(teamAt(view).work[2].status, 'its staged step needs you first').toBe('■ asks');
  });

  it('says a team that stops, in its head and in the tree', () => {
    const view = { ...delivery(), stopping: true, staged: [], cards: [], work: [] };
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
    expect(teamAt(view).starts.map((x) => x.text)).toEqual(['watches tools/merges · next in 3 min', 'every day · next at 21:00', 'every 7 days · next in 3 days']);
    expect(teamAt({ ...view, running: false }).starts.map((x) => x.text)).toEqual(['watches tools/merges', 'every day', 'every 7 days']);
  });

  it('reads its settings from team.md: its Eval and its coach on their own, each off unless set', () => {
    expect(teamAt(delivery()).settings).toEqual({ auto_eval: false, auto_coach: false });
    expect(teamAt({ weave: 'x', team: { auto_eval: true, auto_coach: true } }).settings).toEqual({ auto_eval: true, auto_coach: true });
    expect(teamAt({ weave: 'x' }).settings).toEqual({ auto_eval: false, auto_coach: false });
  });

  it('says in the tree how it stands, what needs you, its coach coaching, and that a pane changes it', () => {
    expect(teamRow(delivery())).toEqual({ shape: '●', tone: 'teal', said: '■ 2', saidTone: 'amber' });
    expect(teamRow({ ...delivery(), staged: [], cards: [], work: [] }).said).toBe('working');
    // An agent of its that asks its person waits for them too, until they read it.
    const asks = { id: 'c-9', kind: 'asks_you', agent: 'reviewer', pane: 4, text: 'Allow it?', at: 0 };
    expect(teamRow({ ...delivery(), staged: [], cards: [asks], work: [] }).said).toBe('■ 1');
    expect(teamRow({ ...delivery(), staged: [], cards: [{ ...asks, read: true }], work: [] }).said).toBe('working');
    expect(teamRow(delivery(), true)).toEqual({ shape: '?', tone: 'muted', said: 'unknown', saidTone: 'muted' });
    expect(teamRow({ ...delivery(), staged: [], cards: [], work: [], coach: { round: true } }).said).toBe('coaching');
    expect(teamRow({ ...delivery(), staged: [], cards: [], work: [], making: { pane: 9, kind: 'change', files: {}, ready: false } }).said).toBe('changing');
    expect(teamRow({ weave: 'r', running: false })).toEqual({ shape: '□', tone: 'muted', said: 'stopped', saidTone: 'muted' });
  });

  it('says in the tree that a team never saved is a draft, and that a test round runs it', () => {
    const making = { pane: 4, kind: 'new', files: { 'team.md': 'new' }, ready: false, testing: false };
    expect(teamRow({ weave: 'fresh', running: false, draft: true, making })).toEqual({ shape: '○', tone: 'muted', said: 'draft', saidTone: 'muted' });
    expect(teamRow({ ...delivery(), running: false, draft: true, test: { ...delivery(), trial: true }, making: { ...making, testing: true } })).toEqual({ shape: '●', tone: 'teal', said: 'testing', saidTone: 'muted' });
    // A team at work goes on beside its test round.
    expect(teamRow({ ...delivery(), staged: [], cards: [], test: { ...delivery(), trial: true } }).said).toBe('working');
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
      ['lead', 'lead', 'Claude Code', 'hands out each step', null, 1],
      ['step', 'builder', 'Claude Code', '', 'working', 3],
      ['step', 'reviewer', 'Codex', 'findings back to builder', 'ring', null],
      ['step', 'promoter', 'Claude Code', '', 'needs_you', null],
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
    expect([rows[3].app, rows[3].missing, rows[3].dot, rows[3].state]).toEqual(['being written…', true, 'ring', null]);
  });

  it('in a test round: what the lead decided, and what started it', () => {
    const view = { ...delivery(), trial: true, lead: { pane: 1, since: at(30, 10, 31) } };
    const rows = teamAt(view).rows;
    expect(rows[0].note).toBe('decided: sent it back to builder, a test fails');
    expect(teamAt(view).starts[0].text).toBe('started by Test · 10:31');
  });

  it('counts every run a row is on: at work on several, queued after a step', () => {
    const view = delivery();
    view.rows.rows[2] = { ...view.rows.rows[2], queued: [{ item: 'ask_3', why: 'after', after: ['builder'] }] };
    view.rows.rows[0] = { ...view.rows.rows[0], items: ['ask_3', 'ask_1'] };
    const rows = teamAt(view).rows;
    expect(rows.map((r) => [r.name, r.state?.said, r.state?.phone, r.on])).toEqual([
      ['lead', '● deciding', undefined, 'Retention job, Missing PROD stop'],
      ['builder', '● 2 working', '● 2', 'Missing PROD stop, Retention job'],
      ['reviewer', '◌ queued', undefined, 'Retention job · after builder'],
      ['promoter', '■ waits for you', undefined, ''],
    ]);
  });

  it('says how long a row has been at work, and a run with one step at work', () => {
    const view = delivery();
    view.items.ask_1.steps = [{ id: 'ask_1', agent: 'builder', pane: 2, state: 'delivered', sent_at: NOW - 12 * MIN }];
    view.items.ask_3.steps = [
      { id: 'ask_9', agent: 'builder', pane: 3, state: 'reported', sent_at: NOW - 5 * HOUR, reported_at: NOW - 4 * HOUR },
      { id: 'ask_3', agent: 'builder', pane: 3, state: 'delivered', sent_at: NOW - 4 * MIN },
    ];
    const team = teamAt(view);
    // The longest at work.
    expect(team.rows[1].on).toBe('Missing PROD stop, Retention job · 12m');
    expect(team.work[0].status).toBe('● working · 4m');
    view.items.ask_3.steps[1].sent_at = NOW - 3 * HOUR;
    expect(teamAt(view).work[0].status).toBe('● working · 3h');
    view.items.ask_3.steps[1].sent_at = NOW - 50 * HOUR;
    expect(teamAt(view).work[0].status).toBe('● working · 2d');
  });

  it('says the coach last, joined to nothing and with no dot: its last change, and what it is doing', () => {
    const view = delivery();
    view.agents.push({ name: 'coach', role: 'coach', state: 'idle', panes: [7], execution: { title: 'Claude Code', effort: 'high' } });
    view.rows.rows.push(row('coach', 'coach', { app: 'Claude Code', pane: 7 }));
    view.coach = { pane: 7, round: false, changes: [{ commit: 'a1', line: 'x', at: at(28, 10) }, { commit: 'b2', line: 'y', at: at(29, 10) }] };
    view.cards = view.cards.filter((c: View) => c.kind !== 'proposal');
    const team = teamAt(view);
    expect(team.rows.at(-1)).toMatchObject({ kind: 'coach', name: 'coach', app: 'Claude Code · effort high', on: 'last change Yesterday', state: { said: '○ ready', tone: 'teal' }, dot: null, pane: 7 });
    expect(team.edges.some((e) => e.to === 4)).toBe(false);
    view.coach.round = true;
    expect(teamAt(view).rows.at(-1)?.state?.said).toBe('● coaching');
    view.cards.push({ id: 'delivery/c-8', kind: 'proposal', line: 'z', edits: [] });
    expect(teamAt(view).rows.at(-1)?.state?.said).toBe('● proposing');
  });
});

describe('an agent a team runs for each of many', () => {
  const one = (n: number, more: Record<string, unknown>) => ({ kind: 'step', agent: 'analyst', name: `analyst.${n}`, app: 'Codex', for_each: 'stock', lane: n - 1, after: [], ...more });
  const view = () => ({
    weave: 'picks', running: true, team: { steps: [{ agent: 'analyst', for_each: 'stock' }] }, items: { r: { title: 'Today', state: 'working', steps: [] } }, cards: [], staged: [],
    agents: [{ name: 'analyst', state: 'working', panes: [5, 6, 7] }],
    rows: { edges: [], lanes: 3, panes: [{ agent: 'analyst', name: 'analyst.2', pane: 6, item: 'r', mark: 'working' }], rows: [
      one(1, { mark: 'working', pane: 5, at_work: 1, items: ['r'], title: 'NVDA', sent_at: NOW - 4 * 60_000 }),
      one(2, { mark: 'working', pane: 6, at_work: 1, items: ['r'], title: 'AMD', sent_at: NOW - 3 * 60_000, on: 'r' }),
      one(3, { mark: 'reported', pane: 7, title: 'TSLA' }),
    ] },
    work: [],
  } as Record<string, any>);

  it('is a row for each: its own name, words, state and pane', () => {
    const rows = teamAt(view()).rows.map((r) => [r.name, r.agent, r.on, r.state?.said, r.pane]);
    expect(rows).toEqual([
      ['analyst.1', 'analyst', 'NVDA · 4m', '● working', 5],
      ['analyst.2', 'analyst', 'AMD · Today · 3m', '● working', 6],
      ['analyst.3', 'analyst', 'TSLA', '✓ reported', 7],
    ]);
    // Where it has one line, what it does itself is what it has room for.
    expect(teamAt(view()).rows.map((r) => [r.app, r.brief])[0]).toEqual(['Codex · ↻ for each stock', 'Codex']);
    expect(teamPaneName(teamOfPane([view()], 6)!)).toBe('picks · analyst.2');
  });

  it('stands together on its own page: one that needs the person first, else how many work', () => {
    const v = view();
    expect(stateOfAgent(teamAt(v), 'analyst')?.said).toBe('● 2 working');
    v.rows.rows[2] = one(3, { mark: 'needs_you', needs: 'failed', title: 'TSLA' });
    expect(teamAt(v).rows[2].state?.said).toBe('■ failed');
    expect(stateOfAgent(teamAt(v), 'analyst')?.said).toBe('■ failed');
  });
});

describe("the rows' lines", () => {
  // The lead; scout; then analyst, pricer and listener side by side; designer waits for the three; critic's findings go
  // back to designer; then the coach.
  const lanes = [null, 0, 0, 1, 2, 0, 0, 0].map((lane) => ({ lane: lane ?? 0 }));
  const edges = [
    [1, 2], [1, 3], [1, 4], [2, 5], [3, 5], [4, 5], [5, 6],
  ].map(([from, to]) => ({ from, to, back: false })).concat([{ from: 6, to: 5, back: true }]);
  const { paths, width } = linesOf(lanes, edges, 3, PAGE);
  const d = paths.map((p) => p.d);

  it('goes straight down within a lane', () => {
    expect(d.slice(0, 1)).toEqual(['M18 60 V100']);
    expect(d).toContain('M18 220 V260');
  });

  it('bends out at once to a later lane (a fork), and in at the end to an earlier one (a join)', () => {
    expect(d.slice(1, 3)).toEqual(['M18 60 L34 76 V140', 'M18 60 L50 76 V180']);
    expect(d.slice(3, 6)).toEqual(['M18 100 V220', 'M34 140 V204 L18 220', 'M50 180 V204 L18 220']);
  });

  it('stands many lanes closer together, so the names keep their place', () => {
    const many = (n: number, g: typeof PAGE) => {
      const row = Array.from({ length: n }, (_, lane) => ({ lane }));
      return linesOf([{ lane: 0 }, ...row], row.map((_, i) => ({ from: 0, to: i + 1, back: false })), n, g).width;
    };
    expect(many(6, PAGE)).toBe(108);
    expect(many(30, PAGE)).toBe(108);
    expect(many(30, PHONE)).toBe(66);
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

describe("the coach's screen", () => {
  function coached(): Record<string, any> {
    const view = delivery();
    view.agents.push({ name: 'coach', role: 'coach', state: 'idle', panes: [7], execution: { title: 'Claude Code', effort: 'high' } });
    view.rows.rows.push(row('coach', 'coach', { app: 'Claude Code', pane: 7 }));
    view.coach = {
      pane: 7, round: false, at: at(28, 10), reads_from: 0,
      issues: [{ text: 'a stall is counted twice', at: at(29, 9) }],
      changes: [
        { commit: 'c1', line: 'listener reads Discord too', at: at(22, 10), undone: true, undone_at: at(24, 10), before: {}, after: { stall: 2 } },
        { commit: 'c3', line: 'analyst reads the patch notes first', at: at(28, 10), undone: false, before: { send_back: 1, stall: 4 }, after: { stall: 1 } },
        { commit: 'c2', line: 'critic checks one rival at a time', at: at(25, 10), undone: false, before: { send_back: 5 }, after: { send_back: 2 } },
      ],
    };
    view.went_wrong = [
      { kind: 'send_back', count: 3, cases: [
        { item: 'ask_3', agent: 'critic', step: 'ask_9', text: null, at: at(29, 10) },
        { item: 'ask_1', agent: 'pricer', step: 'ask_8', by: 'critic', text: 'a price with no source\nmore', at: at(30, 10) },
        { item: 'ask_1', agent: 'critic', step: 'ask_7', text: null, at: at(29, 11) },
      ] },
      { kind: 'stall', count: 1, cases: [{ item: 'ask_3', agent: 'analyst', step: null, text: null, at: at(30, 9) }] },
    ];
    return view;
  }
  const coachAt = (view: Record<string, any>) => coachOf(view, titles, NOW, 0);

  it('says what went wrong since its last round, the largest first, and the defects only Weft can fix', () => {
    const c = coachAt(coached());
    expect([c.name, c.about, c.pane, c.since]).toEqual(['coach', 'coach · Claude Code · effort high · learns from what went wrong and your decisions', 7, 'WHAT WENT WRONG · SINCE NOV 28']);
    expect(c.sinceDay).toBe('Nov 28');
    // Named by its newest case: its words, else its run's title.
    expect(c.wrong.map((x) => [x.kind, x.title, x.about, x.count])).toEqual([
      ['send_back', 'critic sent back', 'a price with no source', 3],
      ['stall', 'analyst stalled', 'Retention job', 1],
      [null, 'Weft: a stall is counted twice', 'Yesterday 09:00', null],
    ]);
    // Each time, newest first: whom, when, what was said, and the work.
    expect(c.wrong[0].cases.slice(0, 2)).toEqual([
      { by: 'pricer', when: 'Today 10:00', text: 'a price with no source', item: 'ask_1', title: 'Missing PROD stop' },
      { by: 'critic', when: 'Yesterday 11:00', text: 'Missing PROD stop', item: 'ask_1', title: 'Missing PROD stop' },
    ]);
    // While its round runs, since what it reads from; the first time, all of it.
    const round = coached();
    round.coach.round = true;
    expect(coachAt(round).since).toBe('WHAT WENT WRONG');
  });

  it('says its proposed change, and every change newest first with what it did since; an undone one says so', () => {
    const c = coachAt(coached());
    expect(c.proposal).toEqual({ id: 'delivery/c-8', line: 'builder runs the tests before it hands back', when: 'Today 08:00', edits: [{ file: 'agents/builder.md', lines: [['+', 'Run the tests before you hand back.']] }], testing: false });
    expect(c.state).toBe('proposing');
    // While its test round runs.
    const tested = coached();
    tested.cards.find((x: View) => x.kind === 'proposal').testing = true;
    expect(coachAt(tested).proposal?.testing).toBe(true);
    expect(c.changes.map(({ when: _, edits: __, ...x }) => x)).toEqual([
      { commit: 'c3', line: 'analyst reads the patch notes first', about: 'Nov 28 · stalls since: 4 → 1', undone: false },
      { commit: 'c2', line: 'critic checks one rival at a time', about: 'Nov 25 · send-backs since: 5 → 2', undone: false },
      { commit: 'c1', line: 'listener reads Discord too', about: 'Nov 22 · undone Nov 24', undone: true },
    ]);
    const none = coached();
    none.cards = [];
    none.coach.round = true;
    expect([coachAt(none).proposal, coachAt(none).state]).toEqual([null, 'coaching']);
  });
});

describe('making or changing a team', () => {
  it('starts the agent on a new team, or on the team it changes', () => {
    expect(makeVerb('claude')).toEqual({ verb: 'make', harness: 'claude' });
    expect(makeVerb('codex', 'game-research')).toEqual({ verb: 'make', harness: 'codex', name: 'game-research' });
  });

  it('shows the panel of the pane a view names, its files team.md first, Test and Save once the team reads', () => {
    const view = { ...delivery(), making: { pane: 5, kind: 'new', files: { 'agents/lead.md': 'new', 'team.md': 'new', 'agents/checker.md': 'gone' }, folder: '.fab7/weaves/delivery', ready: false } };
    const p = makingOf([view], [], 'studio', 5)!;
    expect([p.kind, p.ready, p.testing, p.name]).toEqual(['new', false, false, 'delivery']);
    // Each opens where it is in the project; one taken out opens nothing.
    expect(p.files.map((f) => [f.file, f.word, f.tone, f.path])).toEqual([
      ['team.md', '✓', 'teal', '.fab7/weaves/delivery/team.md'],
      ['agents/lead.md', '✓', 'teal', '.fab7/weaves/delivery/agents/lead.md'],
      ['agents/checker.md', 'removed', 'muted', null],
    ]);
    view.making.ready = true;
    expect(makingOf([view], [], 'studio', 5)!.ready).toBe(true);
    (view.making as Record<string, unknown>).testing = true;
    expect(makingOf([view], [], 'studio', 5)!.testing).toBe(true);
    expect(makingOf([view], [], 'studio', 6)).toBeNull();
  });

  it('lists every file of the team: one the pane left the same has no mark and still opens', () => {
    const view = { ...delivery(), making: { pane: 5, kind: 'change', files: { 'team.md': 'same', 'agents/lead.md': 'changed', 'agents/builder.md': 'same' }, folder: '.fab7/weaves/delivery', ready: true } };
    const p = makingOf([view], [], 'studio', 5)!;
    expect(p.files.map((f) => [f.file, f.word, f.tone, f.path])).toEqual([
      ['team.md', '', 'plain', '.fab7/weaves/delivery/team.md'],
      ['agents/lead.md', 'changed', 'accent', '.fab7/weaves/delivery/agents/lead.md'],
      ['agents/builder.md', '', 'plain', '.fab7/weaves/delivery/agents/builder.md'],
    ]);
  });

  it('counts a file the pane left the same as unchanged', () => {
    const change = (state: string) => teamAt({ ...delivery(), making: { pane: 5, kind: 'change', files: { 'team.md': state }, folder: '.fab7/weaves/delivery', ready: true } });
    expect(change('same').starts.map((x) => x.changed)).toEqual([false, false]);
    expect(change('changed').starts.map((x) => x.changed)).toEqual([true, true]);
  });

  it("lists a team's files for its page, team.md first, each where it is in the project", () => {
    const view = { ...delivery(), folder: '.fab7/weaves/delivery', files: [{ file: 'team.md', hash: 'a', text: '' }, { file: 'agents/lead.md', hash: 'b', text: '' }] };
    expect(teamAt(view).files).toEqual([
      { file: 'team.md', path: '.fab7/weaves/delivery/team.md' },
      { file: 'agents/lead.md', path: '.fab7/weaves/delivery/agents/lead.md' },
    ]);
    expect(teamAt({ ...view, folder: undefined }).files).toEqual([]);
  });

  it('shows an empty panel beside the pane this device made until a view names it', () => {
    const made = [{ project: 'studio', pane: 8, kind: 'change' as const, name: 'delivery' }];
    expect(makingOf([delivery()], made, 'studio', 8)).toEqual({ pane: 8, kind: 'change', view: null, name: 'delivery', files: [], ready: false, testing: false });
    expect(makingOf([delivery()], made, 'other', 8)).toBeNull();
  });

  it('shows beside its pane the test round, with a lead and agents of its own, and the files of the team', () => {
    const making = { pane: 5, kind: 'change', files: { 'team.md': 'changed' }, ready: true, testing: true };
    const round = { ...delivery(), trial: true, making };
    const shown = makingOf([{ ...delivery(), making, test: round }], [], 'weft', 5)!;
    expect([shown.view, shown.testing, shown.files.map((f) => f.file)]).toEqual([round, true, ['team.md']]);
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
