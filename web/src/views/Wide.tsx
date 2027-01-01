// A tablet or a desktop: the list beside the open agent, or beside the page
// that stands in its place. One layout for both.
import type { Machine } from '../api';
import { welcomed } from '../machine';
import * as m from '../said';
import { type View, historyOf } from '../nav';
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { evalOf } from '../evalline';
import * as L from '../layout';
import { focusPane, held, keptBefore, layout, most, over, room, show } from '../panes';
import { fill, w } from '../words';
import { AgentPane } from './Agent';
import { paneName } from './Agents';
import { Foot } from './Foot';
import { HistoryList } from './History';
import { MenuButton } from './Settings';
import { pageOf } from './pages';
import { SideKey, reading } from './Side';
import { HeaderPills, Strips } from './Status';
import { LayoutMenu, TabName, Tabs, dropped } from './Tabs';
import { Mark, TreeList, Woven } from './Tree';
import { NotKnown } from './Note';

/** Whether the list is shown or hidden: kept per browser. */
const LIST = 'weft.list';
const listShown = signal(((): boolean => {
  try {
    return localStorage.getItem(LIST) !== 'hidden';
  } catch {
    return true;
  }
})());
function toggleList(): void {
  listShown.value = !listShown.value;
  try {
    localStorage.setItem(LIST, listShown.value ? 'shown' : 'hidden');
  } catch {
    // Not kept: it is shown again next time.
  }
}

/** The list's toggle, at the top left of the header. */
function ListToggle() {
  const on = listShown.value;
  return (
    <button class={on ? 'list-toggle list-toggle--on' : 'list-toggle'} type="button" aria-label={w(on ? 'web.list.hide' : 'web.list.show')} aria-pressed={on} onClick={toggleList}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
        <line x1="6" y1="2.5" x2="6" y2="13.5" />
        {on && <rect x="2.2" y="3.2" width="3.1" height="9.6" fill="currentColor" stroke="none" />}
      </svg>
    </button>
  );
}

