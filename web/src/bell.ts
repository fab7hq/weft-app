// Notifications opened or cleared here: gone on every device, and here at once.
import { send } from './machine';
import * as said from './said';

export function putAway(notices: { id: string; at: number }[]): void {
  if (!said.away.value || notices.length === 0) return;
  const now = notices.map((n): [string, number] => [n.id, n.at]);
  if (send({ type: 'act', act: 'put_away', notices: now })) said.putAway(Object.fromEntries(now));
}
