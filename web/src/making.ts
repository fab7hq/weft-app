// The side panel of the pane that makes or changes a team: its files, what
// the pane did to each, and whether it can be tested and saved.
import { type Tone, type View, inOrder, list, s } from './teamread';
import type { Team } from './weave';
import { fill, w } from './words';

/** The verb that starts an agent in a new pane with the weave skill: on a new team, or on `name` to change it. */
export const makeVerb = (harness: string, name?: string) => ({ verb: 'make', harness, ...(name ? { name } : {}) });

/** A pane this device made, to make a new team or change one: its panel shows before a view names it. */
export interface Made {
  project: string;
  pane: number;
  kind: 'new' | 'change';
  /** The team it changes. */
  name: string | null;
}

/** A file of the team the pane makes: what it is now against when the pane opened; no word when it is the same. */
export interface FileRow {
  file: string;
  word: string;
  tone: Tone;
  /** Where it is in the project, opened in the viewer; none once taken out. */
  path: string | null;
}

/** The side panel beside a pane making or changing a team. */
export interface Making {
  pane: number;
  kind: 'new' | 'change';
  /** The team's view, once one names the pane. */
  view: View | null;
  /** The team it makes or changes, once known. */
  name: string | null;
  files: FileRow[];
  /** Test and Save can be pressed. */
  ready: boolean;
  /** A test round is at work. */
  testing: boolean;
}

const FILE: Record<string, [string, Tone]> = { new: ['team.file_new', 'teal'], changed: ['team.file_changed', 'accent'], gone: ['team.file_gone', 'muted'] };

/** The panel of a project's pane: from the view that names it, else from the pane this device made; none for any other pane. */
export function makingOf(views: View[], made: Made[], project: string, pane: number): Making | null {
  const view = views.find((v) => v.making?.pane === pane) ?? null;
  const mine = made.find((x) => x.project === project && x.pane === pane);
  if (!view && !mine) return null;
  const m = view?.making ?? {};
  const kind: 'new' | 'change' = m.kind === 'change' || m.kind === 'new' ? m.kind : (mine?.kind ?? 'new');
  // team.md first, then the agents in the team's order, the lead first; any other file after them.
  const order = [...list(view?.rows?.rows).map((r) => s(r.agent)), ...inOrder(view ?? {}).map((a) => s(a.name))].filter(Boolean);
  const rank = (f: string) => (f === 'team.md' ? -1 : ((k) => (k < 0 ? order.length : k))(order.indexOf(f.replace(/^agents\//, '').replace(/\.md$/, ''))));
  const names = Object.keys(m.files ?? {}).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const folder = s(m.folder);
  const files = names.map((file) => {
    const state = s(m.files?.[file]);
    const [word, tone]: [string | null, Tone] = state === 'same' ? [null, 'plain'] : FILE[state] ?? FILE.changed;
    const path = folder && state !== 'gone' ? `${folder}/${file}` : null;
    return { file, word: word ? w(word) : '', tone, path };
  });
  const name = view ? s(view.weave) : (mine?.name ?? null);
  // Its test round has a lead and agents of its own.
  return { pane, kind, view: view?.test ?? view, name, files, ready: m.ready === true, testing: m.testing === true };
}

/** The phone's one line of the team: what changed, when a change changed something; else what starts it and every
 * agent's row. */
export function summaryOf(t: Team, kind: 'new' | 'change'): { line: string; changed: boolean } {
  // Each agent once, whatever it runs for.
  const agents = t.rows.filter((r, i) => (r.kind === 'lead' || r.kind === 'step') && t.rows.findIndex((x) => x.agent === r.agent) === i);
  const named = [...t.starts.map((x) => ({ name: x.label, changed: x.changed })), ...agents.map((r) => ({ name: r.agent, changed: r.changed }))];
  const changed = kind === 'change' ? named.filter((n) => n.changed) : [];
  return { line: (changed.length ? changed : named).map((n) => n.name).join(' · '), changed: changed.length > 0 };
}

/** The phone's one line of a test round: the steps at work, else the lead at work, else what it decided. */
export function roundOf(t: Team): { line: string; working: boolean } {
  const at = t.rows.filter((r) => r.kind === 'step' && r.dot === 'working');
  const lead = t.rows.find((r) => r.kind === 'lead');
  const busy = at.length ? at : lead?.state?.tone === 'teal' ? [lead] : [];
  if (busy.length) return { line: `${busy.map((r) => r.name).join(' · ')} ${w('team.working')}`, working: true };
  return { line: t.decided ? fill('team.decided', { said: t.decided }) : '', working: false };
}
