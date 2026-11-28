// On a phone, where the open agent is among every open project's running
// agents (web-app.md, "Agents across projects"): the header names it and
// opens the list of them; the dots under it say where it is; a swipe on
// either moves to the next or the previous one, and never scrolls the pane.
import { useRef } from 'preact/hooks';
import * as m from '../machine';
import { go as to, swap } from '../nav';
import { tabbed } from '../panes';
import { w } from '../words';
import { notSetUp } from './Tabs';
import { AgentRowBody, rowKey, sessionName } from './Tree';

const go = (machine: string, agent: string) => swap({ name: 'agent', machine, agent });

/** A finger moving this far, more across than down, is a swipe. */
const SWIPE = 40;

/** Touch handlers for the header and the dots: a swipe left opens the next agent, right the previous one. */
export function useSwipe(machine: string, open: string) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0];
      from.current = t ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e: TouchEvent) => {
      const f = from.current;
      const t = e.changedTouches[0];
      from.current = null;
      if (!f || !t) return;
      const dx = t.clientX - f.x;
      if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(t.clientY - f.y)) return;
      const list = tabbed.value;
      const at = list.findIndex((a) => a.agent === open);
      const next = at < 0 ? undefined : list[at + (dx < 0 ? 1 : -1)];
      if (next) go(machine, next.agent);
    },
  };
}

/** The agent's name in the header: a tap opens the list. */
export function AgentName({ agent, onOpen }: { agent: m.Agent | undefined; onOpen: () => void }) {
  return (
    <button class="agent-name" type="button" aria-haspopup="dialog" onClick={onOpen}>
      {agent && (
        <span class={agent.turn === 'waiting' ? 'agent-name-shape needs' : agent.running ? 'agent-name-shape good' : 'agent-name-shape'} aria-hidden="true">
          {agent.turn === 'waiting' && agent.running ? '■' : agent.running ? '●' : '□'}
        </span>
      )}
      <span class="agent-name-text">{agent ? `${agent.project} · ${agent.harness}${notSetUp(agent) ? ' ⚠' : ''}` : ''}</span>
      {agent?.running && m.tree.value.some((p) => p.project === agent.project && p.turbo) && <span class="agent-name-turbo" aria-hidden="true">⚡</span>}
      <span class="agent-name-more" aria-hidden="true">▾</span>
    </button>
  );
}

/** A dot for each running agent, in this device's tab order: blue the one shown, amber one waiting for you. */
export function Dots({ open }: { open: string }) {
  return (
    <div class="agent-dots" aria-hidden="true">
      {tabbed.value.map((a) => (
        <span key={a.agent} class={a.agent === open ? 'agent-dot agent-dot--shown' : a.turn === 'waiting' ? 'agent-dot agent-dot--needs-you' : 'agent-dot'} />
      ))}
    </div>
  );
}

/** The list of agents, as the tree's AGENTS lists them: each project, then its agents' rows as the tree
 * draws them, the one shown marked. A row with an agent opens it; an ended one opens its Details. */
export function AgentList({ machine, open, onClose }: { machine: string; open: string; onClose: () => void }) {
  const from = useRef<number | null>(null);
  const projects = m.tree.value.filter((p) => p.agents.rows.length > 0);
  const pick = (p: m.Project, s: m.Session) => {
    onClose();
    if (s.agent) {
      if (s.agent !== open) go(machine, s.agent);
    } else if (s.session) {
      to({ name: 'session', machine, project: p.project, session: s.session });
    }
  };
  return (
    <div class="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        class="fab7-sheet agents-sheet"
        role="dialog"
        aria-label={w('web.agents')}
        onTouchStart={(e) => (from.current = e.touches[0]?.clientY ?? null)}
        onTouchEnd={(e) => {
          const y = e.changedTouches[0]?.clientY;
          if (from.current !== null && y !== undefined && y - from.current > 60) onClose();
          from.current = null;
        }}
      >
        <span class="agents-handle" aria-hidden="true" />
        <h2 class="agents-title">{w('web.agents')}</h2>
        {projects.map((p) => (
          <section key={p.project} aria-label={p.project}>
            <h3 class="tree-row tree-row--project agents-project">
              <span class="tree-name">{p.project}</span>
            </h3>
            <div class="tree-section" role="none">
              <span class="tree-section-name">{w('tree.agents')}</span>
            </div>
            {p.agents.rows.map((s) => (
              <button
                key={rowKey(s)}
                type="button"
                class="tree-row tree-row--agent agents-row"
                aria-label={sessionName(s)}
                aria-current={s.agent !== null && s.agent === open ? 'true' : undefined}
                onClick={() => pick(p, s)}
              >
                <AgentRowBody p={p} s={s} />
              </button>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