/** One pane: its tab bar, its agent, and where a held tab would land in it. */
function PaneBox({ machine, pane, many, open }: { machine: Machine; pane: L.Pane; many: boolean; open: string }) {
  const current = pane.id === L.active(layout.value).id;
  // The open agent in no pane (an Eval's reader) shows in
  // the pane you are in, which gives it the tab in front.
  const loose = current && L.paneOf(layout.value, open) === undefined ? open : null;
  const agent = loose ?? L.showing(pane);
  const a = [...m.agents.value, ...m.judges.value].find((x) => x.agent === agent);
  const to = over.value;
  const here = to && (('edge' in to && to.edge === pane.id) || ('middle' in to && to.middle === pane.id)) ? to : null;
  const name = m.agents.value.find((x) => x.agent === held.value);
  // A held tab over this pane: its outer fifth splits it that way, its middle takes it in.
  const onDragOver = (e: DragEvent) => {
    if (!held.value) return;
    e.preventDefault();
    const r = (e.currentTarget as Element).getBoundingClientRect();
    over.value = L.zone(pane.id, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  const head = <Tabs machine={machine.id} pane={pane} current={current || !many} controls={!many} loose={loose} />;
  return (
    <section
      class={current && many ? 'pane-box pane-box--current' : 'pane-box'}
      aria-label={a ? paneName(a) : undefined}
      onDragOver={onDragOver}
      onDrop={(e) => dropped(machine.id, e)}
    >
      {agent ? (
        // A press anywhere in a pane makes it the pane you are in.
        <AgentPane key={agent} machine={machine} agent={agent} pane={pane.id} onPick={() => (focusPane(machine.id, pane.id), show(machine.id, agent))} head={head} />
      ) : head}
      {here && (
        <div class={`drop-zone drop-zone--${'edge' in here ? here.side : 'middle'}`} aria-hidden="true">
          {name && <span class="tab drop-tab"><TabName a={name} /></span>}
        </div>
      )}
    </section>
  );
}

/** A level of the tree of panes: a pane, or panes side by side or one below another, sharing the space equally. */
function Level({ machine, node, open }: { machine: Machine; node: L.Node; open: string }) {
  if ('pane' in node) return <PaneBox machine={machine} pane={node.pane} many open={open} />;
  return (
    <div class={`panes-${node.axis}`}>
      {node.kids.map((kid) => {
        const first = 'pane' in kid ? kid.pane.id : L.panes({ root: kid, active: 0, next: 0, hidden: [] })[0].id;
        return <Level key={first} machine={machine} node={kid} open={open} />;
      })}
    </div>
  );
}

/** The panes, each with its own tabs; a window too small for the layout shows the pane you are in alone, the layout kept. */
function Agents({ machine, open }: { machine: Machine; open: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new ResizeObserver(() => (room.value = { width: el.clientWidth, height: el.clientHeight }));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const l = layout.value;
  const many = L.count(l) > 1 && L.count(l) <= most.value && L.fits(l, room.value);
  const active = L.active(l);
  const focused = [...m.agents.value, ...m.judges.value].find((x) => x.agent === front(open));
  const turbo = focused && m.tree.value.some((p) => p.project === focused.project && p.turbo);
  return (
    <div class={many ? 'panes panes--many' : 'panes'} ref={box} onDragLeave={(e) => !box.current?.contains(e.relatedTarget as Node | null) && (over.value = null)}>
      {many && (
        // Split, one bar above the panes: how many, the one you are in, and the layout.
        <div class="split-bar">
          <span class="split-said">
            {fill('panes.n', { n: String(L.count(l)) })}
            {focused && <> {w('panes.active')} <span class="split-focused">{`${paneName(focused)}${turbo ? ' ⚡' : ''}`}</span></>}
          </span>
          <LayoutMenu machine={machine.id} pane={active.id} />
          <SideKey agent={front(open)} pane={active.id} />
        </div>
      )}
      {many ? <div class="panes-grid"><Level machine={machine} node={l.root} open={open} /></div> : <PaneBox machine={machine} pane={active} many={false} open={open} />}
    </div>
  );
}

/** The agent of the tab in front, behind a page that takes its place. */
const behind = () => L.showing(L.active(layout.value)) ?? null;

/** The agent in front: the one the pane you are in shows, else the open one. */
function front(open: string): string {
  const l = layout.value;
  return L.paneOf(l, open) === undefined ? open : (L.showing(L.active(l)) ?? open);
}

export function Wide({ login, machine, view }: { login: string; machine: Machine; view: View }) {
  const agent = view.name === 'agent' ? view.agent : null;
  const inFront = agent && front(agent);
  const beside = agent !== null || !['tree', 'history', 'settings'].includes(view.name);
  // On an Eval's page, the agent whose work it read.
  const of = view.name === 'eval' ? Object.entries(m.sessions.value).find(([, t]) => evalOf(t.session.eval) === view.eval || t.evals.some((e) => e.id === view.eval))?.[0]
    : view.name === 'eval_opening' ? Object.entries(m.sessions.value).find(([, t]) => t.session.unit === view.unit)?.[0] : undefined;
  const past = historyOf();
  // Back on the list with the tabs this browser kept, as after a reload: the tab in front opens again.
  const kept = view.name === 'tree' && keptBefore.value && welcomed.value ? L.showing(L.active(layout.value)) : null;
  const keptRuns = kept !== null && m.agents.value.some((x) => x.agent === kept);
  useEffect(() => {
    if (kept && keptRuns) show(machine.id, kept);
  }, [kept, keptRuns, machine.id]);
  return (
    <div class="app">
      <div class="appbar">
        {/* The list hides only beside an agent or a page; with neither it is the page. */}
        {beside && <ListToggle />}
        <Mark />
        <span class="spacer" />
        <HeaderPills machine={machine} both />
        <MenuButton login={login} />
      </div>
      <Strips machine={machine} />
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {(listShown.value || !beside) && !(welcomed.value && m.tree.value.length === 0) && (
          <nav aria-label={w(past ? 'past.title' : 'web.agents')} class="tree-side">
            {past ? <HistoryList machine={machine} project={past} wide /> : <TreeList machine={machine} wide front={inFront ?? of ?? (view.name === 'start' ? behind() : null)} onAgent={(a) => show(machine.id, a)} />}
          </nav>
        )}
        <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <NotKnown />
          {agent ? <Agents machine={machine} open={agent} /> : pageOf(view, machine, true) ?? <Woven />}
          {/* One foot, for the agent in front. A subagent opened in its place takes no words. */}
          {inFront && !reading(inFront, L.active(layout.value).id) && <Foot key={inFront} agent={inFront} wide />}
        </main>
      </div>
    </div>
  );
}
