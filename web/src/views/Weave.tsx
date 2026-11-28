// A team (cards 20.1, 20.7, 20.8): its head, what needs you, the team's
// picture and its work; its settings (20.2); one of its agents, its input,
// execution and output (20.3); and TEAMS in the tree. A phone stacks the
// picture, a desktop lays it left to right. Every act is the machine's: the
// row's own button, or Save, is the one confirmation.
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import { advanced, flipAdvanced } from '../advanced';
import * as m from '../machine';
import { back, go, here } from '../nav';
import { show } from '../panes';
import { EFFORTS } from '../settings';
import {
  type AgentDraft, type Node, type Read, type Refused, type Row, type RowAct, type Team, type TeamDraft, type Tone, type View,
  agentDraft, agentOfPane, agentText, headOf, planPane, problemLine, saveAnswered, saveVerb, teamDraft, teamOf, teamRow,
  teamText, titleOf, triggerLabel, waits, when,
} from '../weave';
import { fill, w } from '../words';
import { evalWork, sealWork } from './Bar';
import { useSupported } from './RingFrameSettings';
import { making } from './NewTeam';

/** A team's view, as the machine last said it. */
export const viewOf = (project: string, weave: string): View | undefined => m.weaves.value[project]?.find((x) => x.weave === weave);

/** The work an item is, by its root Ask: its title in the tree. */
const itemTitle = (project: string) => (item: string) => m.tree.value.find((p) => p.project === project)?.work.units.find((u) => u.unit === item)?.title ?? null;

/** A team, as its screens show it, now. */
export function useTeam(project: string, weave: string): Team | null {
  const view = viewOf(project, weave);
  return view ? teamOf(view, itemTitle(project), Date.now()) : null;
}

const toneClass = (t: Tone) => (t === 'teal' ? 'good' : t === 'amber' ? 'needs' : t === 'muted' ? 'dim' : '');

/** Open an agent's pane: beside the tree on a desktop, its own page on a phone. */
function openAgent(machine: string, project: string, pane: number | null, wide: boolean): void {
  const agent = pane === null ? null : agentOfPane(m.agents.value, project, pane);
  if (!agent) return;
  if (wide) show(machine, agent);
  else go({ name: 'agent', machine, agent });
}

/** TEAMS in a project of the tree: each team, then + New team. */
export function TeamsRows({ machine, project, wide }: { machine: Machine; project: string; wide: boolean }) {
  const v = here();
  const teams = (m.weaves.value[project] ?? []).filter((x) => !(v?.name === 'new_team' && v.project === project && making.value === x.weave));
  return (
    <>
      <div class="tree-section" role="none">
        <span class="tree-section-name">{w('team.teams')}</span>
      </div>
      {teams.map((view) => {
        const name = String(view.weave);
        const r = teamRow(view);
        const on = (v?.name === 'team' || v?.name === 'team_settings' || v?.name === 'team_agent') && v.project === project && v.weave === name;
        return (
          <div key={name} class="tree-row tree-row--team" role="treeitem" aria-label={titleOf(name)} aria-selected={on} onClick={() => go({ name: 'team', machine: machine.id, project, weave: name })}>
            <span class={`team-dot ${toneClass(r.tone)}`}>{r.shape}</span>
            <span class="tree-name">{titleOf(name)}</span>
            <span class={`tree-aside ${r.saidTone === 'amber' ? 'needs' : ''}`}>{r.said}</span>
            {!wide && <span class="tree-more" aria-hidden="true">›</span>}
          </div>
        );
      })}
      <div class="tree-row tree-row--team tree-row--new-team" role="treeitem" aria-label={w('team.new')} aria-selected={v?.name === 'new_team' && v.project === project} onClick={() => go({ name: 'new_team', machine: machine.id, project })}>
        <span class="tree-name">{w('team.new')}</span>
      </div>
    </>
  );
}

