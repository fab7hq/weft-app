// A pane's tabs: its agents, in the person's order, each led by how it
// stands and named `project · harness`, a team's agent `team · agent`. A
// click shows it; a drag moves it; its ✕ hides it, the agent running on. The
// tabs scroll sideways, and the bar ends in the layout button. The tab in
// front is always the agent the pane shows: one opened that has no tab of its
// own, such as an Eval's reader, gets one at the end while it is shown. A
// right click on a tab opens what a person rarely needs for its agent.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import * as L from '../layout';
import { useLayer } from '../layers';
import * as m from '../said';
import { dropTab, held, hideTab, hideTabs, joinAll, most, nextPane, over, show, splitPane } from '../panes';
import { SHAPE, TONE, standsOf } from '../stands';
import { teamOfAgent, teamPaneName } from '../teampanes';
import { calledOf, w } from '../words';
import { AgentItems, Item, keepFocus } from './AgentMenu';
import { SideKey } from './Side';

/** A pane's title: a team agent's is `<team> · <agent>`, any other's `<project> · <harness>`. */
export function tabTitle(a: m.Agent): string {
  const t = teamOfAgent(m.weaves.value, a.project, a.agent);
  return t ? teamPaneName(t) : `${a.project} · ${calledOf(a)}`;
}

/** A tab's shape and name. */
export function TabName({ a }: { a: m.Agent }) {
  const { mark, said } = standsOf(a.agent);
  return (
    <>
      <span class={`tab-shape${TONE[mark]}`} role="img" aria-label={said}>{SHAPE[mark]}</span>
      {tabTitle(a)}
      {m.tree.value.some((p) => p.project === a.project && p.turbo) && <span class="tab-turbo"> ⚡</span>}
    </>
  );
}

/** A dragged tab let go where it would land. */
export function dropped(machine: string, e: DragEvent): void {
  e.preventDefault();
  e.stopPropagation();
  const [agent, to] = [held.value, over.value];
  held.value = null;
  over.value = null;
  if (agent && to) dropTab(machine, agent, to);
}

/** The tab menu open: its pane's tabs, the one right-clicked, and where. */
export const tabMenu = signal<{ pane: number; tabs: string[]; agent: string; x: number; y: number } | null>(null);

/** A tab's right-click menu, at the pointer: an item that would close nothing is left out. */
export function TabMenu({ machine, pane }: { machine: string; pane: number }) {
  const open = tabMenu.value?.pane === pane ? tabMenu.value : null;
  const shut = () => (tabMenu.value = null);
  useLayer(open !== null, 'menu', shut, '.tab-menu');
  // Kept inside the window, whatever it holds.
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    if (!open || !box.current) return;
    const { offsetWidth: w_, offsetHeight: h } = box.current;
    setAt({ left: Math.max(0, Math.min(open.x, innerWidth - w_ - 4)), top: Math.max(0, Math.min(open.y, innerHeight - h - 4)) });
  }, [open]);
  if (!open) return null;
  const i = open.tabs.indexOf(open.agent);
  const items = ([
    ['tab.close', [open.agent]],
    ['tab.close_others', open.tabs.filter((t) => t !== open.agent)],
    ['tab.close_right', open.tabs.slice(i + 1)],
  ] as [string, string[]][]).filter(([, agents]) => agents.length > 0);
  return (
    <div ref={box} class="tab-menu layout-menu" role="menu" style={{ left: `${at.left}px`, top: `${at.top}px` }}>
      <AgentItems machine={machine} agent={open.agent} shut={shut} amid={items.map(([word, agents]) => <Item key={word} act={() => (shut(), word === 'tab.close' ? hideTab(machine, open.agent) : hideTabs(machine, agents))}>{w(word)}</Item>)} />
    </div>
  );
}

/** The four-pane icon. */
const Icon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
    <rect x="1.5" y="1.5" width="13" height="13" rx="2" />
    <line x1="8" y1="1.5" x2="8" y2="14.5" />
    <line x1="1.5" y1="8" x2="14.5" y2="8" />
  </svg>
);

