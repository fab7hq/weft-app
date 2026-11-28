// A team as its screens show it, from the machine's view of it; Save of what
// the person changed; and New team's steps. As Weft's desktop app.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { edit, parse, split, toJson } from '../src/frontmatter';
import {
  agentDraft, agentOfPane, agentSets, agentText, checked, headOf, marked, needText, newName, newTeam, newVerb,
  planPane, problemLine, saveAnswered, startVerb, teamDraft, teamOf, teamRow, teamSets, teamText, templatesOf,
  templateWords, trialMarked, trialRows, trialStaged, newTeamOn, writerHarness, teamsAsking,
} from '../src/weave';
import { use } from '../src/words';

beforeAll(() => use(JSON.parse(readFileSync('web/public/words.json', 'utf8'))));

/** A running team: a lead at work, a builder with two panes, a promoter with a step staged, and two cards. */
function delivery(): Record<string, any> {
  return {
    weave: 'delivery', running: true,
    team: {
      does: 'Fixes the bugs assigned to you on your board', you_decide: 'each_step',
      on: [{ watch: 'tools/board', every: '10m', next: 120_000 }, { every: '30m', say: 'observation round', next: 720_000 }],
      limits: { silent_after: '10m' },
    },
    agents: [
      { name: 'lead', role: 'lead', state: 'working', panes: [1], execution: { title: 'Claude Code' }, output: { expect: 'a step for each agent' } },
      { name: 'builder', role: null, state: 'working', panes: [2, 3], execution: { title: 'Claude Code' }, output: { expect: 'a branch verified in DEV' } },
      { name: 'reviewer', role: null, state: 'idle', panes: [], execution: { title: 'Codex' }, output: { expect: 'what is wrong, or ready' } },
      { name: 'promoter', role: null, state: 'waits_for_you', panes: [], execution: { title: 'Claude Code' }, output: { expect: 'the fix in PROD' } },
    ],
    items: {
      ask_1: { state: 'working', steps: [{ ask: 'ask_1', agent: 'builder', pane: 2 }] },
      ask_2: { state: 'ready', steps: [{ ask: 'ask_2', agent: 'reviewer', pane: 4 }] },
      ask_3: { state: 'working', steps: [{ ask: 'ask_3', agent: 'builder', pane: 3 }] },
      ask_4: { state: 'sealed', steps: [] },
    },
    staged: [{ id: 'delivery/st-1', agent: 'promoter', item: 'ask_1', text: 'Promote the PROD stop fix\nto PROD.', why: 'you_decide' }],
    cards: [
      { id: 'delivery/c-1', kind: 'ready', item: 'ask_2', text: 'Checked in DEV' },
      { id: 'delivery/c-2', kind: 'plan_ready', item: 'ask_3', step: 'ask_3', agent: 'builder', plan: 'plans/retention.md' },
    ],
  };
}

const TITLES: Record<string, string> = { ask_1: 'Missing PROD stop', ask_2: 'Fill check skip', ask_3: 'Retention job' };
const titles = (item: string) => TITLES[item] ?? null;

