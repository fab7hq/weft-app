// The Eval the person asks for: what it would read, who they pick to read it,
// and opening it once they proceed. Nothing starts before that.
import { signal } from '@preact/signals';
import type { Supported } from './apps';
import { type Picked, type Reader, type Reviewed, openMessage } from './evalask';
import { byOn } from './jobs';
import { current, request } from './machine';
import { type View, forget, go, here, put, swap } from './nav';
import { refused } from './refused';
import { askSettings, readSettings } from './saved';
import type { Fix } from './skip';
import { type Read, answered, failed, readOf } from './waits';

export interface Asked {
  project: string;
  unit: string;
  /** Whose work it is, where that is known before it is read. */
  own: string | null;
  /** Names this one request: asked twice, it opens one Eval. */
  request: string;
  read: Read<Reviewed>;
  picked: Picked;
  menu: 'reader' | 'model' | 'effort' | null;
  /** The page it was asked on, which its Eval's page goes back to. */
  from: string;
}

/** What its dialog is open on. */
export const asked = signal<Asked | null>(null);
/** Whose Eval was asked for here and is not answered yet: the machine may say its job only later. */
const proceeding = signal<readonly string[]>([]);
const unitKey = (project: string, unit: string) => `${project}\n${unit}`;

/** An Eval of this unit is being opened, here or anywhere: its button takes no press. */
export const evalOpens = (project: string, unit: string): boolean =>
  proceeding.value.includes(unitKey(project, unit)) || byOn(project, { work: unit }, ['eval_open']) !== null;

/** How each agent app stands, as the machine last said: one that is not ready cannot read. */
export const standing = signal<Supported[]>([]);
const change = (to: Partial<Asked>) => void (asked.value && (asked.value = { ...asked.value, ...to }));

/** Open the dialog on a unit: nothing starts until Proceed. */
export function askEval(project: string, unit: string, own: string | null, from: string): void {
  failed.value = null;
  asked.value = { project, unit, own, from, request: crypto.randomUUID(), read: { got: null, failed: null }, picked: { harness: null, model: null, effort: null }, menu: null };
  void askSettings();
  void readSettings('harnesses').then((r) => Array.isArray(r) && (standing.value = r as Supported[]));
  void readAgain();
}

/** What it would read, read now. */
export async function readAgain(): Promise<void> {
  const { project, unit, request: name } = asked.value!;
  const r = await request({ type: 'read', what: 'review', project, unit });
  if (r && asked.value?.request === name) change({ read: readOf(r, 'review') });
}

/** The dialog closes. */
export const shut = () => void (asked.value = null);

/** Open one of its menus; none, or the one that is open, shuts it. */
export const openMenu = (menu: Asked['menu']) => change({ menu: asked.value?.menu === menu ? null : menu });

/** Pick `id` in the menu that is open, `r` reading it until now. */
export function pick(id: string, r: Reader): void {
  const a = asked.value;
  if (!a) return;
  change({
    menu: null,
    // A model is its app's, and an effort its model's.
    picked: a.menu === 'reader' ? { harness: id, model: null, effort: null } : a.menu === 'model' ? { ...a.picked, harness: r.harness, model: id, effort: null } : { ...a.picked, harness: r.harness, model: r.model?.id ?? null, effort: id },
  });
}

/** Proceed: `r` reads it. Its page opens at once, its steps under way, until it has an id; one that did not open goes, and says why. */
export async function proceed(a: Asked, r: Reader): Promise<void> {
  const asks = request(openMessage(a.project, a.unit, a.request, r));
  shut();
  const machine = current.value?.id ?? '';
  const opening: View = { name: 'eval_opening', machine, project: a.project, unit: a.unit, from: a.from };
  const key = unitKey(a.project, a.unit);
  if (asks) {
    proceeding.value = [...proceeding.value, key];
    go(opening);
  }
  const said = await asks;
  proceeding.value = proceeding.value.filter((k) => k !== key);
  const answer = answered(said);
  const eval_ = 'answer' in answer ? answer.answer.eval : undefined;
  if (typeof eval_ === 'string') return put(opening, { name: 'eval', machine, project: a.project, eval: eval_ });
  // What stops with projects' own settings is read there first, in its place.
  if (said?.code === 'settings_review' && here() === opening) return swap({ name: 'settings', machine: current.value?.id, section: 'eval' });
  forget((v) => v === opening);
  if ('why' in answer) failed.value = answer.why;
}

/** A line that skips files written into its file: null, or why not. */
export async function addSkip(project: string, fix: Fix): Promise<string | null> {
  const r = await request({ type: 'skip_add', project, file: fix.file, line: fix.line });
  return r?.type === 'ok' ? null : refused(r);
}
