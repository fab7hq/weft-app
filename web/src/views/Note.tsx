// What is said over a page until the person puts it away: a sign, what
// happened, and what to know of it.
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { shutAll } from '../layers';
import { notKnown } from '../machine';
import { fill, w } from '../words';
import { Sign } from './Icon';

export function Note({ sign, why, close, children }: { sign: ComponentChildren; why: string; close: () => void; children: ComponentChildren }) {
  return (
    <div class="held held--note" role="alert">
      {sign}
      <div>{children}<small>{why}</small></div>
      <Sign icon="close" class="icon-act bare" label={w('act.close')} onClick={close} />
    </div>
  );
}

/** An act the connection dropped under, not known to be done: under every page's bar. */
export function NotKnown() {
  const act = notKnown.value;
  // A dialog it was asked in would cover it.
  useEffect(() => void (act && shutAll()), [act]);
  if (!act) return null;
  return (
    <Note sign={<span>?</span>} why={w('act.not_known_what')} close={() => (notKnown.value = null)}>
      {act.name ? fill('act.not_known', { act: act.name }) : w('refused.unknown_act_id')}
    </Note>
  );
}