describe('a team', () => {
  it('shows what needs you with its acts, and its work', () => {
    const team = teamOf(delivery(), titles, 0);
    expect([team.standing, team.needs]).toEqual(['working', 3]);
    expect(headOf(team)).toBe('Fixes the bugs assigned to you on your board · you decide each step');
    expect(team.rows.map((r) => [r.title, r.about, r.acts])).toEqual([
      ['Promote the PROD stop fix', 'promoter · Missing PROD stop', ['drop', 'edit', 'send']],
      ['Fill check skip is done', 'Checked in DEV', ['eval', 'seal']],
      ['A plan for Retention job', '', ['read_plan', 'change', 'build']],
    ]);
    expect(team.rows[0].text).toBe('Promote the PROD stop fix\nto PROD.');
    expect(team.rows[1].item).toBe('ask_2');
    expect(team.work.map((x) => [x.title, x.agent, x.status])).toEqual([
      ['Retention job', 'builder', 'needs you'],
      ['Fill check skip', 'reviewer ✓', 'done'],
      ['Missing PROD stop', 'builder', 'working'],
    ]);
  });

  it('says a trigger due after an hour by its time, and one days off by its days', () => {
    const hour = 3_600_000;
    const view = delivery();
    view.team.on = [
      { watch: 'tools/merges', every: '5m', next: 3 * 60_000 },
      { every: '1d', say: 'the day’s notes', next: 9 * hour },
      { every: '7d', say: 'the week’s notes', next: 71 * hour },
    ];
    // Now is midnight where the machine is, two hours from UTC.
    const team = teamOf(view, titles, 0, 2 * hour);
    expect(team.starts.map((x) => x.when)).toEqual(['next in 3 min', 'next at 11:00', 'next in 3 days', 'Ask']);
  });

  it('says what starts the work and each agent’s state', () => {
    const team = teamOf(delivery(), titles, 0);
    expect(team.starts.map((x) => [x.label, x.when])).toEqual([
      ['Watches tools/board', 'next in 2 min'],
      ['Every 30 min', 'next in 12 min'],
      ['You', 'Ask'],
    ]);
    expect([team.lead?.app, team.lead?.state]).toEqual(['Claude Code', { said: '● working', tone: 'teal' }]);
    expect(team.agents.map((a) => [a.name, a.state?.said, a.panes])).toEqual([
      ['builder', '● 2 working', 2],
      ['reviewer', '○ idle', 0],
      ['promoter', '■ waits for you', 0],
    ]);
  });

  it('offers Dismiss and Open on what went wrong, and turns its agents amber', () => {
    const view = delivery();
    view.staged = [];
    view.agents[0].state = 'stopped';
    view.agents[1].state = 'stopped_twice';
    view.agents[2].state = 'silent';
    view.cards = [
      { id: 'delivery/c-3', kind: 'lead_gone' },
      { id: 'delivery/c-4', kind: 'exited', item: 'ask_1', pane: 2, last: '…' },
      { id: 'delivery/c-5', kind: 'stalled', item: 'ask_2', step: 'ask_2', pane: 4 },
      { id: 'delivery/c-6', kind: 'unproven', step: 'ask_3', pane: 3 },
      { id: 'delivery/c-7', kind: 'watch_failed', watch: 'tools/board', why: 'gh: not logged in to github.com' },
      { id: 'delivery/c-8', kind: 'proposal', item: 'ask_4', diff: '--- a/agents/builder.md\n+++ b/agents/builder.md\n+Run the tests before you hand back.\n' },
    ];
    const team = teamOf(view, titles, 0);
    expect(team.standing).toBe('waits');
    expect(team.rows.map((r) => [r.title, r.about, r.acts])).toEqual([
      ['The lead stopped and could not restart', 'The team waits', ['start_again']],
      ['builder stopped twice', 'On Missing PROD stop', ['dismiss', 'open']],
      ['No news from reviewer for 10 min', 'On Fill check skip', ['dismiss', 'open']],
      ['A step may not have reached builder', 'On Retention job', ['dismiss', 'open']],
      ['Watching tools/board failed', 'gh: not logged in to github.com', ['dismiss']],
      ['The team can learn from your Seal', 'Run the tests before you hand back.', ['see_change', 'drop_proposal', 'accept']],
    ]);
    expect(team.rows[5].text).toContain('+Run the tests');
    expect([team.starts[0].failed, team.starts[0].when]).toEqual([true, '■ failed']);
    expect(team.lead?.state?.said).toBe('■ stopped');
    expect(team.agents.map((a) => a.state?.said)).toEqual(['■ may not have it', '■ no news for 10 min', '■ waits for you']);
  });

  it('of one agent, stopped, has no lead and says no state', () => {
    const team = teamOf({
      weave: 'release-notes', running: false,
      team: { does: 'Drafts the notes', you_decide: 'within_limits', on: [{ every: '1d', say: 'Do the day’s round.' }] },
      agents: [{ name: 'writer', state: 'stopped', panes: [], execution: { title: 'Codex' }, output: { expect: 'release notes' } }],
      items: {}, staged: [], cards: [],
    }, titles, 0);
    expect([team.title, team.standing, team.lead]).toEqual(['release notes', 'stopped', null]);
    expect(headOf(team)).toBe('Drafts the notes · within limits');
    expect(team.agents[0].state).toBeNull();
    expect([team.starts[0].label, team.starts[0].when]).toEqual(['Every day', 'every day']);
  });

  it('marks the agent whose file a check names', () => {
    const team = marked(teamOf(delivery(), titles, 0), [
      { file: 'agents/reviewer.md', check: 'skills', why: '…', fix: '…' },
      { file: 'team.md', check: 'mcp', why: '…', fix: '…' },
    ]);
    expect(team.agents[1].state?.said).toBe("■ can't use a skill");
    expect(team.agents[0].state?.said).toBe('● 2 working');
  });

  it('says in the tree how it stands and what needs you', () => {
    expect(teamRow(delivery())).toEqual({ shape: '●', tone: 'teal', said: '■ 3', saidTone: 'amber' });
    expect(teamRow({ ...delivery(), staged: [], cards: [] }).said).toBe('working');
    expect(teamRow({ weave: 'r', running: false })).toEqual({ shape: '○', tone: 'muted', said: 'stopped', saidTone: 'muted' });
  });

  it('reads a plan where its step wrote it, and finds an agent by its pane', () => {
    expect(planPane(delivery(), 'delivery/c-2')).toBe(3);
    expect(planPane(delivery(), 'delivery/c-9')).toBeNull();
    const agents = [{ agent: 'k1-12', project: 'studio' }, { agent: 'k1-3', project: 'studio' }, { agent: 'k2-3', project: 'other' }];
    expect(agentOfPane(agents, 'studio', 3)).toBe('k1-3');
    expect(agentOfPane(agents, 'studio', 2)).toBeNull();
  });
});

