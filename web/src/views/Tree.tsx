// The list beside the workspace, and a phone's first page: each project's
// agents, its teams, and the way to its history. An agent leads with how it
// stands, a shape and its word. One search at the top narrows every project
// to the agents and teams that match.
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import { agentTime, clockHere } from '../bar';
import { stopsOf } from '../closing';
import * as J from '../jobs';
import * as m from '../machine';
import { go } from '../nav';
import { useLayer } from '../layers';
import { SHAPE, TONE, standsOf } from '../stands';
import { failed, why } from '../waits';
import { teamOfAgent, titleOf } from '../weave';
import { resolvedTheme } from '../theme';
import { agentName, calledOf, fill, w } from '../words';
import { Item } from './AgentMenu';
import { useBusy } from './Busy';
import { Confirm } from './Confirm';
import { HeaderPills, Strips } from './Status';
import { Dot } from './Wait';
import { TeamsRows } from './Weave';
import { NotKnown } from './Note';

/** The search: what is typed. */
const query = signal('');

/** The projects this browser has folded, by name. */
const FOLDS = 'weft.folded';
const folded = signal<string[]>(read());

function read(): string[] {
  try {
    return JSON.parse(localStorage.getItem(FOLDS) ?? '[]');
  } catch {
    return [];
  }
}

function fold(key: string): void {
  folded.value = folded.value.includes(key) ? folded.value.filter((k) => k !== key) : [...folded.value, key];
  try {
    localStorage.setItem(FOLDS, JSON.stringify(folded.value));
  } catch {
    // A private window keeps the fold for this page only.
  }
}

/** Weft's banner: its woven mark and its name, as the desktop draws them. */
export function Mark() {
  return <img class="mark" src={banner()} alt="Weft" />;
}

/** The banner drawn for the sheet shown. */
const banner = () => `/icons/weft-banner-${resolvedTheme.value}.svg`;

/** The checklist's lines: what each says, and how to make it hold while it does not. */
const NEEDS = [
  ['ringframe', 'tree.has_ringframe', 'tree.ringframe_how'],
  ['git', 'tree.has_git', 'tree.git_how'],
  ['commit', 'tree.has_commit', 'tree.commit_how'],
] as const;

/** RingFrame is not set up in this project yet: what it still needs, as the machine's RingFrame said. */
function Checklist({ needs }: { needs: m.Needs }) {
  return (
    <div class="checklist">
      <p class="checklist-said">{w('tree.not_set_up')}</p>
      <ul aria-label={w('tree.not_set_up')}>
        {NEEDS.map(([fact, said, how]) => {
          const held = needs[fact];
          return (
            <li key={fact} data-held={String(held)}>
              <span class="checklist-mark">{held === null ? '?' : held ? '✓' : '✗'}</span>
              <span class="checklist-what">{w(said)}</span>
              <span class="checklist-how">{held === false ? w(how) : ''}</span>
            </li>
          );
        })}
      </ul>
      <p class="checklist-said checklist-said--last">{w('tree.sets_it_up')}</p>
    </div>
  );
}

/** Weft prepares this folder for RingFrame, in the checklist's place while it runs. */
const Preparing = () => (
  <div class="tree-preparing" role="status"><Dot /><span>{w('tree.preparing')}</span></div>
);

/** Connecting: the tree's shape, with no words until the machine answers. */
function Skeleton() {
  const bars: [number, number][] = [[16, 120], [32, 173], [48, 226], [16, 159], [32, 212]];
  return (
    <div class="tree tree-skeleton" aria-busy="true">
      {bars.map(([at, width], i) => (
        <div key={i} class="tree-row" style={{ paddingLeft: `${at}px` }}>
          <span class="skeleton-bar" style={{ width: `${width}px` }} />
        </div>
      ))}
    </div>
  );
}

/** A project's sessions but its teams' panes, which are on their team's page. */
export const mineOf = (p: m.Project) => p.agents.rows.filter((s) => !teamOfAgent(m.weaves.value, p.project, s.agent));

/** A session row's key: its id, or, for a running agent whose app has named no session yet, its agent. */
export const rowKey = (s: m.Session) => s.session || s.agent || '';

/** How a row's session stands: as its machine says while a tab holds it, else ended. */
export const rowStands = (s: m.Session) => (s.agent && (s.state !== 'ended' || m.sessions.value[s.agent]) ? standsOf(s.agent) : { mark: s.state === 'ended' ? ('ended' as const) : ('unknown' as const), said: w(s.state === 'ended' ? 'session.ended' : 'session.unknown') });

/** What an agent's row draws, here and in a phone's list of agents: its shape, what it was asked (else its app), then its app, how it stands and when. */
export function AgentRowBody({ p, s }: { p: m.Project; s: m.Session }) {
  const { mark, said } = rowStands(s);
  const over = mark === 'ended';
  return (
    <>
      <span class={`agent-dot${TONE[mark]}`} data-needs-you={mark === 'needs' ? 'true' : undefined} aria-hidden="true">{SHAPE[mark]}</span>
      <span class="agent-text">
        <span class="agent-line">
          <span class={`agent-title${s.title || !over ? '' : ' agent-title--unnamed'}${over ? ' agent-title--off' : ''}`}>{agentName(s)}</span>
          {!over && p.turbo && <span class="agent-turbo">⚡</span>}
        </span>
        <span class="agent-about">{[...(s.title ? [calledOf(s)] : []), said, agentTime(s.at)].filter(Boolean).join(' · ')}</span>
      </span>
    </>
  );
}

