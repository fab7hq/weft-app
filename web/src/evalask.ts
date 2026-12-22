// What an Eval's dialog says before anything starts: what would be read,
// against what, what can't be checked, and who reads it on which model.
import { shortTime } from './bar';
import type { AgentSession, Named } from './session';
import { BALANCED, type Offers, at, judgesIn } from './settings';
import type { Finding } from './skip';
import { fill, w } from './words';

/** A unit's review, as the machine read it just now; `agent`, whose work it is: its app. */
export interface Reviewed {
  agent?: string | null;
  review: Review;
}

/** What an Eval of a unit would read. */
export interface Review {
  cutoff: string | null;
  start: { from?: string } | null;
  /** Files nobody known changed, and what else there is no evidence of. */
  unattributed: string[];
  gaps: string[];
  to_read: { files: number; not_read: number };
  /** Files Git could be told to skip, with the line that does it. */
  skip: Finding[];
  messages: number;
  decisions: number;
}

/** One row: its name, what stands out and the rest of its sentence. */
export interface Row { name: string; strong: string; rest: string }

const n = (key: string, count: number, more: Record<string, string> = {}) => fill(count === 1 ? `${key}_one` : key, { n: String(count), ...more });
export const files = (count: number) => (count === 1 ? w('count.file') : fill('count.n_files', { n: count.toLocaleString('en-US') }));

export function rowsOf(r: Review, unit: string, project: string, now: number, offset: number): Row[] {
  const since = r.start?.from === 'eval' ? 'dialog.eval.since_eval' : unit.startsWith('item:') ? 'dialog.eval.since_item' : 'dialog.eval.since_began';
  const until = r.cutoff ? shortTime(Date.parse(r.cutoff), now, offset) : '';
  return [
    { name: w('dialog.eval.reads'), strong: files(r.to_read.files), rest: fill(since, { at: until }) },
    {
      name: w('dialog.eval.against'),
      strong: r.messages ? n('dialog.eval.messages', r.messages) : w('dialog.eval.no_messages'),
      rest: r.decisions ? n('dialog.eval.decisions', r.decisions, { project }) : '',
    },
    ...r.gaps.map((gap) => ({ name: w('dialog.eval.cant'), strong: gap, rest: '' })),
    ...(r.unattributed.length ? [{ name: w('dialog.eval.cant'), strong: r.unattributed.join(', '), rest: w('dialog.eval.nobody') }] : []),
  ];
}

/** Whose work it reads and until when: `claude’s work to 11:24 · 3 files`, or on a phone `claude, to 11:24`. */
export function scopeOf(r: Review, own: string, now: number, offset: number, wide: boolean): string {
  const at = r.cutoff ? shortTime(Date.parse(r.cutoff), now, offset) : '';
  if (!wide) return at ? fill('eval.scope_short', { agent: own, at }) : own;
  return [at && fill('eval.scope', { agent: own, at }), files(r.to_read.files)].filter(Boolean).join(' · ');
}

/** What the person picked in the dialog; none of it is kept. */
export interface Picked { harness: string | null; model: string | null; effort: string | null }

/** Who would read it, as shown and as sent. */
export interface Reader {
  harness: string;
  model: Named | null;
  effort: Named | null;
  /** What its own app offers, and the efforts of that model. */
  models: Named[];
  efforts: Named[];
  /** Settings say what it runs on: that is not sent again. */
  set: boolean;
}

const named = (id: string | null | undefined, all: Named[]) => (id ? (all.find((x) => x.id === id) ?? { id, name: id }) : null);

/** Who reads the work of `own`: who the person picked, else who settings say, else the work's own app. `offers` is what each app said it can run on; `session`, the work's own. */
export function readerOf(settings: Record<string, unknown> | undefined, own: string, picked: Picked, offers: Record<string, Offers> | undefined, session: AgentSession | undefined): Reader {
  const routed = judgesIn(settings) ?? own;
  // What settings say of the reading is of the app they say reads.
  const role = (key: string) => (!picked.harness || picked.harness === routed ? at(settings, ['eval', 'debate', 'read', key]) : undefined) || undefined;
  // A model is one app's: with no app set, it is of none.
  const ofApp = judgesIn(settings) || role('harness') ? role('model') : undefined;
  const harness = picked.harness && picked.harness !== routed ? picked.harness : (role('harness') ?? routed);
  const app = offers?.[harness];
  const models = app?.models ?? [];
  const set = ofApp !== undefined || role('effort') !== undefined;
  // The work's own app reads on what its session runs on; another on what it starts on.
  const starts = session?.harness === harness && session.model ? session : app;
  const model = picked.model ?? (set ? (ofApp ?? app?.model) : starts?.model) ?? null;
  const efforts = models.find((x) => x.id === model)?.efforts ?? [];
  // Another model may not take the effort of the one before.
  // With no effort set it reads at Balanced's, where its model has it.
  const balanced = efforts.some((x) => x.id === BALANCED) ? BALANCED : undefined;
  const before = (set ? role('effort') : undefined) ?? balanced ?? (set ? undefined : starts?.effort);
  const takes = (set && !picked.model) || efforts.some((x) => x.id === before);
  const effort = picked.effort ?? (takes ? before : null) ?? null;
  return { harness, model: named(model, models), effort: named(effort, efforts), models, efforts, set: set && !picked.model && !picked.effort };
}

/** The Eval opened as its dialog says. `request` names it, so one asked twice opens once. */
export function openMessage(project: string, unit: string, request: string, r: Reader): Record<string, unknown> {
  const on = r.set ? {} : { ...(r.model && { model: r.model.id }), ...(r.effort && { effort: r.effort.id }) };
  return { type: 'eval', project, unit, request, harness: r.harness, ...on };
}