const TEAM_MD = '---\nname: delivery\ndoes: Takes issues from a board\nyou_decide: each_step\non:\n  - watch: tools/board\n    every: 10m\ndefaults:\n  harness: claude-code\n---\n\nKeep delivery moving.\n';
const BUILDER_MD = '---\nname: builder\ndoes: Ships one work item\nexecution:\n  route: goal\noutput:\n  expect: A branch in DEV\n---\n\nWork on a branch.\n';

function folder(): Record<string, any> {
  return {
    weave: 'delivery',
    files: [{ file: 'team.md', text: TEAM_MD, hash: 'h1' }, { file: 'agents/builder.md', text: BUILDER_MD, hash: 'h2' }],
    team: {
      does: 'Takes issues from a board', you_decide: 'each_step', starts_work: false,
      on: [{ watch: 'tools/board', every: '10m', next: 5 }],
      defaults: { harness: 'claude-code', model: null, effort: null, skills: null },
      limits: { agents_at_once: 2, steps_per_item: 4, silent_after: '10m' },
    },
    agents: [{
      name: 'builder', role: null, does: 'Ships one work item', file: 'agents/builder.md',
      input: { skills: [{ name: 'write-tests', ready: true }], tools: [], mcp: [] },
      execution: { harness: 'claude-code', model: null, effort: null, route: 'goal', repos: ['.'], needs_me: false },
      output: { expect: 'A branch in DEV' }, body: '\nWork on a branch.\n',
    }],
  };
}

/** A file's frontmatter as JSON, and its words. */
function readBack(text: string): [Record<string, unknown>, string] {
  const [front, body] = split(text)!;
  return [toJson(parse(front)) as Record<string, unknown>, body];
}

describe('NEEDS YOU', () => {
  it('counts each team that puts something in front of the person, project by project', () => {
    const all = {
      '/p': [{ weave: 'delivery', staged: [{}], cards: [{}, {}] }, { weave: 'research', staged: [], cards: [] }],
      '/q': [{ weave: 'docs', staged: [{}] }],
    };
    expect(teamsAsking(all)).toEqual([
      { project: '/p', weave: 'delivery', n: 3 },
      { project: '/q', weave: 'docs', n: 1 },
    ]);
  });
});