/** The lead or an agent: its name, its app and state, what it hands back. A tap opens it. */
function NodeBox({ n, wide, apart, alone = false, onOpen }: { n: Node; wide: boolean; apart: boolean; alone?: boolean; onOpen?: () => void }) {
  const cls = `team-node${n.lead ? ' team-node--lead' : ''}${waits(n) ? ' team-node--wait' : ''}`;
  const state = n.state && <span class={`team-d ${toneClass(n.state.tone)}`}>{n.state.said}</span>;
  // The lead, a team's one agent, and every agent on a desktop say their state on their app's line; New team's under it.
  const inline = n.lead || (!apart && (alone || wide));
  const body = (
    <>
      <span class="team-node-name"><b>{n.name}</b>{n.panes > 1 && !n.lead && <span class="dim">{` ×${n.panes}`}</span>}</span>
      <span class="team-d">{n.app}{inline && n.state && <> · {state}</>}</span>
      {!inline && state}
      {n.expect && <span class="team-o">{`→ ${n.expect}`}</span>}
    </>
  );
  return onOpen ? <button type="button" class={cls} onClick={onOpen}>{body}</button> : <div class={cls}>{body}</div>;
}

/** The team's picture: what starts its work, its lead, and its agents two by two; a team of one agent has no lead.
 * `apart`: each agent's state on its own line, as New team shows it. */
export function Picture({ team, wide, apart = false, onAgent }: { team: Team; wide: boolean; apart?: boolean; onAgent?: (agent: string) => void }) {
  const open = (n: Node) => (onAgent ? () => onAgent(n.name) : undefined);
  const arrow = <span class="team-arrow" aria-hidden="true">{wide ? '──▶' : '▼'}</span>;
  return (
    <div class={wide ? 'team-pic team-pic--wide' : 'team-pic'}>
      <div class="team-starts">
        {team.starts.map((s, i) => (
          <div key={i} class={s.failed ? 'team-node team-node--wait' : 'team-node'}>
            <span>{s.label}</span>
            <span class={`team-d ${s.failed ? 'needs' : ''}`}>{s.when}</span>
          </div>
        ))}
      </div>
      {arrow}
      {team.lead ? (
        <>
          <div class="team-lead"><NodeBox n={team.lead} wide={wide} apart={apart} onOpen={open(team.lead)} /></div>
          {arrow}
          <div class="team-agents">
            {team.agents.map((a) => <NodeBox key={a.name} n={a} wide={wide} apart={apart} onOpen={open(a)} />)}
          </div>
        </>
      ) : (
        team.agents.map((a) => <div key={a.name} class="team-one"><NodeBox n={a} wide={wide} apart={apart} alone onOpen={open(a)} /></div>)
      )}
    </div>
  );
}

/** YOU DECIDE's two choices: picking one changes nothing until Save or Start. */
export function YouDecide({ each, set }: { each: boolean; set: (each: boolean) => void }) {
  const opt = (on: boolean, word: string, what: string, to: boolean) => (
    <button type="button" role="radio" aria-checked={on} class={on ? 'set-care-opt set-care-opt--on team-opt' : 'set-care-opt team-opt'} onClick={() => set(to)}>
      <span class="set-care-name">{w(word)}</span>
      <span class="set-care-what">{w(what)}</span>
    </button>
  );
  return (
    <div class="set-care team-decide" role="radiogroup" aria-label={w('team.you_decide')}>
      {opt(each, 'team.each_step', 'team.each_step_what', true)}
      {opt(!each, 'team.within_limits', 'team.within_limits_what', false)}
    </div>
  );
}

/** An eyebrow over a section, ADVANCED when only Advanced settings shows it, and its one link. */
function Sec({ label, more = false, link, needs = false }: { label: string; more?: boolean; link?: preact.ComponentChildren; needs?: boolean }) {
  return (
    <div class="team-sec">
      <span>{needs && <span class="needs">■ </span>}{label}{more && <span class="team-pill">{w('settings.advanced_mark')}</span>}</span>
      {link}
    </div>
  );
}

function Btn({ label, go: primary = false, busy = false, onClick }: { label: string; go?: boolean; busy?: boolean; onClick: () => void }) {
  return <button type="button" class={primary ? 'team-btn team-btn--go' : 'team-btn'} aria-busy={busy || undefined} onClick={onClick}>{label}</button>;
}

