// What stops when a project closes, as its confirmation lists it: the agents
// that run, the Evals being read, and the teams that work or start on their
// own.
import { jobs } from './jobs';
import * as m from './machine';
import { stillOf } from './session';
import { SHAPE, TONE, standsOf } from './stands';
import { nextTime, teamOf, teamOfAgent, titleOf } from './weave';
import { agentName, fill, w } from './words';

export interface Stop { shape: string; tone: string; name: string; said: string }

export interface Stops {
  rows: Stop[];
  /** Said under the list. */
  after: string;
}

/** What a unit is called: a team's work by its team, a session by its row. */
function titled(p: m.Project, unit: string | undefined): string | null {
  if (!unit) return null;
  const id = unit.slice(unit.indexOf(':') + 1);
  const team = (m.weaves.value[p.project] ?? []).find((v) => teamOf(v, () => null, Date.now()).work.some((x) => x.item === id));
  if (team) return titleOf(String(team.weave));
  return p.agents.rows.find((s) => s.agent && m.sessions.value[s.agent]?.session.unit === unit)?.title ?? null;
}

/** What closing this project stops, or null when nothing runs in it. */
export function stopsOf(p: m.Project, now: number = Date.now()): Stops | null {
  const rows: Stop[] = [];
  for (const s of p.agents.rows) {
    if (!s.agent || s.state === 'ended' || teamOfAgent(m.weaves.value, p.project, s.agent)) continue;
    const { mark, said } = standsOf(s.agent);
    if (mark === 'ended') continue;
    // What it left running stops with it.
    const session = m.sessions.value[s.agent]?.session;
    const still = session && (mark === 'works' || mark === 'idle') ? stillOf(session) : null;
    rows.push({ shape: SHAPE[mark], tone: TONE[mark], name: agentName(s), said: still?.said ?? said });
  }
  for (const j of Object.values(jobs.value)) {
    if (j.project !== p.project || j.kind !== 'readers' || j.end) continue;
    const title = titled(p, j.on.work);
    rows.push({ shape: '●', tone: ' good', name: title ? fill('desktop.close.eval', { title }) : w('evline.eval'), said: w('eval.reading') });
  }
  let on = false;
  for (const view of m.weaves.value[p.project] ?? []) {
    const t = teamOf(view, () => null, now);
    const works = Boolean(view.test) || (t.standing !== 'ready' && t.standing !== 'stopped');
    if (!works && (!t.running || t.next === null)) continue;
    on ||= t.running;
    const said = view.test && t.standing !== 'working' ? w('team.testing') : works ? w('team.working') : nextTime(t.next!, now);
    rows.push({ shape: works ? '●' : '○', tone: ' good', name: t.title, said });
  }
  return rows.length > 0 ? { rows, after: w(on ? 'desktop.close.after_teams' : 'desktop.close.after') } : null;
}
