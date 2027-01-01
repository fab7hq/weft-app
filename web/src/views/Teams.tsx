// TEAMS in the tree, and in a phone's sheet of what is at work.
import * as m from '../said';
import { link } from '../machine';
import { go, here, swap, teamShown } from '../nav';
import { agentOfPane } from '../teampanes';
import { type View, titleOf } from '../teamread';
import { isOn, teamRow } from '../teamstands';
import { nextTime } from '../teamtime';
import { teamOf } from '../weave';
import { w } from '../words';
import { toneClass } from './TeamRows';

/** TEAMS in a project: each team, a draft too, then + New team. In the tree a team is one row, picked while its page
 * or one of its agents' panes is shown; its lead, agents and coach are on its page. In a phone's sheet of what is at
 * work, which `onSheet` closes, are the teams that are on, and each of its agents in a pane has a sub-row, the lead
 * first, that opens its pane. `only`: the teams a search found, alone. */
export function TeamsRows({ machine, project, onAgent, open, only, onSheet }: { machine: string; project: string; onAgent: (agent: string) => void; open?: string; only?: View[]; onSheet?: () => void }) {
  const sheet = onSheet !== undefined;
  const v = here();
  const teams = (only ?? m.weaves.value[project] ?? []).filter((view) => !sheet || isOn(view));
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
        const r = teamRow(view, link.value !== 'connected');
        const t = teamOf(view, () => null, Date.now());
        // The sheet has the room to say what a ready team waits for.
        const said = !sheet || t.standing !== 'ready' || r.saidTone === 'amber' || r.shape === '?' ? r.said : t.next === null ? w('team.ready') : nextTime(t.next, Date.now());
        // Its lead while its pane runs, each pane its agents work in, then its coach: one line each in the Agents sheet.
        const lead = t.rows.find((n) => n.kind === 'lead');
        const leadAgent = lead?.pane == null ? null : agentOfPane(m.agents.value, project, lead.pane);
        const bare = (said: string) => (/^[●■○✓] /.test(said) ? said.slice(2) : said);
        const shape = (said: string) => (/^[●■○✓] /.test(said) ? said[0] : '●');
        const sub = [
          ...(lead && leadAgent ? [{ key: 'lead', agent: leadAgent, label: `${name} · ${lead.name}`, title: lead.name, said: lead.state?.said ?? '', tone: lead.state?.tone ?? 'teal' }] : []),
          ...t.panes.flatMap((p) => {
            const agent = agentOfPane(m.agents.value, project, p.pane);
            const title = t.work.find((x) => x.item === p.item)?.title || p.agent;
            return agent ? [{ key: String(p.pane), agent, label: `${name} · ${p.agent} · ${title}`, title: p.agent, said: p.state.said, tone: p.state.tone }] : [];
          }),
          // Its coach, while its pane runs.
          ...t.rows.filter((r) => r.kind === 'coach' && r.pane !== null).flatMap((r) => {
            const agent = agentOfPane(m.agents.value, project, r.pane!);
            const said = r.state?.said ?? '';
            return agent ? [{ key: 'coach', agent, label: `${name} · ${r.name}`, title: r.name, said, tone: r.state?.tone ?? 'muted' }] : [];
          }),
        ];
        const at = teamShown(v);
        const page = at?.project === project && at.weave === name;
        const on = page || sub.some((x) => x.agent === shown);
        return (
          <div key={name} role="none">
            <Row type={sheet ? 'button' : undefined} class={`tree-row tree-row--team${sheet ? ' agents-row' : ''}`} role={sheet ? undefined : 'treeitem'} tabIndex={0} aria-label={titleOf(name)} aria-selected={sheet ? undefined : on} aria-current={sheet && page ? 'true' : undefined} onClick={() => (sheet ? (onSheet(), page || swap({ name: 'team', machine, project, weave: name })) : go({ name: 'team', machine, project, weave: name }))}>
              <span class={`team-dot ${toneClass(r.tone)}`}>{r.shape}</span>
              <span class="tree-name" title={titleOf(name)}>{titleOf(name)}</span>
              <span class={`tree-aside ${r.saidTone === 'amber' ? 'needs' : page && t.running && r.said === w('team.working') ? 'good' : ''}`}>{said}</span>
            </Row>
            {sheet && sub.map((x) => {
              const mine = x.agent === shown;
              return (
                <Row
                  key={x.key}
                  type={sheet ? 'button' : undefined}
                  class={`tree-row tree-row--team tree-row--team-agent${sheet ? ' agents-row' : ''}`}
                  role={sheet ? undefined : 'treeitem'}
                  tabIndex={0}
                  aria-label={x.label}
                  aria-selected={sheet ? undefined : mine}
                  aria-current={sheet && mine ? 'true' : undefined}
                  onClick={() => onAgent(x.agent)}
                >
                  <span class={`agent-dot ${x.tone === 'teal' ? 'good' : x.tone === 'amber' ? 'needs' : ''}`}>{shape(x.said)}</span>
                  <span class="tree-name agent-title" title={x.title}>{x.title}</span>
                  <span class={`tree-aside ${x.tone === 'amber' ? 'needs' : ''}`}>{bare(x.said)}</span>
                </Row>
              );
            })}
          </div>
        );
      })}
      {!sheet && !only && (
        <div class="tree-row tree-row--team tree-row--new-team" role="treeitem" tabIndex={0} aria-label={w('team.new')} aria-selected={v?.name === 'new_team' && v.project === project && !v.weave} onClick={() => go({ name: 'new_team', machine, project })}>
          <span class="tree-name">{w('team.new')}</span>
        </div>
      )}
    </>
  );
}