describe('Save', () => {
  it('writes team settings: only what changed, the rest as the file has it', () => {
    const d = teamDraft(folder())!;
    expect(d.read.base).toBe('h1');
    expect(teamSets(d, 'Takes issues from a board')).toEqual([]);
    expect(teamText(d, 'Takes issues from a board')).toBe(TEAM_MD);
    d.now.eachStep = false;
    d.now.atOnce = 3;
    d.now.on[0].every = '30m';
    d.now.on.push({ every: '1d', say: 'Look again.' });
    const [front, body] = readBack(teamText(d, 'Fixes the bugs on our board')!);
    expect(front).toEqual({
      name: 'delivery', does: 'Fixes the bugs on our board', you_decide: 'within_limits',
      on: [{ watch: 'tools/board', every: '30m' }, { every: '1d', say: 'Look again.' }],
      defaults: { harness: 'claude-code' }, limits: { agents_at_once: 3 },
    });
    expect(body.trim()).toBe('Keep delivery moving.');
  });

  it('writes an agent’s blocks, and never the team’s defaults', () => {
    const d = agentDraft(folder(), 'builder')!;
    expect(agentSets(d, 'Ships one work item', 'A branch in DEV')).toEqual([]);
    expect(agentText(d, 'Ships one work item', 'Work on a branch.', 'A branch in DEV')).toBe(BUILDER_MD);
    d.now.skills.push('deploy-dev');
    d.now.needsMe = true;
    d.now.route = null;
    const text = agentText(d, 'Ships one work item', 'Plan first.', 'A branch merged in DEV')!;
    expect(text).not.toContain('harness');
    const [front, body] = readBack(text);
    expect(front).toEqual({
      name: 'builder', does: 'Ships one work item',
      execution: { needs_me: true }, output: { expect: 'A branch merged in DEV' },
      input: { skills: ['write-tests', 'deploy-dev'] },
    });
    expect(body).toBe('\nPlan first.\n');
  });

  it('on a stale answer goes onto the text there now; a check says its problems', () => {
    const read = { file: 'team.md', text: TEAM_MD, base: 'h1' };
    expect(saveAnswered({ saved: true, file: 'team.md', hash: 'h9' }, read)).toEqual({ saved: true });
    const stale = saveAnswered({ saved: false, refused: 'stale', why: '…', file: 'team.md', text: 'now', hash: 'h3' }, read);
    expect(stale).toEqual({ saved: false, refused: { kind: 'stale', text: 'now' }, read: { file: 'team.md', text: 'now', base: 'h3' } });
    const problems = [{ file: 'agents/builder.md', line: 3, check: 'reads', why: 'no does', fix: 'add does' }];
    expect(saveAnswered({ saved: false, refused: 'check', problems }, read)).toEqual({ saved: false, refused: { kind: 'check', problems }, read });
    expect(problemLine(problems[0])).toBe('agents/builder.md:3 no does — add does');
  });

  it('keeps a file with no frontmatter that reads out of reach', () => {
    expect(edit('no frontmatter', [])).toBeNull();
    expect(edit('---\nkey: |\n  block\n---\n', [['key', 'x']])).toBeNull();
  });

  it('takes out a key, drops a mapping it emptied, and replaces the words', () => {
    const text = '---\nname: w\ndoes: d\ndefaults:\n  harness: codex\n---\n\nOld words.\n';
    expect(edit(text, [['defaults.harness', undefined]], 'New words. ')).toBe('---\nname: w\ndoes: d\n---\n\nNew words.\n');
  });

  it('quotes what would read as something else', () => {
    const text = edit('---\nname: w\n---\n', [['does', 'yes: really'], ['say', 'true'], ['n', '10'], ['e', ''], ['q', "it's"]])!;
    expect(toJson(parse(split(text)![0]))).toEqual({ name: 'w', does: 'yes: really', say: 'true', n: '10', e: '', q: "it's" });
  });
});