/** Go to a row's session: its tab, or, with none to show, its conversation in History. */
export function openRow(machine: string, p: m.Project, s: m.Session, onAgent: (agent: string) => void): void {
  if (s.agent) onAgent(s.agent);
  else if (s.session) go({ name: 'past_session', machine, project: p.project, session: `${s.harness}/${s.session}` });
}

function AgentRow({ p, s, moves }: { p: m.Project; s: m.Session; moves: Moves }) {
  const on = moves.wide && s.agent !== null && moves.front === s.agent;
  const name = `${agentName(s)} · ${calledOf(s)}`;
  const open = () => openRow(moves.machine.id, p, s, moves.onAgent);
  return (
    <div class="tree-row tree-row--agent" role="treeitem" tabIndex={0} aria-label={name} aria-selected={on} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()}>
      <AgentRowBody p={p} s={s} />
      {!moves.wide && <span class="tree-more" aria-hidden="true">›</span>}
    </div>
  );
}

interface Moves {
  machine: Machine;
  wide: boolean;
  /** The agent in front, or the one whose Eval is open. */
  front: string | null;
  onAgent: (agent: string) => void;
}

/** The search box: ✕ clears it. */
function Search() {
  const text = query.value;
  return (
    <div class={text ? 'tree-search tree-search--on' : 'tree-search'}>
      <span class="tree-glass" aria-hidden="true">⌕</span>
      <input
        class="tree-field"
        type="search"
        aria-label={w('tree.search_placeholder')}
        placeholder={w('tree.search_placeholder')}
        autocomplete="off"
        value={text}
        onInput={(e) => (query.value = (e.target as HTMLInputElement).value)}
      />
      {text && <button class="tree-clear" type="button" aria-label={w('web.search.clear')} onClick={() => (query.value = '')}>✕</button>}
    </div>
  );
}

/** A project Weft on the machine reopened after it ended uncleanly:
 * when, that its agents ended, and Dismiss, which closes it there. */
function Reopened({ p, machine }: { p: m.Project; machine: Machine }) {
  // Why not stays said until the person acts again.
  const b = useBusy(`project ${p.project}`);
  const dismiss = async (e: Event) => {
    e.stopPropagation();
    const said = await b.press('dismiss', async () => {
      const answer = await m.request({ type: 'act', act: 'dismiss', project: p.project });
      return answer ? (answer.type === 'error' ? why(answer) : null) : w('web.why.not_connected');
    });
    if (said) failed.value = said;
  };
  return (
    <div class="reopened" role="note">
      <p class="reopened-notice">{fill('web.reopened.notice', { machine: machine.name, time: clockHere(p.reopened ?? 0) })}</p>
      <button class="start-button reopened-dismiss" type="button" aria-busy={b.shows('dismiss') || undefined} onClick={(e) => void dismiss(e)}>{w('web.reopened.dismiss')}</button>
    </div>
  );
}

/** A project row's ⋯: closing it, everywhere, once the person has seen what stops. */
function ProjectMore({ p }: { p: m.Project }) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  useLayer(open, 'menu', () => setOpen(false), '.tree-more-at');
  const stops = sure ? stopsOf(p) : null;
  // It goes from the list once its machine has closed it, and this with it.
  const close = async () => {
    const answer = await m.request({ type: 'act', act: 'close', project: p.project });
    if (!answer) return w('web.why.not_connected');
    if (answer.type === 'error') return why(answer);
    setSure(false);
    return null;
  };
  // Its presses are its own: the row under it folds.
  return (
    <span class="tree-more-at" role="none" onClick={(e) => e.stopPropagation()}>
      <button class="tree-plus" type="button" aria-label={fill('web.project.menu', { project: p.project })} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>⋯</button>
      {open && <div class="layout-menu" role="menu"><Item act={() => (setOpen(false), setSure(true))}>{fill('desktop.project.menu_close', { project: p.project })}</Item></div>}
      {sure && <Confirm act={stops ? 'close_running_project' : 'close_project'} about={{ project: p.project }} stops={stops} onProceed={close} onClose={() => setSure(false)} />}
    </span>
  );
}

const Section = ({ name }: { name: string }) => <div class="tree-section" role="none"><span class="tree-section-name">{name}</span></div>;

