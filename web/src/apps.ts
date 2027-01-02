// How each agent app stands on a machine, by the code the machine says.
import type { JudgeEval } from './settings';
import type { Limit } from './uses';
import { fill, w } from './words';

/** An agent app its Weft supports, as `settings` `harnesses` says it. */
export interface Supported {
  harness: string;
  title: string;
  version?: string | null;
  verified: string | null;
  /** `ready`, `behind`, `signed_out`, `not_set_up`, …: a code, never shown. */
  state: string;
  /** Why it cannot start an agent: a word's key. */
  not_ready: string | null;
  eval?: JudgeEval | null;
  /** What is left of its plan, for an app with one account. */
  limits?: Limit[] | null;
  /** The person's accounts of it, for an app that can have several; none when all were removed. */
  accounts?: Account[] | null;
  /** The account a new agent takes in each project, by its name. */
  picks?: Record<string, string> | null;
}

/** One of the person's accounts of an app, and how it stands. */
export interface Account {
  id: string;
  name: string;
  state: string;
  not_ready: string | null;
  /** What is left of its plan. */
  limits?: Limit[];
}

export interface Standing {
  mark: string;
  tone: 'ok' | 'warn' | 'no';
  word: string;
  what?: string;
  needs: boolean;
}

/** Its mark, its word, the chip's colour, what to do on the machine, and whether it needs the person. */
export function standing(h: { state: string }): Standing {
  switch (h.state) {
    case 'ready': return { mark: '✓', tone: 'ok', word: w('settings.apps.ready'), needs: false };
    case 'behind': return { mark: '■', tone: 'warn', word: w('settings.apps.update'), what: w('web.apps.update_what'), needs: true };
    case 'no_account': return { mark: '■', tone: 'warn', word: w('settings.apps.no_account'), what: w('web.apps.no_account_what'), needs: true };
    case 'signed_out': return { mark: '■', tone: 'warn', word: w('settings.apps.signed_out'), what: w('web.apps.signed_out_what'), needs: true };
    case 'not_found': return { mark: '□', tone: 'no', word: w('settings.apps.missing'), what: w('web.apps.missing_what'), needs: false };
    case 'not_set_up':
    case 'cannot_install':
    case 'failed': return { mark: '■', tone: 'warn', word: w('settings.apps.setup'), what: w('web.apps.setup_what'), needs: true };
    case 'running': return { mark: '●', tone: 'no', word: w('settings.apps.setting_up'), needs: false };
    case 'checking': return { mark: '●', tone: 'no', word: w('settings.apps.checking'), needs: false };
    default: return { mark: '?', tone: 'no', word: w('settings.apps.unknown'), needs: false };
  }
}

/** The version of it on the machine, and the one Weft was last checked on; null when it is not there. */
export const versionOf = (h: Supported): string | null =>
  h.version ? (h.verified ? fill('settings.apps.version', { version: h.version, verified: h.verified }) : h.version) : null;

/** The state in which an app needs the person, its own or one of its accounts'; null when nothing does. */
export const needs = (h: Supported): string | null => [h, ...(h.accounts ?? [])].find((x) => standing(x).needs)?.state ?? null;

/** The agent apps that need the person: how many, and a list's summary of them. */
export function appsNeeding(list: Supported[] | null): { n: number; said: string } {
  const needing = (list ?? []).map(needs).filter((s) => s !== null);
  if (needing.length === 0) return { n: 0, said: '' };
  if (needing.length > 1) return { n: needing.length, said: fill('settings.apps.need', { n: String(needing.length) }) };
  const one = ({ behind: 'settings.apps.needs_update', signed_out: 'web.apps.needs_sign_in', no_account: 'web.apps.needs_sign_in' } as Record<string, string>)[needing[0]] ?? 'settings.apps.needs_setup';
  return { n: 1, said: w(one) };
}

/** Why an app cannot start an agent, as a list says it beside its name; null when it can. */
export const restsFor = (list: Supported[] | null, harness: string): string | null => rests(list?.find((h) => h.harness === harness));

/** The same of the app, or of one of its accounts. */
export const rests = (x: { not_ready: string | null } | undefined): string | null => (x?.not_ready ? w(x.not_ready).toLowerCase() : null);
