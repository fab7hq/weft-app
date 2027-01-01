// On a phone, where the open agent is among every open project's agents: the header names it, as it does a team, and
// opens the list of what is at work; the dots under it say where it is; a swipe on
// either moves to the next or the previous one, and never scrolls the pane.
// A team's panes sit together, the lead first, so its agents are a swipe apart.
import { computed } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { useLayer } from '../layers';
import * as m from '../said';
import { swap } from '../nav';
import { tabbed } from '../panes';
import { byTeam, teamOfAgent, teamPaneName } from '../teampanes';
import { isOn } from '../teamstands';
import { agentName, w, wholeName } from '../words';
import { SHAPE, TONE, standsOf } from '../stands';
import { AgentRowBody, mineOf, openRow, rowKey, rowStands } from './Tree';
import { TeamsRows } from './Teams';

/** The agents in the order a swipe moves through them: the tab order, each team's panes together. */
const order = computed(() => byTeam(tabbed.value, m.weaves.value));

/** An agent as the list names it: a team's as `<team> · <agent>`, a person's by the first line it was asked, else its harness. */
export const paneName = (a: m.Agent): string => named(a, agentName);

/** The same, whole, for the pointer. */
export const paneWhole = (a: m.Agent): string => named(a, wholeName);

function named(a: m.Agent, by: typeof wholeName): string {
  const t = teamOfAgent(m.weaves.value, a.project, a.agent);
  if (t) return teamPaneName(t);
  const row = m.tree.value.find((p) => p.project === a.project)?.agents.rows.find((s) => s.agent === a.agent);
  return by(row ?? { title: null, harness: a.harness, called: a.called });
}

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
      const list = order.value;
      const at = list.findIndex((a) => a.agent === open);
      const next = at < 0 ? undefined : list[at + (dx < 0 ? 1 : -1)];
      if (next) go(machine, next.agent);
    },
  };
}

/** The name of an agent or a team in the header, with how it stands: a tap opens the list. */
export function NameButton({ name, stands, turbo = false, onOpen }: { name: string; stands: { shape: string; tone: string; said: string } | null; turbo?: boolean; onOpen: () => void }) {
  return (
    <button class="agent-name" type="button" aria-haspopup="dialog" onClick={onOpen}>
      {stands && <span class={`agent-name-shape ${stands.tone.trim()}`} role="img" aria-label={stands.said}>{stands.shape}</span>}
      <span class="agent-name-text">{name}</span>
      {turbo && <span class="agent-name-turbo" aria-hidden="true">⚡</span>}
      <span class="agent-name-more" aria-hidden="true">▾</span>
    </button>
  );
}

export function AgentName({ agent, onOpen }: { agent: m.Agent | undefined; onOpen: () => void }) {
  const { mark, said } = standsOf(agent?.agent ?? null);
  const turbo = agent?.running === true && m.tree.value.some((p) => p.project === agent.project && p.turbo);
  return <NameButton name={agent ? paneName(agent) : ''} stands={agent ? { shape: SHAPE[mark], tone: TONE[mark], said } : null} turbo={turbo} onOpen={onOpen} />;
}

/** A dot for each agent, in the order a swipe moves: blue the one shown, amber one waiting for you. */
export function Dots({ open }: { open: string }) {
  return (
    <div class="agent-dots" aria-hidden="true">
      {(order.value.some((a) => a.agent === open) ? order.value : m.agents.value.filter((a) => a.running || a.agent === open)).map((a) => (
        <span key={a.agent} class={a.agent === open ? 'agent-dot agent-dot--shown' : standsOf(a.agent).mark === 'needs' ? 'agent-dot agent-dot--needs-you' : 'agent-dot'} />
      ))}
    </div>
  );
}

/** The list of what is at work, as the tree lists it: each project, its TEAMS with each team's agents in panes under
 * it, then its AGENTS' rows as the tree draws them, the one shown marked. What ended or stopped is in the tree alone.
 * A row with an agent opens it; a team's own row, its page. `open`: the agent shown, none on a team's page. */
export function AgentList({ machine, open, onClose }: { machine: string; open: string | null; onClose: () => void }) {
  const from = useRef<number | null>(null);
  useLayer(true, 'menu', onClose);
  const agentsOf = (p: m.Project) => mineOf(p).filter((s) => rowStands(s).mark !== 'ended');
  const projects = m.tree.value.filter((p) => agentsOf(p).length > 0 || (m.weaves.value[p.project] ?? []).some(isOn));
  const pick = (p: m.Project, s: m.Session) => (onClose(), openRow(machine, p, s, (agent) => agent !== open && go(machine, agent)));
  return (
    <div class="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        class="fab7-sheet agents-sheet"
        role="dialog"
        aria-label={w('web.at_work')}
        onTouchStart={(e) => (from.current = e.touches[0]?.clientY ?? null)}
        onTouchEnd={(e) => {
          const y = e.changedTouches[0]?.clientY;
          if (from.current !== null && y !== undefined && y - from.current > 60) onClose();
          from.current = null;
        }}
      >
        <span class="agents-handle" aria-hidden="true" />
        <h2 class="agents-title">{w('web.at_work')}</h2>
        {projects.map((p) => (
          <section key={p.project} aria-label={p.project}>
            <h3 class="tree-row tree-row--project agents-project">
              <span class="tree-name">{p.project}</span>
            </h3>
            <TeamsRows machine={machine} project={p.project} open={open ?? undefined} onSheet={onClose} onAgent={(agent) => (onClose(), agent !== open && go(machine, agent))} />
            {agentsOf(p).length > 0 && (
              <div class="tree-section" role="none">
                <span class="tree-section-name">{w('tree.agents')}</span>
              </div>
            )}
            {agentsOf(p).map((s) => (
              <button
                key={rowKey(s)}
                type="button"
                class="tree-row tree-row--agent agents-row"
                aria-label={agentName(s)}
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