/** The team's screen. */
export function TeamScreen({ machine, project, weave, wide }: { machine: Machine; project: string; weave: string; wide: boolean }) {
  const team = useTeam(project, weave);
  const [open, setOpen] = useState<{ id: string; act: RowAct; text: string } | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const settings = () => go({ name: 'team_settings', machine: machine.id, project, weave });
  const agent = (name: string) => go({ name: 'team_agent', machine: machine.id, project, weave, agent: name });
  const doing = async (key: string, run: () => Promise<string | null>) => {
    setBusy(key);
    setSaid(null);
    const why = await run();
    setBusy(null);
    if (why) setSaid(why);
    return why;
  };
  const verb = (v: 'start' | 'stop') => doing(v, async () => {
    const r = await m.weaveVerb(project, { verb: v, name: weave });
    return 'why' in r ? r.why : null;
  });
  const act = (r: Row, a: RowAct) => {
    const card = (name: string, text?: string) => doing(`${r.id} ${a}`, () => m.weaveAct(project, name, r.id, text));
    switch (a) {
      case 'drop': return void card('drop');
      case 'send': return void card('send');
      case 'build': return void card('build');
      case 'drop_proposal': return void card('drop_proposal');
      case 'accept': return void card('accept');
      case 'dismiss': return void card('dismiss');
      case 'start_again': return void verb('start');
      case 'edit': return setOpen({ id: r.id, act: a, text: r.text });
      case 'change': return setOpen({ id: r.id, act: a, text: '' });
      case 'see_change': return setShown(shown === r.id ? null : r.id);
      case 'eval':
      case 'seal': {
        if (!r.item) return;
        const unit = m.tree.value.find((p) => p.project === project)?.work.units.find((u) => u.unit === r.item);
        return void (a === 'eval' ? evalWork(project, r.item, unit?.eval ?? null) : sealWork(project, r.item, unit?.seal ?? null));
      }
      case 'open':
      case 'read_plan': {
        const view = viewOf(project, weave);
        return openAgent(machine.id, project, r.pane ?? (view ? planPane(view, r.id) : null), wide);
      }
    }
  };
  // The step goes with the person's words: one Send.
  const sendOpen = async () => {
    if (!open) return;
    const words = open.text.trim();
    if (!words) return;
    const why = await doing(`${open.id} send`, async () => {
      if (open.act === 'edit') return (await m.weaveAct(project, 'edit', open.id, words)) ?? m.weaveAct(project, 'send', open.id);
      return m.weaveAct(project, 'change', open.id, words);
    });
    if (!why) setOpen(null);
  };
  const standing = team && (team.standing === 'working' ? ['● ', 'team.working', 'good'] : team.standing === 'waits' ? ['■ ', 'team.waits', 'needs'] : ['○ ', 'team.stopped', 'dim']);
  const stopStart = team && (team.running
    ? <Btn label={w('team.stop')} busy={busy === 'stop'} onClick={() => void verb('stop')} />
    : <Btn label={w('act.start')} busy={busy === 'start'} onClick={() => void verb('start')} />);
  const settingsBtn = <Btn label={w('team.settings')} onClick={settings} />;
  const body = team && (
    <>
      {said && <p class="team-said" role="alert">{said}</p>}
      {team.rows.length > 0 && (
        <>
          <Sec label={w('team.needs_you_label')} needs />
          <div class="team-box team-needs">
            {team.rows.map((r) => {
              const editing = open?.id === r.id ? open : null;
              const plan = r.acts.includes('read_plan');
              return (
                <div key={r.id} class="team-ny">
                  <div class="team-ny-first">
                    <div class="team-lab">
                      <b>{r.title}</b>
                      {plan ? <button type="button" class="team-link" onClick={() => act(r, 'read_plan')}>{w('team.read_plan')}</button> : r.about && <span>{r.about}</span>}
                    </div>
                    {!editing && (
                      <div class="team-acts">
                        {r.acts.map((a) => <RowButton key={a} a={a} busy={busy === `${r.id} ${a}`} onClick={() => act(r, a)} />)}
                      </div>
                    )}
                  </div>
                  {editing && (
                    <>
                      <textarea class="team-field team-field--open" value={editing.text} rows={3} autoFocus onInput={(e) => setOpen({ ...editing, text: (e.target as HTMLTextAreaElement).value })} />
                      <div class="team-acts">
                        <Btn label={w('act.cancel')} onClick={() => setOpen(null)} />
                        <Btn label={w('act.send')} go busy={busy === `${r.id} send`} onClick={() => void sendOpen()} />
                      </div>
                    </>
                  )}
                  {shown === r.id && <pre class="team-change">{r.text}</pre>}
                </div>
              );
            })}
          </div>
        </>
      )}
      <Sec label={w('team.team_label')} />
      <Picture team={team} wide={wide} onAgent={agent} />
      {team.work.length > 0 && (
        <>
          <Sec label={w('team.work_label')} />
          <div class="team-box team-work">
            {team.work.map((x) => (
              <div key={x.item} class="team-wk">
                <span class="team-wk-title">{x.title}</span>
                {wide && <span class="team-wk-agent">{x.agent}</span>}
                <span class={`team-wk-status ${toneClass(x.tone)}`}>{x.status}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
  if (wide) {
    return (
      <div class="team-page team-page--wide">
        {team && standing && (
          <div class="team-head">
            <div class="team-head-text">
              <h2>{team.title}</h2>
              <span class="team-sub">{headOf(team)}</span>
            </div>
            <span class={`team-standing ${standing[2]}`}>{standing[0]}{w(standing[1])}</span>
            {settingsBtn}
            {stopStart}
          </div>
        )}
        {body}
      </div>
    );
  }
  return (
    <div class="app">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${project}`}</button>
        <h1 class="team-title">{team?.title ?? titleOf(weave)}</h1>
        {team && settingsBtn}
      </div>
      <div class="team-page">
        {team && standing && (
          <>
            <p class="team-sub team-sub--phone">{headOf(team)}</p>
            <div class="team-top">
              <span class={`team-standing ${standing[2]}`}>{standing[0]}{w(standing[1])}</span>
              {stopStart}
            </div>
          </>
        )}
        {body}
      </div>
    </div>
  );
}

/** A NEEDS YOU row's act: a button, or a quiet link for what asks only a look. */
function RowButton({ a, busy, onClick }: { a: RowAct; busy: boolean; onClick: () => void }) {
  const words: Record<RowAct, [string, boolean]> = {
    drop: ['team.drop', false], drop_proposal: ['team.drop', false], edit: ['team.edit', false], send: ['act.send', true],
    eval: ['act.eval', false], seal: ['act.seal', false], change: ['team.change', false], build: ['team.build', true],
    accept: ['team.accept', true], start_again: ['team.start_again', true], open: ['team.open', false],
    see_change: ['team.see_change', false], dismiss: ['team.dismiss', false], read_plan: ['team.read_plan', false],
  };
  if (a === 'read_plan') return null;
  const [key, primary] = words[a];
  if (a === 'see_change' || a === 'dismiss') return <button type="button" class="team-quiet" aria-busy={busy || undefined} onClick={onClick}>{w(key)}</button>;
  return <Btn label={w(key)} go={primary} busy={busy} onClick={onClick} />;
}

/** Why the last Save wrote nothing, above what was being changed. */
function NotSaved({ r }: { r: Refused | null }) {
  if (!r) return null;
  return (
    <div class="team-refused" role="alert">
      {r.kind === 'stale' && (
        <>
          <p class="needs">{w('team.stale')}</p>
          <pre>{r.text}</pre>
        </>
      )}
      {r.kind === 'check' && (
        <>
          <p class="needs">{w('team.would_not_read')}</p>
          {r.problems.map((p, i) => <p key={i}>{problemLine(p)}</p>)}
        </>
      )}
      {r.kind === 'other' && <p class="needs">{r.why}</p>}
    </div>
  );
}

/** A team's settings page: its head (‹ the team, its title, ADVANCED while on), its column, and Cancel and Save. */
function SettingsFrame({ machine, project, weave, title, wide, saving, onSave, children }: { machine: string; project: string; weave: string; title: string; wide: boolean; saving: boolean; onSave: () => void; children: preact.ComponentChildren }) {
  // The team changed in words, by the person's own agent: New team's ② on it.
  const withAgent = <button type="button" class="team-btn team-btn--agent" onClick={() => go({ name: 'new_team', machine, project, weave })}>{w('team.change_with_agent')}</button>;
  const mark = advanced.value && <span class="set-mode">{w('settings.advanced_mark')}</span>;
  const foot = (
    <div class="team-foot">
      <button type="button" class="team-btn team-btn--foot" onClick={back}>{w('act.cancel')}</button>
      <button type="button" class="team-btn team-btn--foot team-btn--go" aria-busy={saving || undefined} onClick={onSave}>{w('team.save')}</button>
    </div>
  );
  if (wide) {
    return (
      <div class={advanced.value ? 'team-page team-page--wide team-page--advanced' : 'team-page team-page--wide'}>
        <div class="team-head">
          <button class="back" type="button" onClick={back}>{`‹ ${titleOf(weave)}`}</button>
          <h2>{title}</h2>
          {mark}
          <span class="spacer" />
          {withAgent}
          <label for="team-advanced" class="team-advanced">
            <span>{w('settings.advanced')}</span>
            <span class="switch">
              <input id="team-advanced" type="checkbox" checked={advanced.value} onChange={flipAdvanced} class="switch-input" />
              <span class="switch-track" aria-hidden="true"><span class="switch-knob" /></span>
            </span>
          </label>
        </div>
        <div class="team-col">
          {children}
          {foot}
        </div>
      </div>
    );
  }
  return (
    <div class="app">
      <div class={advanced.value ? 'appbar appbar--advanced' : 'appbar'}>
        <button class="back" type="button" onClick={back}>{`‹ ${titleOf(weave)}`}</button>
        <h1>{title}</h1>
        <span class="spacer" />
        {mark}
      </div>
      <div class="team-page team-page--form">
        <div class="team-with-agent">{withAgent}</div>
        {children}
      </div>
      {foot}
    </div>
  );
}

/** A pick: its choices in a list; choosing one changes only what Save will write. */
function Pick({ value, options, none, set, wide = false }: { value: string | null; options: [string, string][]; none?: string; set: (v: string | null) => void; wide?: boolean }) {
  const listed = value !== null && !options.some(([v]) => v === value) ? [[value, value] as [string, string], ...options] : options;
  return (
    <span class={wide ? 'settings-pick settings-pick--boxed team-pick team-pick--wide' : 'settings-pick settings-pick--boxed team-pick'}>
      <select class="settings-select" value={value ?? ''} onChange={(e) => set((e.target as HTMLSelectElement).value || null)}>
        {(none !== undefined || value === null) && <option value="">{none ?? '—'}</option>}
        {listed.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </span>
  );
}

/** One setting's row: its name, what it says under it, and its controls. */
function Setting({ label, under, mono = false, more = false, column = false, children }: { label: string; under?: string; mono?: boolean; more?: boolean; column?: boolean; children?: preact.ComponentChildren }) {
  return (
    <div class={column ? 'team-row team-row--col' : 'team-row'}>
      <div class="team-lab">
        <b>{label}{more && <span class="team-pill">{w('settings.advanced_mark')}</span>}</b>
        {under && <span class={mono ? 'mono dim' : ''}>{under}</span>}
      </div>
      {children}
    </div>
  );
}

const periods = (list: string[]): [string, string][] => list.map((p) => [p, when(p)]);
const numbers = (from: number, to: number): [string, string][] => Array.from({ length: to - from + 1 }, (_, i) => [String(from + i), String(from + i)]);

function useHarnesses(project: string): [string, string][] {
  return m.harnesses.value.filter((h) => h.project === project).map((h) => [h.harness, h.title]);
}

/** A harness's models, from what the machine read of it, the session's model first. */
function useModels(project: string, harness: string | null): [string, string][] {
  const supported = useSupported(project);
  const models = supported?.find((h) => h.harness === harness)?.eval?.models ?? [];
  return models.map((x) => [x, x]);
}

const efforts = (): [string, string][] => EFFORTS.map((e) => [e, e]);

/** A row being added to a list: what it is, typed; Enter or leaving adds it. */
function Adding({ commit }: { commit: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <div class="team-row">
      <input class="team-field" autoFocus value={text} onInput={(e) => setText((e.target as HTMLInputElement).value)}
        onKeyDown={(e) => e.key === 'Enter' && commit(text)} onBlur={() => commit(text)} />
    </div>
  );
}

/** Save over the text read: saved, back to the team; else why not, and the read the next Save goes onto. */
async function saveFile(project: string, weave: string, read: Read, text: string | null, keep: (read: Read, r: Refused) => void, setSaving: (b: boolean) => void): Promise<void> {
  if (text === null) return keep(read, { kind: 'other', why: w('team.would_not_read') });
  setSaving(true);
  const r = await m.weaveVerb(project, saveVerb(weave, read, text));
  setSaving(false);
  if ('why' in r) return keep(read, { kind: 'other', why: r.why });
  const a = saveAnswered(r.answer, read);
  if (a.saved) back();
  else keep(a.read, a.refused);
}

/** Team settings (card 20.2). */
export function TeamSettingsScreen({ machine, project, weave, wide }: { machine: string; project: string; weave: string; wide: boolean }) {
  const view = viewOf(project, weave);
  const [d, setD] = useState<TeamDraft | null>(() => (view ? teamDraft(view) : null));
  const [does, setDoes] = useState(d?.does ?? '');
  const [adding, setAdding] = useState(false);
  const [file, setFile] = useState<{ read: Read; text: string } | null>(null);
  const [refused, setRefused] = useState<Refused | null>(null);
  const [saving, setSaving] = useState(false);
  const harnesses = useHarnesses(project);
  const models = useModels(project, d?.now.harness ?? null);
  const title = w('team.settings_title');
  if (file) {
    const save = () => void saveFile(project, weave, file.read, file.text, (read, r) => (setFile({ read, text: file.text }), setRefused(r)), setSaving);
    return (
      <SettingsFrame machine={machine} project={project} weave={weave} title={title} wide={wide} saving={saving} onSave={save}>
        <Sec label={file.read.file} />
        <textarea class="team-field team-field--file" value={file.text} rows={18} onInput={(e) => setFile({ ...file, text: (e.target as HTMLTextAreaElement).value })} />
        <NotSaved r={refused} />
      </SettingsFrame>
    );
  }
  if (!d) return <SettingsFrame machine={machine} project={project} weave={weave} title={title} wide={wide} saving={false} onSave={back}>{null}</SettingsFrame>;
  const now = d.now;
  const change = (f: (s: TeamDraft['now']) => void) => {
    const next = structuredClone(d);
    f(next.now);
    setD(next);
  };
  const save = () => {
    const text = teamText(d, does);
    if (text === d.read.text) return back();
    void saveFile(project, weave, d.read, text, (read, r) => (setD({ ...d, read }), setRefused(r)), setSaving);
  };
  const add = (text: string) => {
    setAdding(false);
    if (text.trim()) change((s) => void s.on.push({ every: '1d', say: text.trim() }));
  };
  const editFiles = () => {
    const read = view && teamDraft(view)?.read;
    if (read) (setFile({ read, text: read.text }), setRefused(null));
  };
  return (
    <SettingsFrame machine={machine} project={project} weave={weave} title={title} wide={wide} saving={saving} onSave={save}>
      <NotSaved r={refused} />
      <Sec label={w('team.what_it_does')} />
      <textarea class="team-field team-field--does" rows={2} value={does} onInput={(e) => setDoes((e.target as HTMLTextAreaElement).value)} />
      <Sec label={w('team.you_decide')} />
      <YouDecide each={now.eachStep} set={(each) => change((s) => void (s.eachStep = each))} />
      <Sec label={w('team.looks_for_work')} link={<button type="button" class="team-link" onClick={() => setAdding(true)}>{w('desktop.settings.add')}</button>} />
      <div class="team-rows">
        {now.on.map((t, i) => (
          <Setting key={i} label={triggerLabel(t)} under={typeof t.watch === 'string' ? t.watch : undefined} mono>
            <Pick value={String(t.every ?? '')} options={periods(['5m', '10m', '15m', '30m', '1h', '1d'])} set={(v) => v && change((s) => void (s.on[i].every = v))} />
            <button type="button" class="team-link" onClick={() => change((s) => void s.on.splice(i, 1))}>{w('desktop.settings.remove')}</button>
          </Setting>
        ))}
        {adding && <Adding commit={add} />}
      </div>
      {advanced.value && (
        <>
          <Sec label={w('team.every_agent_uses')} more />
          <div class="team-rows">
            <Setting label={w('team.agent_app')} under={w('team.unless_own')}>
              <Pick value={now.harness} options={harnesses} set={(v) => change((s) => void (s.harness = v))} wide />
            </Setting>
            <Setting label={w('team.model_effort')} column={!wide}>
              <div class="team-two">
                <Pick value={now.model} options={models} none={w('team.sessions_model')} set={(v) => change((s) => void (s.model = v))} wide />
                <Pick value={now.effort} options={efforts()} none="—" set={(v) => change((s) => void (s.effort = v))} />
              </div>
            </Setting>
          </div>
          <Sec label={w('team.its_limits')} more />
          <div class="team-rows">
            <label class="team-row" for="team-starts-work">
              <div class="team-lab"><b>{w('team.starts_work')}</b><span>{w('team.within_only')}</span></div>
              <span class="switch">
                <input id="team-starts-work" type="checkbox" class="switch-input" checked={now.startsWork} onChange={() => change((s) => void (s.startsWork = !s.startsWork))} />
                <span class="switch-track" aria-hidden="true"><span class="switch-knob" /></span>
              </span>
            </label>
            <Setting label={w('team.at_once')}>
              <Pick value={String(now.atOnce)} options={numbers(1, 6)} set={(v) => v && change((s) => void (s.atOnce = Number(v)))} />
            </Setting>
            <Setting label={w('team.steps_per_item')}>
              <Pick value={String(now.stepsPerItem)} options={numbers(1, 10)} set={(v) => v && change((s) => void (s.stepsPerItem = Number(v)))} />
            </Setting>
            <Setting label={w('team.silent_after')}>
              <Pick value={now.silentAfter} options={periods(['5m', '10m', '15m', '30m', '1h'])} set={(v) => v && change((s) => void (s.silentAfter = v))} />
            </Setting>
          </div>
          <Sec label={w('team.its_files')} more />
          <div class="team-rows">
            <Setting label={`.fab7/weaves/${weave}`}>
              <button type="button" class="team-link" onClick={editFiles}>{w('team.edit_files')}</button>
            </Setting>
          </div>
        </>
      )}
    </SettingsFrame>
  );
}

type List = 'skills' | 'tools' | 'mcp';

/** An agent (card 20.3): what it does, its input, its execution, its output. */
export function TeamAgentScreen({ machine, project, weave, agent, wide }: { machine: string; project: string; weave: string; agent: string; wide: boolean }) {
  const view = viewOf(project, weave);
  const [d, setD] = useState<AgentDraft | null>(() => (view ? agentDraft(view, agent) : null));
  const [does, setDoes] = useState(d?.does ?? '');
  const [prompt, setPrompt] = useState(d?.body ?? '');
  const [expect, setExpect] = useState(d?.expect ?? '');
  const [promptOpen, setPromptOpen] = useState(false);
  const [repo, setRepo] = useState<string | null>(null);
  const [adding, setAdding] = useState<List | null>(null);
  const [refused, setRefused] = useState<Refused | null>(null);
  const [saving, setSaving] = useState(false);
  const harnesses = useHarnesses(project);
  const models = useModels(project, d?.now.harness ?? null);
  if (!d) return <SettingsFrame machine={machine} project={project} weave={weave} title={agent} wide={wide} saving={false} onSave={back}>{null}</SettingsFrame>;
  const now = d.now;
  const change = (f: (s: AgentDraft['now']) => void) => {
    const next = structuredClone(d);
    f(next.now);
    setD(next);
  };
  const save = () => {
    let draft = d;
    if (repo !== null && repo.trim()) {
      draft = structuredClone(d);
      draft.now.repos = [repo.trim(), ...d.now.repos.slice(1)];
    }
    const text = agentText(draft, does, prompt, expect);
    if (text === draft.read.text) return back();
    void saveFile(project, weave, draft.read, text, (read, r) => (setD({ ...draft, read }), setRefused(r)), setSaving);
  };
  const add = (list: List, text: string) => {
    setAdding(null);
    const t = text.trim();
    if (t) change((s) => void (s[list].includes(t) || s[list].push(t)));
  };
  const lists: [List, string, boolean][] = [['skills', 'team.skills', false], ['tools', 'team.tools', true], ['mcp', 'team.mcp', true]];
  const routes: [string, string | null][] = [['team.route.best', null], ['team.route.direct', 'direct'], ['team.route.goal', 'goal'], ['team.route.plan', 'plan']];
  return (
    <SettingsFrame machine={machine} project={project} weave={weave} title={agent} wide={wide} saving={saving} onSave={save}>
      <NotSaved r={refused} />
      <Sec label={w('team.what_it_does')} />
      <textarea class="team-field team-field--does" rows={2} value={does} onInput={(e) => setDoes((e.target as HTMLTextAreaElement).value)} />
      <div class="team-blk">
        <div class="team-bh"><b>{w('team.input')}</b><span>{w('team.input_what')}</span></div>
        <Sec label={w('team.prompt')} link={!promptOpen && <button type="button" class="team-link" onClick={() => setPromptOpen(true)}>{w('team.edit')}</button>} />
        {promptOpen
          ? <textarea class="team-field team-field--area" value={prompt} rows={6} autoFocus onInput={(e) => setPrompt((e.target as HTMLTextAreaElement).value)} />
          : <p class="team-field team-field--area team-field--read">{prompt}</p>}
        {lists.filter(([, , more]) => !more || advanced.value).map(([list, label, more]) => (
          <div key={list}>
            <Sec label={w(label)} more={more} link={<button type="button" class="team-link" onClick={() => setAdding(list)}>{w('desktop.settings.add')}</button>} />
            <InputList items={now[list]} remove={(i) => change((s) => void s[list].splice(i, 1))} />
            {adding === list && <Adding commit={(t) => add(list, t)} />}
          </div>
        ))}
      </div>
      <div class="team-blk">
        <div class="team-bh"><b>{w('team.execution')}</b><span>{w('team.execution_what')}</span></div>
        <Setting label={w('team.agent_app')}>
          <Pick value={now.harness || null} options={harnesses} set={(v) => v && change((s) => void (s.harness = v))} wide />
        </Setting>
        {!d.lead && (
          <label class="team-row" for="team-needs-me">
            <div class="team-lab"><b>{w('team.waits_send')}</b></div>
            <span class="switch">
              <input id="team-needs-me" type="checkbox" class="switch-input" checked={now.needsMe} onChange={() => change((s) => void (s.needsMe = !s.needsMe))} />
              <span class="switch-track" aria-hidden="true"><span class="switch-knob" /></span>
            </span>
          </label>
        )}
        {advanced.value && (
          <>
            <Setting label={w('team.model_effort')} more column={!wide}>
              <div class="team-two">
                <Pick value={now.model} options={models} none={w('team.sessions_model')} set={(v) => change((s) => void (s.model = v))} wide />
                <Pick value={now.effort} options={efforts()} none="—" set={(v) => change((s) => void (s.effort = v))} />
              </div>
            </Setting>
            {!d.lead && (
              <>
                <Setting label={w('team.how_asks')} more column={!wide}>
                  <div class="team-seg" role="radiogroup" aria-label={w('team.how_asks')}>
                    {routes.map(([key, route]) => (
                      <button key={key} type="button" role="radio" aria-checked={now.route === route} class={now.route === route ? 'team-seg-on' : ''} onClick={() => change((s) => void (s.route = route))}>{w(key)}</button>
                    ))}
                  </div>
                </Setting>
                {repo === null ? (
                  <Setting label={w('team.where_works')} under={now.repos[0] ?? '.'} mono more>
                    <button type="button" class="team-link" onClick={() => setRepo(now.repos[0] ?? '.')}>{w('team.change')}</button>
                  </Setting>
                ) : (
                  <Setting label={w('team.where_works')} more>
                    <input class="team-field team-field--repo" autoFocus value={repo} onInput={(e) => setRepo((e.target as HTMLInputElement).value)} />
                  </Setting>
                )}
              </>
            )}
          </>
        )}
      </div>
      <div class="team-blk">
        <div class="team-bh"><b>{w('team.output')}</b><span>{w('team.output_what')}</span></div>
        <Sec label={w('team.expected')} />
        <textarea class="team-field team-field--area" value={expect} rows={3} onInput={(e) => setExpect((e.target as HTMLTextAreaElement).value)} />
      </div>
    </SettingsFrame>
  );
}

/** An agent's skills, tools or MCP servers: each by its name, and Remove. */
function InputList({ items, remove }: { items: string[]; remove: (at: number) => void }) {
  return (
    <>
      {items.map((item, i) => (
        <div key={item} class="team-row">
          <div class="team-lab"><b>{item}</b></div>
          <button type="button" class="team-link" onClick={() => remove(i)}>{w('desktop.settings.remove')}</button>
        </div>
      ))}
    </>
  );
}
