// A team (cards 20.1, 20.7, 20.8): its head with Coach, Settings and Stop,
// its rows and its work, what needs you a leaf of its work; a draft (20.10):
// its head with Delete and Change, and its rows alone; its Settings (20.11);
// and TEAMS in the tree. The rows are one component, on every team screen: one line each
// on a desktop's page, two beside a pane and on a phone. Every act is the
// machine's: the row's own button is the one confirmation.
import { useEffect, useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { back, go, here } from '../nav';
import { show } from '../panes';
import { type Geometry, type Need, PAGE, PANEL, PHONE, type Seg, type Team, type Tone, type View, agentOfPane, linesOf, teamOf, teamRow, titleOf } from '../weave';
import { fill, w } from '../words';
import { HeaderPills } from './Status';
import { Mark } from './Tree';

/** A team's view, as the machine last said it. */
export const viewOf = (project: string, weave: string): View | undefined => m.weaves.value[project]?.find((x) => x.weave === weave);

/** The work an item is, by its root Ask: its title in the tree. */
export const itemTitle = (project: string) => (item: string) => m.tree.value.find((p) => p.project === project)?.work.units.find((u) => u.unit === item)?.title ?? null;

/** A work's row in the tree, by its root Ask. */
export const unitOf = (project: string, item: string) => m.tree.value.find((p) => p.project === project)?.work.units.find((u) => u.unit === item);

/** A team, as its screens show it, now. */
export function useTeam(project: string, weave: string): Team | null {
  const view = viewOf(project, weave);
  return view ? teamOf(view, itemTitle(project), Date.now(), undefined, (item) => unitOf(project, item)?.status.state === 'evaluated') : null;
}

export const toneClass = (t: Tone) => (t === 'teal' ? 'good' : t === 'amber' ? 'needs' : t === 'muted' ? 'dim' : t === 'faint' ? 'faint' : t === 'accent' ? 'accent' : t === 'orange' ? 'pending' : '');

/** Open an agent's pane: beside the tree on a desktop, its own page on a phone. */
function openAgent(machine: string, project: string, pane: number | null, wide: boolean): void {
  const agent = pane === null ? null : agentOfPane(m.agents.value, project, pane);
  if (!agent) return;
  if (wide) show(machine, agent);
  else go({ name: 'agent', machine, agent });
}

/** What opens a team agent's pane, while an agent runs in it; none otherwise. */
export const openerOf = (machine: string, project: string, wide: boolean) => (pane: number) =>
  agentOfPane(m.agents.value, project, pane) ? () => openAgent(machine, project, pane, wide) : null;

/** TEAMS in a project: each team, a draft too, with a sub-row for each of its agents in a pane, the lead first;
 * in the tree, then + New team. A sub-row opens its agent's pane. */
export function TeamsRows({ machine, project, wide, onAgent, open, sheet = false }: { machine: string; project: string; wide: boolean; onAgent: (agent: string) => void; open?: string; sheet?: boolean }) {
  const v = here();
  const teams = (m.weaves.value[project] ?? []).filter((view) => !sheet || (view.agents ?? []).some((a: View) => (a.panes ?? []).some((pane: number) => agentOfPane(m.agents.value, project, pane))));
  if (sheet && teams.length === 0) return null;
  const shown = open ?? (v?.name === 'agent' ? v.agent : null);
  const Row = sheet ? 'button' : 'div';
  return (
    <>
      <div class="tree-section" role="none">
        <span class="tree-section-name">{w('team.teams')}</span>
      </div>
      {teams.map((view) => {
        const name = String(view.weave);
        const r = teamRow(view);
        const on = (v?.name === 'team' || v?.name === 'new_team' || v?.name === 'team_settings' || v?.name === 'coach' || v?.name === 'review') && v.project === project && v.weave === name;
        const t = teamOf(view, () => null, Date.now());
        // Its lead while its pane runs, then each pane its agents work in, under the lead (card 20.13).
        const lead = t.rows.find((n) => n.kind === 'lead');
        const leadAgent = lead?.pane == null ? null : agentOfPane(m.agents.value, project, lead.pane);
        const units = m.tree.value.find((p) => p.project === project)?.work.units ?? [];
        const bare = (said: string) => (/^[●■○✓] /.test(said) ? said.slice(2) : said);
        const shape = (said: string) => (/^[●■○✓] /.test(said) ? said[0] : '●');
        const sub = [
          ...(lead && leadAgent ? [{ key: 'lead', agent: leadAgent, indent: 'lead', label: `${name} · ${lead.name}`, title: lead.name, about: [m.agents.value.find((a) => a.agent === leadAgent)?.harness ?? '', bare(lead.state?.said ?? '')].filter(Boolean).join(' · '), said: lead.state?.said ?? '', tone: lead.state?.tone ?? 'teal' }] : []),
          ...t.panes.flatMap((p) => {
            const agent = agentOfPane(m.agents.value, project, p.pane);
            const title = units.find((u) => u.unit === p.item)?.title || p.agent;
            return agent ? [{ key: String(p.pane), agent, indent: leadAgent ? 'pane' : 'lead', label: `${name} · ${p.agent} · ${title}`, title, about: `${p.agent} · ${bare(p.state.said)}`, said: p.state.said, tone: p.state.tone }] : [];
          }),
          // Its coach, while its pane runs.
          ...t.rows.filter((r) => r.kind === 'coach' && r.pane !== null).flatMap((r) => {
            const agent = agentOfPane(m.agents.value, project, r.pane!);
            const said = r.state?.said ?? '';
            return agent ? [{ key: 'coach', agent, indent: 'lead', label: `${name} · ${r.name}`, title: r.name, about: [m.agents.value.find((a) => a.agent === agent)?.harness ?? '', bare(said)].filter(Boolean).join(' · '), said, tone: r.state?.tone ?? 'muted' }] : [];
          }),
        ];
        return (
          <div key={name} role="none">
            <Row type={sheet ? 'button' : undefined} class={`tree-row tree-row--team${sheet ? ' agents-row' : ''}`} role={sheet ? undefined : 'treeitem'} aria-label={titleOf(name)} aria-selected={sheet ? undefined : on} onClick={() => go({ name: 'team', machine, project, weave: name })}>
              <span class={`team-dot ${toneClass(r.tone)}`}>{r.shape}</span>
              <span class="tree-name">{titleOf(name)}</span>
              <span class={`tree-aside ${r.saidTone === 'amber' ? 'needs' : on && t.running && r.said === w('team.working') ? 'good' : ''}`}>{r.said}</span>
              {!wide && !sheet && <span class="tree-more" aria-hidden="true">›</span>}
            </Row>
            {sub.map((x) => {
              const mine = x.agent === shown;
              return (
                <Row
                  key={x.key}
                  type={sheet ? 'button' : undefined}
                  class={`tree-row tree-row--team tree-row--team-agent tree-row--team-${x.indent}${sheet ? ' agents-row' : ''}`}
                  role={sheet ? undefined : 'treeitem'}
                  aria-label={x.label}
                  aria-selected={sheet ? undefined : mine}
                  aria-current={sheet && mine ? 'true' : undefined}
                  onClick={() => onAgent(x.agent)}
                >
                  <span class={`agent-dot ${x.tone === 'teal' ? 'good' : x.tone === 'amber' ? 'needs' : ''}`}>{shape(x.said)}</span>
                  <span class="agent-text">
                    <span class="agent-line"><span class="agent-title">{x.title}</span></span>
                    <span class="agent-about">{x.about}</span>
                  </span>
                </Row>
              );
            })}
          </div>
        );
      })}
      {!sheet && (
        <div class="tree-row tree-row--team tree-row--new-team" role="treeitem" aria-label={w('team.new')} aria-selected={v?.name === 'new_team' && v.project === project && !v.weave} onClick={() => go({ name: 'new_team', machine, project })}>
          <span class="tree-name">{w('team.new')}</span>
        </div>
      )}
    </>
  );
}

/** Where the rows are: a desktop's page (one line each), beside a pane making the team, or a phone. */
export type Layout = 'page' | 'panel' | 'phone';
const GEOMETRY: Record<Layout, Geometry> = { page: PAGE, panel: PANEL, phone: PHONE };

/** Row `at`'s part of the left margin, a row high: a line for each edge, then a dot for each step, a square for Eval
 * and Seal; nothing for the lead. Each row draws its own part. */
function Lines({ team, g, at, sketch }: { team: Team; g: Geometry; at: number; sketch: boolean }) {
  const { paths, width } = linesOf(team.rows, team.edges, team.lanes, g);
  const x = (lane: number) => g.x0 + g.dx * lane;
  const y = (i: number) => i * g.h + g.h / 2;
  return (
    <svg class="team-lines" width={width} height={g.h} viewBox={`0 ${at * g.h} ${width} ${g.h}`} aria-hidden="true">
      {paths.map((p, i) => <path key={i} d={p.d} class={p.dashed || sketch ? 'team-line team-line--back' : 'team-line'} />)}
      {team.rows.map((r, i) =>
        r.dot === 'end' ? <rect key={i} x={x(r.lane) - 5} y={y(i) - 5} width={10} height={10} class="team-end" />
        : r.dot === null ? null
        : <circle key={i} cx={x(r.lane)} cy={y(i)} r={5} class={`team-dot-${r.dot}${r.missing ? ' team-dot--missing' : ''}${r.changed ? ' team-dot--changed' : ''}`} />,
      )}
    </svg>
  );
}

/** The team's rows, and under them what starts it: to watch, no button. A row with a live pane opens it. A team still
 * being made draws its lines dashed (`sketch`). */
export function TeamRows({ team, layout, opener, sketch = false }: { team: Team; layout: Layout; opener?: (pane: number) => (() => void) | null; sketch?: boolean }) {
  const g = GEOMETRY[layout];
  const { width } = linesOf(team.rows, team.edges, team.lanes, g);
  const page = layout === 'page';
  return (
    <div class={`team-rows team-rows--${layout}`} style={{ '--gut': `${width}px` }}>
      <div class="team-rows-body">
        {team.rows.map((r, i) => {
          const go = r.pane !== null && opener ? opener(r.pane) : null;
          const faint = r.faint ? ' faint' : r.changed ? ' accent' : '';
          const name = go ? (
            <button type="button" class="team-row-name team-row-go" onClick={go}>{`${r.name} ${layout === 'phone' ? '›' : '↗'}`}</button>
          ) : <span class={`team-row-name${faint}`}>{r.name}</span>;
          // On a page what it is on has its own column; beside a pane and on a phone it ends the app line.
          const app = <span class={`team-row-app${r.changed ? ' accent' : ''}`}>{[r.app, r.note, page ? '' : r.on].filter(Boolean).join(' · ')}</span>;
          const state = <span class={`team-row-state ${r.state ? toneClass(r.state.tone) : ''}`}>{(layout === 'phone' ? r.state?.phone : null) ?? r.state?.said ?? ''}</span>;
          return page ? (
            <div key={i} class={`team-row team-row--${r.kind}`}>
              <span class="team-row-gut"><Lines team={team} g={g} at={i} sketch={sketch} /></span>
              {name}
              {app}
              {state}
              <span class="team-row-on">{r.on}</span>
            </div>
          ) : (
            <div key={i} class={`team-row team-row--${r.kind}`}>
              <span class="team-row-gut"><Lines team={team} g={g} at={i} sketch={sketch} /></span>
              <span class="team-row-text">
                {name}
                {app}
              </span>
              {state}
            </div>
          );
        })}
      </div>
      {team.starts.length > 0 && (
        <div class="team-rows-foot">
          {team.starts.map((x, i) => (
            <span key={i} class={x.failed ? 'needs' : x.changed && !team.trial ? 'accent' : ''}>{i > 0 && ' · '}{x.text}</span>
          ))}
        </div>
      )}
    </div>
  );
}

/** An eyebrow over a section, and what sits at its right. */
function Sec({ label, children }: { label: string; children?: preact.ComponentChildren }) {
  return (
    <div class="team-sec">
      <span class="team-sec-label">{label}</span>
      {children}
    </div>
  );
}

function Btn({ label, go: primary = false, busy = false, onClick }: { label: string; go?: boolean; busy?: boolean; onClick: () => void }) {
  return (
    <button type="button" class={primary ? 'team-btn team-btn--go' : 'team-btn'} aria-busy={busy || undefined} onClick={(e) => (e.stopPropagation(), onClick())}>
      {label}
    </button>
  );
}

/** A work's status, amber with its square while it needs the person. */
const statusOf = (x: { status: string; tone: Tone }) => (x.tone === 'amber' && !x.status.startsWith('■') ? `■ ${x.status}` : x.status);

const ACT: Record<NonNullable<Need['act']>, [string, boolean]> = {
  send: ['act.send', true], restart: ['team.restart', true], open: ['team.open', false], resume: ['team.resume', true], coach: ['team.coach', false],
};

/** A run's stage: its steps in the order sent, `›` between them, `·` between those side by side. */
function Stage({ stage }: { stage: Seg[][] }) {
  return (
    <span class="team-wk-stage">
      {stage.map((g, i) => (
        <span key={i}>
          {i > 0 && <b> › </b>}
          {g.map((e, k) => <span key={k}>{k > 0 && <b> · </b>}<span class={toneClass(e.tone)}>{e.text}</span></span>)}
        </span>
      ))}
    </span>
  );
}

/** The team's screen, scrolled to the notice `at` names when one does. */
export function TeamScreen({ machine, project, weave, at, wide }: { machine: Machine; project: string; weave: string; at?: string; wide: boolean }) {
  const team = useTeam(project, weave);
  const shown = team !== null;
  useEffect(() => {
    if (!at || !shown) return;
    const it = [...document.querySelectorAll<HTMLElement>('[data-notice]')].find((e) => e.dataset.notice === at);
    it?.scrollIntoView?.({ block: 'center' });
  }, [at, shown]);
  // The staged step opened by a click on its row, with its words as the person changed them.
  const [open, setOpen] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const change = () => go({ name: 'new_team', machine: machine.id, project, weave });
  const coach = () => go({ name: 'coach', machine: machine.id, project, weave });
  const review = (unit?: string) => go({ name: 'review', machine: machine.id, project, weave, unit });
  const settings = () => go({ name: 'team_settings', machine: machine.id, project, weave });
  const doing = async (key: string, run: () => Promise<string | null>) => {
    setBusy(key);
    setSaid(null);
    const why = await run();
    setBusy(null);
    if (why) setSaid(why);
    return why;
  };
  // Coach starts the coach's round, then opens its screen; a card about the coach only opens it.
  const coachRound = async () => {
    if (!(await doing('coach', () => m.weaveAct(project, 'coach', weave)))) coach();
  };
  const verb = (v: 'start' | 'stop' | 'delete') => doing(v, async () => {
    const r = await m.weaveVerb(project, { verb: v, name: weave });
    return 'why' in r ? r.why : null;
  });
  // A draft deleted: its view goes, and its page with it.
  const remove = async () => {
    if (!(await verb('delete'))) back();
  };
  const card = (n: Need, name: string) => doing(`${n.id} ${name}`, () => m.weaveAct(project, name, n.id));
  const openWork = (item: string | null) => item && go({ name: 'work', machine: machine.id, project, unit: item });
  // The step goes with the person's words, changed or not: one Send.
  const send = async (n: Need) => {
    const words = open?.id === n.id ? open.text.trim() : '';
    if (open?.id === n.id && !words) return;
    const why = await doing(`${n.id} send`, async () => (words && words !== n.text.trim() ? (await m.weaveAct(project, 'edit', n.id, words)) : null) ?? m.weaveAct(project, 'send', n.id));
    if (!why) setOpen(null);
  };
  const act = (n: Need) => {
    switch (n.act) {
      case 'send': return void send(n);
      case 'restart': return void verb('start');
      case 'resume': return void doing(`${n.id} resume`, () => m.weaveAct(project, 'resume', weave));
      case 'open': return openAgent(machine.id, project, n.pane, wide);
      case 'coach': return coach();
    }
  };
  // A click on a row opens what it is about: a staged step in place, else the coach, the agent's pane or the work.
  const click = (n: Need) => {
    if (n.kind === 'staged') return setOpen(open?.id === n.id ? null : { id: n.id, text: n.text });
    if (n.act === 'coach') return coach();
    if (n.pane !== null && n.act === 'open') return openAgent(machine.id, project, n.pane, wide);
    openWork(n.item);
  };
  // What needs the person, a leaf of the work it is about: what it is, then when and about; its main action and ✕ each
  // in their own place, so every row's buttons line up. A staged step or a proposal opens under it. Once read, it has
  // no amber edge and no ✕.
  const item = (n: Need) => {
    const opened = open?.id === n.id ? open : null;
    return (
      <div key={n.id} class={n.read ? 'team-it team-it--read' : 'team-it'} data-notice={n.id}>
        <div class="team-it-first" onClick={() => click(n)}>
          <div class="team-lab">
            <b>{n.kind === 'staged' && !wide ? w('team.staged_title_short') : n.title}</b>
            <span>{wide && n.when && <span class="team-when">{n.when}</span>}{n.kind === 'staged' && !wide ? fill('team.staged_about_phone', { step: n.step }) : n.about}</span>
          </div>
          {!wide && <span class="team-when">{n.when}</span>}
          {n.act ? <Btn label={w(ACT[n.act][0])} go={ACT[n.act][1]} busy={busy === `${n.id} ${n.act}`} onClick={() => act(n)} /> : <span />}
          {n.dismiss ? (
            <button type="button" class="team-btn team-x" aria-label={w('team.dismiss')} aria-busy={busy === `${n.id} dismiss` || undefined} onClick={(e) => (e.stopPropagation(), void card(n, 'dismiss'))}>✕</button>
          ) : <span />}
        </div>
        {opened && n.kind === 'staged' && (
          <>
            <textarea class="team-field team-field--open" value={opened.text} rows={3} autoFocus onInput={(e) => setOpen({ ...opened, text: (e.target as HTMLTextAreaElement).value })} />
            <div class="team-acts">
              <Btn label={w('team.drop')} busy={busy === `${n.id} drop`} onClick={() => void card(n, 'drop')} />
            </div>
          </>
        )}
      </div>
    );
  };
  // The leaves of work `i`; null: those of no work, at the top of WORK.
  const leaves = (i: number | null) => {
    const its = (team?.asks ?? []).filter((n) => n.under === i);
    return its.length > 0 && <div key={`${i} leaves`} class="team-under"><div class="team-under-items">{its.map(item)}</div></div>;
  };
  const draft = team?.draft === true;
  // What it waits for is in the bell and in WORK, not in its head.
  const standing = team && (draft ? ['○ ', 'team.draft', 'team-standing--draft']
    : team.standing === 'working' ? ['● ', 'team.working', 'good']
    : team.standing === 'held' ? ['■ ', 'team.held', 'needs']
    : team.standing === 'stopping' ? ['◌ ', 'team.stopping', 'dim']
    : team.standing === 'waits' ? null : ['○ ', 'team.stopped', 'dim']);
  const standingSaid = standing && <span class={`team-standing ${standing[2]}`}>{standing[0]}{w(standing[1])}</span>;
  const stopStart = team && (team.running
    ? <Btn label={w('team.stop')} busy={busy === 'stop'} onClick={() => void verb('stop')} />
    : <Btn label={w('act.start')} busy={busy === 'start'} onClick={() => void verb('start')} />);
  // A draft is changed by the pane that makes it; a team, with its coach.
  const changeBtn = draft ? <Btn label={w('team.change')} onClick={change} /> : <Btn label={w('team.coach')} busy={busy === 'coach'} onClick={() => void coachRound()} />;
  const settingsBtn = <Btn label={w('team.settings')} onClick={settings} />;
  const deleteBtn = <Btn label={w('team.delete')} busy={busy === 'delete'} onClick={() => void remove()} />;
  const body = team && (
    <>
      {said && <p class="team-said" role="alert">{said}</p>}
      <Sec label={w('team.team_label')} />
      <TeamRows team={team} layout={wide ? 'page' : 'phone'} opener={openerOf(machine.id, project, wide)} />
      {!draft && (team.work.length > 0 || team.asks.some((n) => n.under === null)) && (
        <>
          <Sec label={w('team.work_label')} />
          <div class="team-box team-work">
            {leaves(null)}
            {team.work.map((x, i) => {
              // A run waiting for the person: an amber edge, and Review.
              const reviewBtn = x.review && <Btn label={w('team.review')} go onClick={() => review(x.item)} />;
              return [
                <div key={x.item} class={x.review ? 'team-wk team-wk--review' : 'team-wk'}>
                  <div class="team-wk-main">
                    <span class="team-wk-title">{x.title}</span>
                    {!wide && <span class={`team-wk-status ${toneClass(x.tone)}`}>{statusOf(x)}</span>}
                  </div>
                  <Stage stage={wide ? x.stage : x.phone} />
                  {x.said && <span class="team-wk-said">{x.said}</span>}
                  {!wide && (reviewBtn ? <span class="team-wk-foot"><span class="team-when">{x.when}</span>{reviewBtn}</span> : x.when && <span class="team-when">{x.when}</span>)}
                  {wide && (
                    <span class="team-wk-end">
                      <span class={`team-wk-status ${toneClass(x.tone)}`}>{statusOf(x)}</span>
                      <span class="team-wk-acts">{x.when && <span class="team-when">{x.when}</span>}{reviewBtn}</span>
                    </span>
                  )}
                </div>,
                leaves(i),
              ];
            })}
          </div>
        </>
      )}
    </>
  );
  if (wide) {
    return (
      <div class="team-page team-page--wide">
        {team && (
          <div class="team-head">
            <div class="team-head-text">
              <h2>{team.title}</h2>
              <span class="team-sub">{team.does}</span>
            </div>
            {standingSaid}
            {draft ? deleteBtn : null}
            {changeBtn}
            {!draft && settingsBtn}
            {!draft && stopStart}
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
        {draft && changeBtn}
      </div>
      <div class="team-page">
        {team && (
          <>
            <p class="team-sub team-sub--phone">{team.does}</p>
            <div class="team-top">
              {standingSaid ?? <span class="team-standing" />}
              {draft ? deleteBtn : <>{changeBtn}{settingsBtn}{stopStart}</>}
            </div>
          </>
        )}
        {body}
      </div>
    </div>
  );
}

/** A team's Settings (20.11): whether its run's Eval starts on its own, and whether its coach changes it on its own.
 * A switch sends that one setting; the view the machine says next is the switches' state. */
export function TeamSettings({ machine, project, weave, wide }: { machine: Machine; project: string; weave: string; wide: boolean }) {
  const view = viewOf(project, weave);
  const t = view ? teamOf(view, () => null, Date.now()) : null;
  const [said, setSaid] = useState<string | null>(null);
  const title = titleOf(weave);
  const flip = async (key: 'auto_eval' | 'auto_coach') => {
    if (!t) return;
    setSaid(null);
    const r = await m.weaveVerb(project, { verb: 'settings', name: weave, [key]: !t.settings[key] });
    if ('why' in r) setSaid(r.why);
    else if (r.answer.saved !== true) setSaid(String(r.answer.why ?? r.answer.refused ?? ''));
  };
  // The coach on its own says its words as `learn`, which it replaced.
  const row = (key: 'auto_eval' | 'auto_coach', words: string) => (
    <label for={`team-${key}`} class="settings-row">
      <span class="settings-text">
        <span>{w(`team.${words}`)}</span>
        <span class="settings-sub">{w(`team.${words}_about`)}</span>
      </span>
      <span class="switch">
        <input id={`team-${key}`} type="checkbox" checked={t?.settings[key] ?? false} onChange={() => void flip(key)} class="switch-input" />
        <span class="switch-track" aria-hidden="true"><span class="switch-knob" /></span>
      </span>
    </label>
  );
  return (
    <div class="app">
      <div class="appbar">
        {wide && <><Mark /><span class="spacer" /></>}
        <button class="back" type="button" onClick={back}>{`‹ ${title}`}</button>
        {wide && <HeaderPills machine={machine} />}
        {!wide && <h1>{w('team.settings')}</h1>}
      </div>
      <div class="settings team-settings">
        {wide && <h1 class="settings-title">{fill('team.settings_title', { team: title })}</h1>}
        <p class="settings-sub">{w('team.settings_about')}</p>
        {said && <p class="team-said" role="alert">{said}</p>}
        <div class="fab7-group settings-group">{w('team.after_each_run')}</div>
        {row('auto_eval', 'auto_eval')}
        <div class="fab7-group settings-group">{w('team.learning')}</div>
        {row('auto_coach', 'learn')}
      </div>
    </div>
  );
}
