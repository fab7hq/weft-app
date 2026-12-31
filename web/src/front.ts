// What the person looks at on this device: the machine sends no notification of
// it. A hidden page lets its connection go, and one shown again looks at once.
import { effect } from '@preact/signals';
import { link, look, rest, send } from './machine';

const HIDDEN_FOR = 30_000;

/** The agent in front. */
let front: string | null = null;
export function inFront(agent: string | null): void {
  if (front === agent) return;
  front = agent;
  sendSeen();
}

const sendSeen = () => void send({ type: 'seen', foreground: document.visibilityState === 'visible', agent: front });

export function bindFront(): void {
  let hidden: number | undefined;
  effect(() => {
    if (link.value === 'connected') sendSeen();
  });
  document.addEventListener('visibilitychange', () => {
    clearTimeout(hidden);
    if (document.visibilityState === 'hidden') {
      sendSeen();
      hidden = window.setTimeout(rest, HIDDEN_FOR);
      return;
    }
    if (link.value === 'connected') sendSeen();
    look();
  });
  // Back on a network: reconnect at once rather than at the next try.
  addEventListener('online', look);
}
