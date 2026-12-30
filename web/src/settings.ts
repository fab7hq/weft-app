// A machine's own settings, as it last said them: what each of
// Settings' switches shows. Nothing here is kept: the machine is asked again.

import type { Named } from './session';
import type { StepSet } from './steps';

/** What an agent app said it can run on: the model and effort it starts on, and every model with its efforts. */
export interface Offers {
  model: string;
  effort: string | null;
  models: (Named & { efforts: Named[] })[];
}

/** What `settings` carries: config.get's answer. */
export interface Settings {
  machine: Record<string, unknown>;
  effective: Record<string, unknown>;
  /** The tables projects still hold of their own, and what changes for each
   * as they stop. */
  retired?: unknown[];
  what_stops?: { name: string; said: string }[];
  /** The ring's four steps, in its order. */
  steps?: StepSet[];
  /** By the harness's name. */
  models?: Record<string, Offers>;
}

/** What an agent app on the machine offers, once it has said. */
export function offersOf(s: Settings | null, harness: string | undefined): Offers | undefined {
  const offers = harness ? s?.models?.[harness] : undefined;
  return offers?.models.length ? offers : undefined;
}

/** A machine switch: Start at login is off until turned on, Notify me on
 * until turned off. */
export function machineSwitch(s: Settings | null, which: 'login' | 'notify'): boolean {
  const m = s?.machine ?? {};
  if (which === 'notify') return m.notify !== false;
  return (m.service as { start_at_login?: unknown } | undefined)?.start_at_login === true;
}

/** What the machine is called: the name its settings say, set or the system's own, else what the
 * account lists it as. */
export function machineName(s: Settings | null, listed: string): string {
  const said = s?.effective?.name;
  return typeof said === 'string' && said.trim() ? said : listed;
}

/** How many days the machine keeps an ended session listed, and a file that was sent, when nothing sets it. */
export const KEEP_DAYS = 7;

/** What is kept a number of days: where the machine's settings have it, where the machine says what applies, and its words. */
export interface Kept { key: string[]; told: string; word: string }
export const SESSIONS: Kept = { key: ['sessions', 'keep_days'], told: 'keep_days', word: 'settings.keep' };
export const SENT: Kept = { key: ['files', 'keep_days'], told: 'keep_files_days', word: 'settings.keep_files' };

/** How many days it is kept: the number the machine says applies. */
export function keepDays(s: Settings | null, of: Kept): number {
  const days = (s?.effective as Record<string, unknown> | undefined)?.[of.told];
  return typeof days === 'number' && Number.isInteger(days) && days >= 0 ? days : KEEP_DAYS;
}

/** How long: the choices, each a number of days; 0 keeps them all. */
export const KEEP_CHOICES: [days: number, word: string][] = [[3, 'settings.keep.3'], [7, 'settings.keep.7'], [30, 'settings.keep.30']];
export const KEEP_FOREVER = 0;

/** The choice a number of days reads as: one of the choices, forever, or custom. */
export function keepChoice(days: number): number | 'custom' {
  return days === KEEP_FOREVER || KEEP_CHOICES.some(([d]) => d === days) ? days : 'custom';
}

/** What a typed number of days sets: the number, `null` when emptied (the
 * default again), or nothing for what is not a whole number of days. */
export function keepValue(text: string): number | null | undefined {
  const t = text.trim();
  if (t === '') return null;
  return /^\d+$/.test(t) && Number.isSafeInteger(Number(t)) ? Number(t) : undefined;
}

/** What a number field holds as it is typed in: its digits, and nothing else. */
export const digitsOnly = (text: string): string => text.replace(/\D/g, '');

/** Where each switch is kept in the machine's settings. */
export const KEYS: Record<'login' | 'notify', string[]> = {
  login: ['service', 'start_at_login'],
  notify: ['notify'],
};

/** What one of Eval's settings takes. */
export type Kind = 'debate' | 'effort' | 'model';

/** One of Eval's settings, which a project can also set for itself. */
export interface Entry {
  key: string[];
  /** Its name, as the desktop's layers name it. */
  name: string;
  /** Its words: a key, filled with `role` for a role's model and effort. */
  label: string;
  role?: string;
  what?: string;
  kind: Kind;
}

export const ROLES: [string, string, string][] = [
  ['read', 'Read', 'desktop.settings.read'],
  ['question', 'Questions', 'desktop.settings.question'],
];

