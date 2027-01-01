// What one agent has running, beside its conversation: its subagents, the
// commands it left running, what it waits for and its own list of steps. Its
// button ends the agent's bar; on a phone the pane lies over the conversation.
// A subagent's row opens its own conversation in place of the agent's.
import { signal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { useLayer } from '../layers';
import { link } from '../machine';
import * as m from '../said';
import { type Child, type SideRow, childOf, runsIn, sideOf } from '../session';
import { fill, w } from '../words';
import { does } from '../speak';
import { keepFocus } from './AgentMenu';
import { Icon, Sign } from './Icon';
import { useNow } from './Wait';

/** The panes of a wide window it is open in: kept per browser. */
const SIDE = 'weft.side';
const kept = (): number[] => {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(SIDE) ?? '[]');
    return Array.isArray(all) ? all.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
};
const beside = signal(kept());
/** The agent it is open over on a phone. */
const over = signal<string | null>(null);

/** The subagent whose conversation stands in place of its agent's, in a pane of a wide window or on a phone. */
const reads = signal<Record<string, string>>({});
const at = (agent: string, pane: number | null) => `${pane ?? ''} ${agent}`;

function open(agent: string, pane: number | null, child: string): void {
  reads.value = { ...reads.value, [at(agent, pane)]: child };
  over.value = null;
}

/** That subagent, while its agent still tells of it. */
export function reading(agent: string, pane: number | null): Child | null {
  const [s, id] = [m.sessions.value[agent]?.session, reads.value[at(agent, pane)]];
  return s && id !== undefined ? childOf(s, id, Date.now()) : null;
}

/** What it is, how it stands, and the way back to its agent. */
export function ChildHead({ agent, pane, child }: { agent: string; pane: number | null; child: Child }) {
  const s = m.sessions.value[agent].session;
  const now = useNow(child.works);
  const back = () => {
    const { [at(agent, pane)]: _, ...rest } = reads.value;
    reads.value = rest;
  };
  return (
    <div class="sub-head">
      <button class="rf-link" type="button" onClick={back}>{`‹ ${s.harness}`}</button>
      <b title={child.name}>{child.name}</b>
      <span>{childOf(s, child.id, now)?.said}</span>
    </div>
  );
}

const isOpen = (agent: string, pane: number | null) => (pane === null ? over.value === agent : beside.value.includes(pane));

function toggle(agent: string, pane: number | null): void {
  const was = isOpen(agent, pane);
  if (pane === null) {
    over.value = was ? null : agent;
    return;
  }
  beside.value = was ? beside.value.filter((p) => p !== pane) : [...beside.value, pane];
  try {
    localStorage.setItem(SIDE, JSON.stringify(beside.value));
  } catch {
    // Not kept: it is closed next time.
  }
}

/** Its button, with the number of things that run now. `pane`: the one it is in, none on a phone. */
export function SideKey({ agent, pane }: { agent: string; pane: number | null }) {
  const s = m.sessions.value[agent]?.session;
  if (!s) return null;
  const shown = isOpen(agent, pane);
  const n = runsIn(s);
  const label = n ? fill('side.open_n', { n: String(n) }) : w('side.open');
  const button = (
    <button class={shown ? 'layout-button side-key layout-button--on' : 'layout-button side-key'} type="button" aria-label={label} title={label} aria-expanded={shown}
      onMouseDown={keepFocus} onClick={() => toggle(agent, pane)}>
      <Icon name="side" />
      {n > 0 && <span class="side-count">{n}</span>}
    </button>
  );
  return pane === null ? button : <div class="layout-at">{button}</div>;
}

function Row({ agent, pane, row }: { agent: string; pane: number | null; row: SideRow }) {
  const on = row.agent !== undefined && reads.value[at(agent, pane)] === row.agent;
  return (
    <div class={on ? 'side-row side-row--on' : 'side-row'}>
      <span class={`side-mark ${row.tone}`} aria-hidden="true">{row.mark}</span>
      {row.agent !== undefined
        ? <button class="side-name side-open" type="button" title={row.name} aria-pressed={on} onClick={() => open(agent, pane, row.agent!)}>{row.name}</button>
        : <span class={row.code ? 'side-name mono' : 'side-name'} title={row.name}>{row.name}</span>}
      <span class="side-when">{row.time}</span>
      {row.stop !== null && <Sign icon="stop" class="icon-act bare" label={fill('side.stop', { name: row.name })} disabled={link.value !== 'connected'} onClick={() => void does(agent, { verb: 'stop', id: row.stop })} />}
      {row.under && <small title={row.under}>{row.under}</small>}
    </div>
  );
}

/** The pane, where its button opened it. */
export function Side({ agent, pane }: { agent: string; pane: number | null }) {
  const s = m.sessions.value[agent]?.session;
  const shown = !!s && isOpen(agent, pane);
  useLayer(shown && pane === null, 'menu', () => (over.value = null), '.side-pane, .side-key');
  // Where it lies over the conversation it closes as its agent asks something: the request is not under it. Opened again, it stays.
  const el = useRef<HTMLElement>(null);
  const asks = s?.asks[0]?.id;
  useLayoutEffect(() => {
    if (asks !== undefined && el.current && getComputedStyle(el.current).position === 'absolute') toggle(agent, pane);
  }, [agent, asks]);
  const now = useNow(shown);
  if (!shown || !s) return null;
  const groups = sideOf(s, now);
  return (
    <aside ref={el} class="side-pane" aria-label={fill('side.title', { harness: s.harness })}>
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <div class="fab7-group">{g.title}</div>
          {g.rows.map((r) => <Row key={r.key} agent={agent} pane={pane} row={r} />)}
        </section>
      ))}
      {groups.length === 0 && <p class="side-none">{w('side.none')}</p>}
    </aside>
  );
}
