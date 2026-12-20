// A machine's own settings, as it last said them: what each of
// Settings' switches shows. Nothing here is kept: the machine is asked again.

/** What `settings` carries: config.get's answer for one project. */
export interface Settings {
  machine: Record<string, unknown>;
  project: Record<string, unknown> | null;
  effective: Record<string, unknown>;
}

/** A machine switch: Turbo and Start at login are off until turned on;
 * Notifications are on until turned off. */
export function machineSwitch(s: Settings | undefined, which: 'turbo' | 'login' | 'notify'): boolean {
  const m = s?.machine ?? {};
  switch (which) {
    case 'turbo':
      return m.turbo === true;
    case 'login':
      return (m.service as { start_at_login?: unknown } | undefined)?.start_at_login === true;
    case 'notify':
      return m.notify !== false;
  }
}

/** What the machine is called: the name its settings say, set or the system's own, else what the
 * account lists it as. */
export function machineName(s: Settings | undefined, listed: string): string {
  const said = s?.effective?.name;
  return typeof said === 'string' && said.trim() ? said : listed;
}

/** How many days the machine keeps an ended session listed when nothing sets it. */
export const KEEP_DAYS = 7;

/** Where the days an ended session stays listed are kept in the machine's settings. */
export const KEEP_KEY = ['sessions', 'keep_days'];

/** How many days an ended session stays listed: the number the machine says applies. */
export function keepDays(s: Settings | undefined): number {
  const days = s?.effective?.keep_days;
  return typeof days === 'number' && Number.isInteger(days) && days >= 0 ? days : KEEP_DAYS;
}

/** Keep finished sessions: the choices, each a number of days; 0 keeps them all. */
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
export const KEYS: Record<'turbo' | 'login' | 'notify', string[]> = {
  turbo: ['turbo'],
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

/** Every one of Eval's settings, in their order. Turbo is every project's only. */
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

/** What each choice of How hard writes into all three judges' efforts. */
export const HOW_HARD: Record<Exclude<HowHard, 'custom'>, string | null> = { quick: 'low', balanced: null, thorough: 'high' };

/** How hard the judges look: the choice their three efforts make, or Custom. */
export function howHard(s: Record<string, unknown> | null | undefined): HowHard {
  const set = ROLES.map(([role]) => at(s, ['eval', 'debate', role, 'effort']) ?? null);
  const all = (v: string | null) => set.every((x) => x === v);
  return all(null) ? 'balanced' : all('low') ? 'quick' : all('high') ? 'thorough' : 'custom';
}

/** A judge's efforts, and what nothing set reads as: its default by its value. */
export function effortChoices(e: JudgeEval | undefined, role: string): { none: [string, string | null]; efforts: string[] } {
  const dflt = e?.default[role];
  return { none: dflt ? ['desktop.settings.effort_default', dflt] : ['desktop.settings.own_effort', null], efforts: e?.efforts ?? EFFORTS };
}

/** A judge's models, and whether any other may be typed; without a file, typed. */
export function modelChoices(e: JudgeEval | undefined): { models: string[]; typed: boolean } {
  return e ? { models: e.models ?? [], typed: e.model_typed } : { models: [], typed: true };
}

/** The value at `key` in a settings table, if it holds one. */
export function at(table: Record<string, unknown> | null | undefined, key: string[]): string | undefined {
  let v: unknown = table;
  for (const k of key) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined;
  return typeof v === 'string' ? v : undefined;
}

/** What a value reads as: a harness by its title; nothing set, by the words
 * for what then applies (a key of the words table). */
export function shownValue(e: Entry, v: string | undefined, titles: { harness: string; title: string }[]): string {
  if (v === undefined) {
    return { debate: 'desktop.settings.where_eval_runs', effort: 'desktop.settings.own_effort', model: 'desktop.settings.own_model' }[e.kind];
  }
  if (e.kind === 'debate') return titles.find((t) => t.harness === v)?.title ?? v;
  return v;
}

/** What a project sets for itself, in their order. */
export function differs(s: Settings | undefined): Entry[] {
  return ENTRIES.filter((e) => at(s?.project, e.key) !== undefined);
}

/** What judges must not do, a line added (`+`) or one taken out by its place;
 * emptied, the list denies nothing and stays. */
export function withDeny(list: unknown, which: '+' | number, value: string | null): string[] {
  const lines = Array.isArray(list) ? (list as string[]).slice() : [];
  if (which === '+' && value) lines.push(value);
  else if (typeof which === 'number') lines.splice(which, 1);
  return lines;
}

/** Whether this project records each Seal as a Git note: its own setting, never every project's. */
export function gitNoteOn(s: Settings | undefined): boolean {
  const e = (s?.project as { export?: { git_note?: unknown } } | null | undefined)?.export;
  return e?.git_note === true;
}
