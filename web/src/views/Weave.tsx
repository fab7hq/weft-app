// A team (cards 20.1, 20.7, 20.8): its head with Change, Settings and Stop,
// what needs you, its rows and its work; a draft (20.10): its head with
// Delete and Change, and its rows alone; its Settings (20.11); and TEAMS in
// the tree. The rows are one component, on every team screen: one line each
// on a desktop's page, two beside a pane and on a phone. Every act is the
// machine's: the row's own button is the one confirmation.
import { useEffect, useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { back, go, here } from '../nav';
import { show } from '../panes';
import { type Geometry, type Need, PAGE, PANEL, PHONE, type Team, type Tone, type Under, type View, agentOfPane, crossingOf, linesOf, teamOf, teamRow, titleOf } from '../weave';
import { fill, w } from '../words';
import { evalWork } from './Bar';
import { HeaderPills } from './Status';
import { Mark } from './Tree';

/** A team's view, as the machine last said it. */
export const viewOf = (project: string, weave: string): View | undefined => m.weaves.value[project]?.find((x) => x.weave === weave);

/** The work an item is, by its root Ask: its title in the tree. */
export const itemTitle = (project: string) => (item: string) => m.tree.value.find((p) => p.project === project)?.work.units.find((u) => u.unit === item)?.title ?? null;

/** A team, as its screens show it, now. */
export function useTeam(project: string, weave: string): Team | null {
  const view = viewOf(project, weave);
  return view ? teamOf(view, itemTitle(project), Date.now()) : null;
}

export const toneClass = (t: Tone) => (t === 'teal' ? 'good' : t === 'amber' ? 'needs' : t === 'muted' ? 'dim' : t === 'faint' ? 'faint' : t === 'accent' ? 'accent' : '');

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
        const on = (v?.name === 'team' || v?.name === 'new_team' || v?.name === 'team_settings') && v.project === project && v.weave === name;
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
 * and Seal; nothing for the lead. Each row draws its own part, so what sits under a row leaves the lines whole. */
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

/** The team's rows, and under them what starts it. A row with a live pane opens it. On a team's page, what needs the
 * person sits under the row or the trigger it is about (`under`), the lines going on beside it. A team still being
 * made draws its lines dashed (`sketch`). */
export function TeamRows({ team, layout, opener, under, sketch = false }: { team: Team; layout: Layout; opener?: (pane: number) => (() => void) | null; under?: (at: Under) => preact.ComponentChildren; sketch?: boolean }) {
  const g = GEOMETRY[layout];
  const { width } = linesOf(team.rows, team.edges, team.lanes, g);
  const page = layout === 'page';
  // What sits under row `i`, the lines that go on past it in its margin.
  const below = (at: Under) => {
    const items = under?.(at);
    if (!items || (Array.isArray(items) && items.length === 0)) return null;
    const lines = at.at === 'line' ? crossingOf(team.rows, team.edges, team.lanes, g, at.i) : [];
    return (
      <div key={`under ${at.at} ${at.i}`} class="team-under">
        <span class="team-under-gut" aria-hidden="true">
          {lines.map((l, k) => <span key={k} class={l.dashed ? 'team-under-line team-under-line--back' : 'team-under-line'} style={{ left: `${l.x - 0.75}px` }} />)}
        </span>
        <div class="team-under-items">{items}</div>
      </div>
    );
  };
  return (
    <div class={`team-rows team-rows--${layout}`} style={{ '--gut': `${width}px` }}>
      <div class="team-rows-body">
        {team.rows.map((r, i) => {
          const go = r.pane !== null && opener ? opener(r.pane) : null;
          const faint = r.faint ? ' faint' : r.changed ? ' accent' : '';
          const name = go ? (
            <button type="button" class="team-row-name team-row-go" onClick={go}>{`${r.name} ${layout === 'phone' ? '›' : '↗'}`}</button>
          ) : <span class={`team-row-name${faint}`}>{r.name}</span>;
          const app = <span class={`team-row-app${r.changed ? ' accent' : ''}`}>{r.note ? `${r.app} · ${r.note}` : r.app}</span>;
          const state = <span class={`team-row-state ${r.state ? toneClass(r.state.tone) : ''}`}>{r.state?.said ?? ''}</span>;
          return page ? (
            [<div key={i} class={`team-row team-row--${r.kind}`}>
              <span class="team-row-gut"><Lines team={team} g={g} at={i} sketch={sketch} /></span>
              {name}
              {app}
              {state}
            </div>, below({ at: 'line', i })]
          ) : (
            [<div key={i} class={`team-row team-row--${r.kind}`}>
              <span class="team-row-gut"><Lines team={team} g={g} at={i} sketch={sketch} /></span>
              <span class="team-row-text">
                {name}
                {app}
              </span>
              {state}
            </div>, below({ at: 'line', i })]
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
      {team.starts.map((_, i) => below({ at: 'start', i }))}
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
const statusOf = (x: { status: string; tone: Tone }) => (x.tone === 'amber' ? `■ ${x.status}` : x.status);

const ACT: Record<NonNullable<Need['act']>, [string, boolean]> = {
  send: ['act.send', true], eval: ['act.eval', true], restart: ['team.restart', true], accept: ['team.accept', true], open: ['team.open', false],
};

/** The team's screen, scrolled to the notice `at` names when one does. */
export function TeamScreen({ machine, project, weave, at, wide }: { machine: Machine; project: string; weave: string; at?: string; wide: boolean }) {
  const team = useTeam(project, weave);
  const shown = team !== null;
  useEffect(() => {
    if (!at || !shown) return;
    const it = [...document.querySelectorAll<HTMLElement>('[data-notice]')].find((e) => e.dataset.notice === at);
    it?.scrollIntoView?.({ block: 'center' });
  }, [at, shown]);
  // The staged step or the proposal opened by a click on its row, with the step's words as the person changed them.
  const [open, setOpen] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const change = () => go({ name: 'new_team', machine: machine.id, project, weave });
  const settings = () => go({ name: 'team_settings', machine: machine.id, project, weave });
  const doing = async (key: string, run: () => Promise<string | null>) => {
    setBusy(key);
    setSaid(null);
    const why = await run();
    setBusy(null);
    if (why) setSaid(why);
    return why;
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
  const evalOf = (item: string) => {
    const unit = m.tree.value.find((p) => p.project === project)?.work.units.find((u) => u.unit === item);
    return void evalWork(project, item, unit?.eval ?? null);
  };
  const act = (n: Need) => {
    switch (n.act) {
      case 'send': return void send(n);
      case 'accept': return void card(n, 'accept');
      case 'restart': return void verb('start');
      case 'open': return openAgent(machine.id, project, n.pane, wide);
      case 'eval': return n.item ? evalOf(n.item) : undefined;
    }
  };
  // A click on a row opens what it is about: a staged step or a proposal in place, else the agent's pane or the work.
  const click = (n: Need) => {
    if (n.kind !== 'card') return setOpen(open?.id === n.id ? null : { id: n.id, text: n.text });
    if (n.pane !== null && n.act === 'open') return openAgent(machine.id, project, n.pane, wide);
    openWork(n.item);
  };
  // What needs the person, under what it is about: what it is, then when and about; its main action and ✕ each in
  // their own place, so every row's buttons line up. A staged step or a proposal opens under it. Once read, its
  // edge is grey and it has no ✕.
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
        {opened && n.kind === 'proposal' && (
          <>
            <pre class="team-change">{n.text}</pre>
            <div class="team-acts">
              <Btn label={w('team.drop')} busy={busy === `${n.id} drop_proposal`} onClick={() => void card(n, 'drop_proposal')} />
            </div>
          </>
        )}
      </div>
    );
  };
  const under = (at: Under) => (team?.asks ?? []).filter((n) => n.under?.at === at.at && n.under.i === at.i).map(item);
  // Dismiss all, at the head of the section where the first card not read yet sits.
  const inTeam = (team?.asks ?? []).some((n) => n.kind === 'card' && !n.read && n.under?.at !== 'work');
  const count = team && team.dismissAll && (
    <span class="team-sec-acts">
      <Btn label={w('team.dismiss_all')} busy={busy === 'dismiss_all'} onClick={() => void doing('dismiss_all', () => m.weaveAct(project, 'dismiss_all', team.name))} />
    </span>
  );
  const draft = team?.draft === true;
  // What it waits for is in the bell and under its rows, not in its head.
  const standing = team && (draft ? ['○ ', 'team.draft', 'team-standing--draft'] : team.standing === 'working' ? ['● ', 'team.working', 'good'] : team.standing === 'waits' ? null : ['○ ', 'team.stopped', 'dim']);
  const standingSaid = standing && <span class={`team-standing ${standing[2]}`}>{standing[0]}{w(standing[1])}</span>;
  const stopStart = team && (team.running
    ? <Btn label={w('team.stop')} busy={busy === 'stop'} onClick={() => void verb('stop')} />
    : <Btn label={w('act.start')} busy={busy === 'start'} onClick={() => void verb('start')} />);
  const changeBtn = <Btn label={w('team.change')} onClick={change} />;
  const settingsBtn = <Btn label={w('team.settings')} onClick={settings} />;
  const deleteBtn = <Btn label={w('team.delete')} busy={busy === 'delete'} onClick={() => void remove()} />;
  const body = team && (
    <>
      {said && <p class="team-said" role="alert">{said}</p>}
      <Sec label={w('team.team_label')}>{!draft && inTeam && count}</Sec>
      <TeamRows team={team} layout={wide ? 'page' : 'phone'} opener={openerOf(machine.id, project, wide)} under={draft ? undefined : under} />
      {!draft && team.work.length > 0 && (
        <>
          <Sec label={w('team.work_label')}>{!inTeam && count}</Sec>
          <div class="team-box team-work">
            {team.work.map((x, i) => [
              <div key={x.item} class="team-wk">
                <div class="team-wk-main">
                  <span class="team-wk-title">{x.title}</span>
                  {!wide && <span class={`team-wk-status ${toneClass(x.tone)}`}>{statusOf(x)}</span>}
                </div>
                {x.said && <span class="team-wk-said">{x.said}</span>}
                {!wide && x.when && <span class="team-when">{x.when}</span>}
                {wide && (
                  <span class="team-wk-end">
                    <span class={`team-wk-status ${toneClass(x.tone)}`}>{statusOf(x)}</span>
                    {x.when && <span class="team-when">{x.when}</span>}
                  </span>
                )}
              </div>,
              under({ at: 'work', i }).length > 0 && <div key={`${x.item} under`} class="team-under team-under--work"><div class="team-under-items">{under({ at: 'work', i })}</div></div>,
            ])}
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
        {team && changeBtn}
      </div>
      <div class="team-page">
        {team && (
          <>
            <p class="team-sub team-sub--phone">{team.does}</p>
            <div class="team-top">
              {standingSaid ?? <span class="team-standing" />}
              {draft ? deleteBtn : <>{settingsBtn}{stopStart}</>}
            </div>
          </>
        )}
        {body}
      </div>
    </div>
  );
}

/** A team's Settings (20.11): whether its run's Eval starts on its own, and whether it learns from Seals.
 * A switch sends that one setting; the view the machine says next is the switches' state. */
export function TeamSettings({ machine, project, weave, wide }: { machine: Machine; project: string; weave: string; wide: boolean }) {
  const view = viewOf(project, weave);
  const t = view ? teamOf(view, () => null, Date.now()) : null;
  const [said, setSaid] = useState<string | null>(null);
  const title = titleOf(weave);
  const flip = async (key: 'auto_eval' | 'learn') => {
    if (!t) return;
    setSaid(null);
    const r = await m.weaveVerb(project, { verb: 'settings', name: weave, [key]: !t.settings[key] });
    if ('why' in r) setSaid(r.why);
    else if (r.answer.saved !== true) setSaid(String(r.answer.why ?? r.answer.refused ?? ''));
  };
  const row = (key: 'auto_eval' | 'learn') => (
    <label for={`team-${key}`} class="settings-row">
      <span class="settings-text">
        <span>{w(`team.${key}`)}</span>
        <span class="settings-sub">{w(`team.${key}_about`)}</span>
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
        {row('auto_eval')}
        <div class="fab7-group settings-group">{w('team.learning')}</div>
        {row('learn')}
      </div>
    </div>
  );
}
