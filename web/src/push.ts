// Notifications on this device: turned on from a tap, after
// the Home Screen on iPhone and iPad; one subscription per machine, with
// that machine's own VAPID key. A browser keeps one to a service worker's
// scope, so each machine has a scope of its own.
import { send } from './machine';
import { vapid } from './said';
import * as store from './store';

/** iPhone and iPad take a push only from the app added to the Home Screen. */
export function needsHomeScreen(): boolean {
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  const standalone = (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
  return ios && !standalone;
}

function key(vapid: string): Uint8Array<ArrayBuffer> {
  const s = atob(vapid.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (vapid.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** This machine's own registration, once it can take a subscription. */
async function registered(machine: string): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: scope(machine) });
  const coming = reg.active ? null : (reg.installing ?? reg.waiting);
  if (coming) await new Promise<void>((done) => coming.addEventListener('statechange', () => coming.state === 'activated' && done()));
  return reg;
}
const scope = (machine: string) => `/push/${encodeURIComponent(machine)}/`;

/** Take back every subscription of this browser. */
export async function dropAll(): Promise<void> {
  // Safari in a tab has no pushManager: there is nothing to drop.
  for (const reg of (await navigator.serviceWorker?.getRegistrations()) ?? []) await (await reg.pushManager?.getSubscription())?.unsubscribe();
}

/** Turn pushes on for this machine: why not, as a words key, if not. */
export async function turnOn(machine: string): Promise<string | null> {
  if (needsHomeScreen()) return 'web.push.home_screen';
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'web.push.unsupported';
  if (!vapid.value) return 'web.push.connect_first';
  if ((await Notification.requestPermission()) !== 'granted') return 'web.push.denied';
  try {
    const reg = await registered(machine);
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(vapid.value) });
    if (!send({ type: 'push', subscription: sub.toJSON() })) return 'web.why.not_connected';
    const kept = (await store.get<store.Kept>('macs', machine)) ?? {};
    await store.set('macs', machine, { ...kept, push: true });
    return null;
  } catch {
    return 'web.push.failed';
  }
}

export async function turnOff(machine: string): Promise<void> {
  send({ type: 'push', subscription: null });
  const reg = await registered(machine);
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const kept = (await store.get<store.Kept>('macs', machine)) ?? {};
  await store.set('macs', machine, { ...kept, push: false });
}