/** Every one of Eval's settings, in their order. */
export const ENTRIES: Entry[] = [
  { key: ['eval', 'debate', 'harness'], name: 'Runs in', label: 'desktop.settings.runs_in', what: 'desktop.settings.runs_in_what', kind: 'debate' },
  ...ROLES.flatMap(([role, name, word]): Entry[] => [
    { key: ['eval', 'debate', role, 'model'], name: `${name} model`, label: 'desktop.settings.model', role: word, kind: 'model' },
    { key: ['eval', 'debate', role, 'effort'], name: `${name} effort`, label: 'desktop.settings.effort', role: word, kind: 'effort' },
  ]),
];

/** The efforts a role can take where the harness says none. */
export const EFFORTS = ['low', 'medium', 'high', 'xhigh'];

/** What a judge in a harness takes, from its harness file's `[eval]`. */
export interface JudgeEval {
  efforts: string[];
  effort: 'model' | 'lookups';
  models: string[];
  model_typed: boolean;
  default: Record<string, string>;
}

/** The harness Eval's judges run in: the debate's, else Eval's, else not known. */
export function judgesIn(s: Record<string, unknown> | null | undefined): string | undefined {
  return at(s, ['eval', 'debate', 'harness']) ?? at(s, ['routing', 'eval']);
}

export type HowHard = 'quick' | 'balanced' | 'thorough' | 'custom';

/** The effort a reader reads at with none set: Balanced's. */
export const BALANCED = 'medium';

/** What each choice of How hard writes into every judge's effort. */
export const HOW_HARD: Record<Exclude<HowHard, 'custom'>, string> = { quick: 'low', balanced: BALANCED, thorough: 'high' };

/** How hard the judges look: the choice their three efforts make, or Custom. */
export function howHard(s: Record<string, unknown> | null | undefined): HowHard {
  const set = ROLES.map(([role]) => at(s, ['eval', 'debate', role, 'effort']) ?? null);
  const all = (v: string | null) => set.every((x) => x === v);
  return all(null) || all(BALANCED) ? 'balanced' : all('low') ? 'quick' : all('high') ? 'thorough' : 'custom';
}

/** What a judge can run on: what its app said it offers, else what its harness file says. */
export interface RunsOn { judge?: JudgeEval; offers?: Offers }

const byId = (ids: string[]): Named[] => ids.map((id) => ({ id, name: id }));

/** What a judge can be set to; `starts`, what it runs on with nothing set, where its app said it. */
export interface Choices { starts?: Named; all: Named[] }

/** A judge's efforts on `model`, else on the one its app starts on; with
 * none set it reads at Balanced's, unless its app said the model has none such. */
export function effortChoices({ judge, offers }: RunsOn, model?: string): Choices {
  const on = model ?? offers?.model;
  const said = offers?.models.find((x) => x.id === on)?.efforts;
  const all = said ?? byId(judge?.efforts ?? EFFORTS);
  const balanced = said ? said.find((x) => x.id === BALANCED) : { id: BALANCED, name: BALANCED };
  if (balanced) return { starts: balanced, all };
  return { starts: on === offers?.model ? all.find((x) => x.id === offers?.effort) : undefined, all };
}

/** A judge's models, and whether any other may be typed; where nothing says them, typed. */
export function modelChoices({ judge, offers }: RunsOn): Choices & { typed: boolean } {
  if (offers) return { starts: offers.models.find((x) => x.id === offers.model), all: offers.models, typed: false };
  return judge ? { all: byId(judge.models ?? []), typed: judge.model_typed } : { all: [], typed: true };
}

/** The value at `key` in a settings table, if it holds one. */
export function at(table: Record<string, unknown> | null | undefined, key: string[]): string | undefined {
  let v: unknown = table;
  for (const k of key) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined;
  return typeof v === 'string' ? v : undefined;
}

/** What judges must not do, a line added (`+`) or one taken out by its place;
 * emptied, the list denies nothing and stays. */
export function withDeny(list: unknown, which: '+' | number, value: string | null): string[] {
  const lines = Array.isArray(list) ? (list as string[]).slice() : [];
  if (which === '+' && value) lines.push(value);
  else if (typeof which === 'number') lines.splice(which, 1);
  return lines;
}
