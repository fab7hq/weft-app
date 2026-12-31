// The machine's settings, read and changed there: every device is told. What
// the machine would not take, it says.
import { request } from './machine';
import { refused } from './refused';
import { heardSettings, notSaved, settings } from './said';
import type { Settings } from './settings';
import { save } from './waits';

/** The machine's settings, asked of it. */
export async function askSettings(): Promise<void> {
  const r = await request({ type: 'settings' });
  if (r?.type !== 'ok') return;
  heardSettings(r.settings as Settings);
  notSaved(null);
}

/** What else Settings shows: the `rules` an Eval's readers keep, or the
 * `harnesses` Weft supports; or, when the machine would not say, `refused` with
 * its reason. */
export async function readSettings(what: 'rules' | 'harnesses'): Promise<unknown> {
  const r = await request({ type: 'settings', what });
  if (r?.type === 'error') return { refused: refused(r) };
  return r?.type === 'ok' ? (r.settings as Record<string, unknown>) : null;
}

/** One of the machine's settings changed; every device is told. What the
 * machine would not take, it says. */
export async function setSetting(key: string[], value: unknown): Promise<string | null> {
  notSaved(null);
  // What the machine would not take stays said.
  const r = await save(() => request({ type: 'set', scope: 'machine', key, value }));
  if (r?.type === 'ok') {
    heardSettings(r.settings as Settings);
    return null;
  }
  if (r?.code === 'unknown') notSaved({ key: key.join('.'), asked: value });
  // Every control says again what the machine last confirmed.
  heardSettings(settings.value && { ...settings.value });
  return r ? refused(r) : null;
}

/** What stops with projects' own settings was read: the machine takes them out. */
export async function retireProjects(): Promise<void> {
  const r = await save(() => request({ type: 'retire' }));
  if (r?.type === 'ok') heardSettings(r.settings as Settings);
}