/** A project's rows; searching for `q`, those that match, every project open. */
function ProjectRows({ p, moves, q }: { p: m.Project; moves: Moves; q: string }) {
  const { machine } = moves;
  const l = q.toLowerCase();
  const has = (...t: (string | null)[]) => t.some((x) => x?.toLowerCase().includes(l));
  const agents = mineOf(p).filter((s) => has(calledOf(s), s.title, s.session));
  const teams = (m.weaves.value[p.project] ?? []).filter((v) => has(titleOf(String(v.weave))));
  const open = q !== '' || !folded.value.includes(p.project);
  const prep = J.preparing(p.project);
  return (
    <div role="none">
      <div class="tree-row tree-row--project" role="treeitem" tabIndex={0} aria-label={p.project} aria-expanded={open} onClick={() => !q && fold(p.project)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && !q && fold(p.project)}>
        <span class="tree-fold" aria-hidden="true">{open ? '▾' : '▸'}</span>
        <span class="tree-name">{p.project}</span>
        {/* What a search found, or a project reopened; folded, what waits in it. */}
        {(q || p.reopened) && <span class="tree-aside">{q ? fill('tree.match', { n: String(agents.length + teams.length) }) : w('web.reopened')}</span>}
        {!open && !p.reopened && p.needs > 0 && <span class="tree-aside needs" data-needs-you="true">{`■ ${p.needs}`}</span>}
        <ProjectMore p={p} />
        <button class="tree-plus" type="button" aria-label={fill('web.start.in', { project: p.project })} onClick={(e) => (e.stopPropagation(), go({ name: 'start', machine: machine.id, from: p.project, project: p.project }))}>+</button>
      </div>
      {open && p.reopened && <Reopened p={p} machine={machine} />}
      {open && !q && (prep ? <Preparing /> : p.setup && <Checklist needs={p.setup} />)}
      {open && (!q || agents.length > 0) && <Section name={w('tree.agents')} />}
      {open && !q && agents.length === 0 && <p class="tree-next">{w('tree.no_agents')}</p>}
      {open && agents.map((s) => <AgentRow key={rowKey(s)} p={p} s={s} moves={moves} />)}
      {open && (!q || teams.length > 0) && <TeamsRows machine={machine.id} project={p.project} onAgent={moves.onAgent} only={q ? teams : undefined} />}
      {open && !q && (
        <>
          <Section name={w('past.section')} />
          <div class="tree-row tree-row--earlier" role="treeitem" tabIndex={0} aria-label={w('past.title')} onClick={() => go({ name: 'history', machine: machine.id, project: p.project })} onKeyDown={(e) => e.key === 'Enter' && go({ name: 'history', machine: machine.id, project: p.project })}>
            <span class="tree-name">{w('past.open')}</span>
          </div>
        </>
      )}
    </div>
  );
}

/** Whether a project has an agent or a team the search finds. */
const found = (p: m.Project, q: string) => {
  const has = (...t: (string | null)[]) => t.some((x) => x?.toLowerCase().includes(q.toLowerCase()));
  return mineOf(p).some((s) => has(calledOf(s), s.title, s.session)) || (m.weaves.value[p.project] ?? []).some((v) => has(titleOf(String(v.weave))));
};

export function TreeList({ machine, onAgent, wide = false, front = null }: { machine: Machine; onAgent: (agent: string) => void; wide?: boolean; front?: string | null }) {
  if (!m.welcomed.value) return <Skeleton />;
  if (m.tree.value.length === 0) return null;
  const q = query.value.trim();
  const projects = q ? m.tree.value.filter((p) => found(p, q)) : m.tree.value;
  return (
    <>
      <Search />
      <div class="tree" role="tree" aria-label={w('web.agents')}>
        {projects.map((p) => <ProjectRows key={p.project} p={p} moves={{ machine, wide, front, onAgent }} q={q} />)}
        {q && projects.length === 0 && <p class="tree-next">{fill('tree.search_none', { q })}</p>}
      </div>
    </>
  );
}

/** With nothing to show beside the list: Weft's banner; no project open, where to open one. */
export function Woven() {
  // While it connects the threads weave.
  const weaving = !m.welcomed.value;
  const none = !weaving && m.tree.value.length === 0;
  return (
    <div class={weaving ? 'woven hairline-grid woven--weaving' : 'woven hairline-grid'}>
      <img class="woven-mark" src={banner()} alt="" aria-hidden="true" />
      {none && <p class="woven-said">{w('web.workspace.empty')}</p>}
    </div>
  );
}

/** A phone's own bar: the app, what waits, its settings. */
export function PhoneBar({ machine }: { machine: Machine }) {
  return (
    <div class="appbar">
      <Mark />
      <span class="spacer" />
      <HeaderPills machine={machine} />
      <button class="menu" type="button" aria-label={w('menu')} onClick={() => go({ name: 'settings', machine: machine.id })}>☰</button>
    </div>
  );
}

/** The phone's first page. */
export function TreePage({ machine }: { machine: Machine }) {
  return (
    <div class="app">
      <PhoneBar machine={machine} />
      <Strips machine={machine} />
      <NotKnown />
      {m.welcomed.value && m.tree.value.length === 0 ? <Woven /> : <TreeList machine={machine} onAgent={(agent) => go({ name: 'agent', machine: machine.id, agent })} />}
    </div>
  );
}
