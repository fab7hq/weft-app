// The confirmation over the page that every act that leaves asks first with
//: the question, what it does, Cancel and
// Proceed, coloured by what it costs. Cancel, Esc or a press outside closes it.
import { createPortal } from 'preact/compat';
import { useLayoutEffect } from 'preact/hooks';
import { w } from '../words';
import { useBusy } from './Busy';

export type Cost = 'go' | 'warn' | 'danger';

/** Proceed, labelled `act` when it has its own word, works until what it does has answered, the dialog staying; why
 * it was refused, or that it could not reach Weft, is said beside it until the person acts again. Drawn over the
 * whole app, whatever it is opened from. */
export function Confirm({ question, what, cost, act, onProceed, onClose }: { question: string; what: string; cost: Cost; act?: string; onProceed: () => void | string | null | Promise<void | string | null>; onClose: () => void }) {
  const b = useBusy();
  const proceed = () => b.press('proceed', async () => {
    try {
      return (await onProceed()) || null;
    } catch {
      return w('refused.unreached');
    }
  });
  // At commit, not after paint, so an Esc pressed as it shows still closes it.
  useLayoutEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <div class="sure-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sure" role="dialog" aria-modal="true" aria-label={question}>
        <h2 class="sure-title">{question}</h2>
        <p class="sure-what">{what}</p>
        <div class="sure-acts">
          <button type="button" class="sure-act" onClick={onClose}>{w('act.cancel')}</button>
          {b.why('proceed')}
          <button type="button" {...b.on('proceed', `sure-act sure-act--${cost}`)} onClick={() => void proceed()}>{act ?? w('act.proceed')}</button>
        </div>
      </div>
    </div>,
    document.getElementById('app') ?? document.body,
  );
}