/** The layout button and its menu: an item that cannot apply says why above the bar. */
export function LayoutMenu({ machine, pane }: { machine: string; pane: number }) {
  const [open, setOpen] = useState(false);
  useLayer(open, 'menu', () => setOpen(false), '.layout-at');
  if (most.value < 2) return null;
  const items: [string, () => void][] = [
    ['web.layout.split_right', () => splitPane(machine, pane, 'right')],
    ['web.layout.split_down', () => splitPane(machine, pane, 'down')],
    ['web.layout.next_pane', () => nextPane(machine, pane)],
    ['web.layout.join', () => joinAll(machine)],
  ];
  return (
    <div class="layout-at">
      <button class="layout-button" type="button" aria-label={w('act.layout')} aria-haspopup="menu" aria-expanded={open} onMouseDown={keepFocus} onClick={() => setOpen(!open)}>
        <Icon />
        <span class="layout-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div class="layout-menu" role="menu" aria-label={w('act.layout')}>
          {items.map(([word, act]) => (
            <button key={word} type="button" role="menuitem" onMouseDown={keepFocus} onClick={() => (setOpen(false), act())}>{w(word)}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A pane's tab bar: its tabs, then the layout button. `current`: the pane you are in; `loose`: the agent it shows that has no tab of its own. */
export function Tabs({ machine, pane, current, controls = true, loose = null }: { machine: string; pane: L.Pane; current: boolean; controls?: boolean; loose?: string | null }) {
  const bar = over.value && 'bar' in over.value && over.value.bar === pane.id;
  // The tab in front is scrolled into view whenever another comes to the front.
  const strip = useRef<HTMLElement>(null);
  const front = loose ?? pane.tabs[pane.shown];
  const own = loose ? [...m.agents.value, ...m.judges.value].find((x) => x.agent === loose) : undefined;
  useEffect(() => {
    strip.current?.querySelector('[data-shown="true"]')?.closest('.tab')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [front]);
  // Where along the bar a held tab would go: before the first tab whose middle is past the pointer.
  const along = (e: DragEvent) => {
    if (!held.value) return;
    e.preventDefault();
    e.stopPropagation();
    const tabs = [...(e.currentTarget as Element).querySelectorAll('.tab')];
    const at = tabs.findIndex((t) => {
      const r = t.getBoundingClientRect();
      return r.left + r.width / 2 > e.clientX;
    });
    over.value = { bar: pane.id, at: at < 0 ? tabs.length : at };
  };
  // The pane's tabs as they are drawn.
  const drawn = pane.tabs.filter((id) => m.agents.value.some((x) => x.agent === id));
  const menu = (e: MouseEvent, agent: string) => {
    e.preventDefault();
    tabMenu.value = { pane: pane.id, tabs: drawn, agent, x: e.clientX, y: e.clientY };
  };
  return (
    <div class={bar ? 'tab-row tab-row--drop' : 'tab-row'}>
      <nav ref={strip} class="tabs" aria-label={w('web.tabs')} onDragOver={along} onDrop={(e) => dropped(machine, e)}>
        {pane.tabs.map((id, i) => {
          const a = m.agents.value.find((x) => x.agent === id);
          if (!a) return null;
          const needs = standsOf(id).mark === 'needs';
          const shown = !loose && i === pane.shown;
          return (
            // The tab and its ✕ are two buttons side by side: a control inside a button has no name of its own.
            <div
              key={id}
              draggable
              class={needs ? 'tab tab--needs-you' : 'tab'}
              data-held={held.value === id ? 'true' : undefined}
              onDragStart={(e) => {
                e.dataTransfer?.setData('text/plain', id);
                held.value = id;
              }}
              onDragEnd={() => ((held.value = null), (over.value = null))}
              onContextMenu={(e) => menu(e, id)}
            >
              <button
                type="button"
                class="tab-name"
                data-needs-you={needs ? 'true' : undefined}
                data-shown={shown ? 'true' : undefined}
                aria-current={shown && current ? 'page' : undefined}
                onClick={() => show(machine, id)}
              >
                <TabName a={a} />
              </button>
              <button type="button" class="tab-close" aria-label={w('act.close')} onMouseDown={keepFocus} onClick={() => hideTab(machine, id)}>
                ✕
              </button>
            </div>
          );
        })}
        {own && (
          // Not in the layout: it cannot be dragged, and its ✕ goes back to the pane's own tab.
          <div key={own.agent} class={standsOf(own.agent).mark === 'needs' ? 'tab tab--needs-you' : 'tab'}>
            <button type="button" class="tab-name" data-shown="true" aria-current={current ? 'page' : undefined}>
              <TabName a={own} />
            </button>
            <button type="button" class="tab-close" aria-label={w('act.close')} onMouseDown={keepFocus} onClick={() => hideTab(machine, own.agent)}>
              ✕
            </button>
          </div>
        )}
      </nav>
      {/* Split, these are once above the panes, for the one you are in. */}
      {controls && <LayoutMenu machine={machine} pane={pane.id} />}
      {controls && front && <SideKey agent={front} pane={pane.id} />}
      <TabMenu machine={machine} pane={pane.id} />
    </div>
  );
}
