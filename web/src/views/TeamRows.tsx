// A team's rows, on every team screen: one line each on a desktop's page, two
// beside a pane and on a phone, with the lines between their agents.
import { type Geometry, PAGE, PANEL, PHONE, laneOf, linesOf } from '../teamlines';
import type { Tone } from '../teamread';
import type { Team } from '../weave';

/** What a row that opens something is: a click or Enter on it, and not on a button in it. */
export const opens = (open: () => void) => ({
  role: 'button' as const, tabIndex: 0, onClick: open,
});

export const toneClass = (t: Tone) => (t === 'red' ? 'bad' : t === 'teal' ? 'good' : t === 'amber' ? 'needs' : t === 'muted' ? 'dim' : t === 'faint' ? 'faint' : t === 'accent' ? 'accent' : t === 'orange' ? 'pending' : '');

/** Where the rows are: a desktop's page (one line each), beside a pane making the team, or a phone. */
export type Layout = 'page' | 'panel' | 'phone';
const GEOMETRY: Record<Layout, Geometry> = { page: PAGE, panel: PANEL, phone: PHONE };

/** Row `at`'s part of the left margin, a row high: a line for each edge, then a dot for each step; nothing for the
 * lead and the coach. Each row draws its own part. */
function Lines({ team, g, at, sketch }: { team: Team; g: Geometry; at: number; sketch: boolean }) {
  const { paths, width } = linesOf(team.rows, team.edges, team.lanes, g);
  const x = (lane: number) => g.x0 + laneOf(team.lanes, g) * lane;
  const y = (i: number) => i * g.h + g.h / 2;
  return (
    <svg class="team-lines" width={width} height={g.h} viewBox={`0 ${at * g.h} ${width} ${g.h}`} aria-hidden="true">
      {paths.map((p, i) => <path key={i} d={p.d} class={p.dashed || sketch ? 'team-line team-line--back' : 'team-line'} />)}
      {team.rows.map((r, i) =>
        r.dot === null ? null
        : <circle key={i} cx={x(r.lane)} cy={y(i)} r={5} class={`team-dot-${r.dot}${r.missing ? ' team-dot--missing' : ''}${r.changed ? ' team-dot--changed' : ''}`} />,
      )}
    </svg>
  );
}

/** The team's rows, and under them what starts it: to watch, no button. A name with a live pane opens it; elsewhere a
 * row opens the agent's page, where there is one (`onAgent`). A team still being made draws its lines dashed (`sketch`). */
export function TeamRows({ team, layout, opener, onAgent, sketch = false }: { team: Team; layout: Layout; opener?: (pane: number) => (() => void) | null; onAgent?: (agent: string) => void; sketch?: boolean }) {
  const g = GEOMETRY[layout];
  const { width } = linesOf(team.rows, team.edges, team.lanes, g);
  const page = layout === 'page';
  return (
    <div class={`team-rows team-rows--${layout}`} style={{ '--gut': `${width}px` }}>
      <div class="team-rows-body">
        {team.rows.map((r, i) => {
          const go = r.pane !== null && opener ? opener(r.pane) : null;
          const faint = r.missing ? ' faint' : r.changed ? ' accent' : '';
          const name = go ? (
            <button type="button" class="team-row-name team-row-go" onClick={(e) => (e.stopPropagation(), go())}>{`${r.name} ${layout === 'phone' ? '›' : '↗'}`}</button>
          ) : <span class={`team-row-name${faint}`}>{r.name}</span>;
          // On a page what it is on has its own column; beside a pane and on a phone it ends the app line.
          const app = <span class={`team-row-app${r.changed ? ' accent' : ''}`}>{[page ? r.app : r.brief, r.note, page ? '' : r.on].filter(Boolean).join(' · ')}</span>;
          const state = <span class={`team-row-state ${r.state ? toneClass(r.state.tone) : ''}`}>{(layout === 'phone' ? r.state?.phone : null) ?? r.state?.said ?? ''}</span>;
          const open = onAgent && !r.missing ? { 'aria-label': r.name, ...opens(() => onAgent(r.agent)) } : {};
          return page ? (
            <div key={i} class={`team-row team-row--${r.kind}`} {...open}>
              <span class="team-row-gut"><Lines team={team} g={g} at={i} sketch={sketch} /></span>
              {name}
              {app}
              {state}
              <span class="team-row-on">{r.on}</span>
            </div>
          ) : (
            <div key={i} class={`team-row team-row--${r.kind}`} {...open}>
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
            <span key={i} class={x.failed ? 'needs' : x.changed && !team.trial ? 'accent' : ''}>{x.text}</span>
          ))}
          {team.then && <span>{team.then}</span>}
        </div>
      )}
    </div>
  );
}