describe('New team', () => {
  it('names a team from its template or the person’s words', () => {
    const taken = ['delivery'];
    expect(newName('', 'software-delivery', taken)).toBe('delivery-2');
    expect(newName('', 'research', taken)).toBe('research');
    expect(newName('Fix the bugs assigned to me', null, taken)).toBe('fix-bugs');
    expect(newName('Draft the notes each day', 'self', taken)).toBe('draft-notes');
    expect(newName('', null, taken)).toBe('team');
  });

  it('offers the machine’s templates, then one agent', () => {
    expect(templatesOf(['research', 'software-delivery'])).toEqual(['research', 'software-delivery', 'self']);
    expect(templatesOf(undefined)).toEqual(['self']);
    expect(templateWords('research')).toEqual(['Research', 'Answers from sources, each source checked.']);
    expect(templateWords('ops-watch')).toEqual(['ops watch', '']);
  });

  it('① writes the folder from a template or for one agent, and the words as its need', () => {
    expect(newVerb('delivery', 'software-delivery')).toEqual({ verb: 'new', name: 'delivery', template: 'software-delivery', write: true });
    expect(newVerb('fix-bugs', null)).toEqual({ verb: 'new', name: 'fix-bugs', self: true, write: true });
    expect(newVerb('notes', 'self')).toEqual({ verb: 'new', name: 'notes', self: true, write: true });
    const need = needText(folder(), 'Fix the bugs on our board.')!;
    expect([need.read.base, readBack(need.text)[1]]).toEqual(['h1', '\nFix the bugs on our board.\n']);
    expect(needText(folder(), '  ')).toBeNull();
    expect(needText(undefined, 'words')).toBeNull();
  });

  it('② shows each agent’s trial step as it stands, its reply’s first line once it reported', () => {
    const view = {
      agents: [{ name: 'lead', role: 'lead' }, { name: 'builder' }, { name: 'reviewer' }, { name: 'observer' }, { name: 'promoter' }, { name: 'idle' }],
      items: {
        a0: { steps: [{ ask: 'a0', agent: 'builder', state: 'reported', why: null, reply: 'Built it.' }] },
        a1: { steps: [{ ask: 'a1', agent: 'builder', state: 'reported', why: 'test', reply: 'Read the repository.' }] },
        a2: { steps: [{ ask: 'a2', agent: 'reviewer', state: 'unproven', why: 'test', reply: null }] },
        a3: { steps: [{ ask: 'a3', agent: 'observer', state: 'delivered', why: 'test', reply: null }] },
        a4: { steps: [{ ask: 'a4', agent: 'idle', state: 'delivered', why: null, reply: null }] },
      },
      staged: [{ id: 'd/st-1', agent: 'promoter', text: '…', why: 'test' }],
    };
    const rows = trialRows(view);
    expect(rows.map((r) => [r.agent, r.mark, r.said])).toEqual([
      ['builder', '✓', 'Read the repository.'],
      ['reviewer', '■', 'may not have it'],
      ['observer', '●', 'working'],
      ['promoter', '○', 'waits for you'],
    ]);
    const team = trialMarked(teamOf({ ...delivery(), running: false, agents: [{ name: 'reviewer', panes: [] }] }, titles, 0), [], rows);
    expect(team.agents[0].state).toEqual({ said: "■ in the trial round", tone: 'amber' });
    expect(trialStaged({ staged: [{ id: 'd/st-1' }, 'd/st-2'] }, view)).toEqual(['d/st-1', 'd/st-2']);
    expect(trialStaged({ staged: [] }, view)).toEqual(['d/st-1']);
    expect(trialStaged(null, { staged: [{ id: 'd/st-3', why: 'each_step' }] })).toEqual([]);
    expect([newTeamOn('delivery').step, newTeamOn('delivery').name, newTeamOn(undefined).step]).toEqual([2, 'delivery', 1]);
  });

  it('③ runs the trial round once its check is clean, then starts, writing how you decide first', () => {
    const at3 = { ...newTeam(), step: 3 as const, name: 'delivery' };
    const clean = checked(at3, { ok: true, problems: [] });
    expect([clean.trial, clean.next.trial]).toEqual([true, { ok: true, answer: null }]);
    expect(checked(clean.next, { ok: true, problems: [] }).trial).toBe(false);
    const wrong = checked(at3, { ok: false, problems: [{ file: 'team.md' }] });
    expect([wrong.trial, wrong.next.problems]).toEqual([false, [{ file: 'team.md' }]]);
    expect(checked({ ...at3, step: 2 }, { ok: true, problems: [] }).trial).toBe(true);
    expect(checked({ ...at3, step: 1 }, { ok: true, problems: [] }).trial).toBe(false);

    expect(startVerb(at3, folder())).toEqual({ verb: 'start', name: 'delivery' });
    const within = startVerb({ ...at3, eachStep: false }, folder()) as Record<string, string>;
    expect([within.verb, within.file, within.base]).toEqual(['save', 'team.md', 'h1']);
    expect(readBack(within.text)[0].you_decide).toBe('within_limits');
  });

  it('writes the team with the lead’s agent app when the project starts it', () => {
    const view = { agents: [{ name: 'x', execution: { harness: 'codex' } }, { name: 'lead', role: 'lead', execution: { harness: 'claude-code' } }] };
    expect(writerHarness(view, ['codex', 'claude-code'])).toBe('claude-code');
    expect(writerHarness(view, ['codex'])).toBe('codex');
    expect(writerHarness(undefined, [])).toBeNull();
  });
});
