// How each agent app stands on a machine, by the code the machine says.
import type { JudgeEval } from './settings';
import { fill, w } from './words';

/** An agent app its Weft supports, as `settings` `harnesses` says it. */
export interface Supported {
  harness: string;
  title: string;
  version?: string | null;
  verified: string | null;
  /** `Ready`, `Behind`, `SignedOut`, `NotSetUp`, …: a code, never shown. */
  state: string;
  /** Why it cannot start an agent: a word's key. */
  not_ready: string | null;
  eval?: JudgeEval | null;
}

export interface Standing {
  mark: string;
  tone: 'ok' | 'warn' | 'no';
  word: string;
  what?: string;
  needs: boolean;
}

/** Its mark, its word, the chip's colour, what to do on the machine, and whether it needs the person. */
export function standing(h: Supported): Standing {
  switch (h.state) {
    case 'Ready': return { mark: '✓', tone: 'ok', word: w('settings.apps.ready'), needs: false };
    case 'Behind': return { mark: '■', tone: 'warn', word: w('settings.apps.update'), what: w('web.apps.update_what'), needs: true };
    case 'SignedOut': return { mark: '■', tone: 'warn', word: w('settings.apps.signed_out'), what: w('web.apps.signed_out_what'), needs: true };
    case 'NotFound': return { mark: '□', tone: 'no', word: w('settings.apps.missing'), what: w('web.apps.missing_what'), needs: false };
    case 'NotSetUp':
    case 'CannotInstall':
    case 'Failed': return { mark: '■', tone: 'warn', word: w('settings.apps.setup'), what: w('web.apps.setup_what'), needs: true };
    case 'Running': return { mark: '●', tone: 'no', word: w('settings.apps.setting_up'), needs: false };
    case 'Checking': return { mark: '●', tone: 'no', word: w('settings.apps.checking'), needs: false };
    default: return { mark: '?', tone: 'no', word: w('settings.apps.unknown'), needs: false };
  }
}

/** The version of it on the machine, and the one Weft was last checked on; null when it is not there. */
export const versionOf = (h: Supported): string | null =>
  h.version ? (h.verified ? fill('settings.apps.version', { version: h.version, verified: h.verified }) : h.version) : null;

/** The agent apps that need the person: how many, and a list's summary of them. */
export function appsNeeding(list: Supported[] | null): { n: number; said: string } {
  const needing = (list ?? []).filter((h) => standing(h).needs);
  if (needing.length === 0) return { n: 0, said: '' };
  if (needing.length > 1) return { n: needing.length, said: fill('settings.apps.need', { n: String(needing.length) }) };
  const one = { Behind: 'settings.apps.needs_update', SignedOut: 'web.apps.needs_sign_in' }[needing[0].state] ?? 'settings.apps.needs_setup';
  return { n: 1, said: w(one) };
}

/** Why an app cannot start an agent, as a list says it beside its name; null when it can. */
export const restsFor = (list: Supported[] | null, harness: string): string | null => {
  const why = list?.find((h) => h.harness === harness)?.not_ready;
  return why ? w(why).toLowerCase() : null;
};
