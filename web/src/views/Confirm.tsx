// The confirmation over the page that every act that leaves asks first with
//: the question, what it does, Cancel and
// Proceed, coloured by what it costs. Cancel, Esc or a press outside closes it.
import { useLayoutEffect } from 'preact/hooks';
import { w } from '../words';
import { useBusy } from './Busy';

export type Cost = 'go' | 'warn' | 'danger';

/** What a Proceed that could not reach Weft's service says. */
const UNREACHED = 'No connection: Weft needs the network for this. Try again when you are back online.';

/** Proceed works until what it does has answered, the dialog staying; a
 * failure is said beside it until the person acts again. */
export function Confirm({ question, what, cost, onProceed, onClose }: { question: string; what: string; cost: Cost; onProceed: () => void | Promise<void>; onClose: () => void }) {
  const b = useBusy();
  const proceed = () => b.press('proceed', async () => {
    try {
      await onProceed();
      return null;
    } catch {
      return UNREACHED;
    }
  });
  // At commit, not after paint, so an Esc pressed as it shows still closes it.
  useLayoutEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div class="sure-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sure" role="dialog" aria-modal="true" aria-label={question}>
        <h2 class="sure-title">{question}</h2>
        <p class="sure-what">{what}</p>
        <div class="sure-acts">
          <button type="button" class="sure-act" onClick={onClose}>{w('act.cancel')}</button>
          {b.why('proceed')}
          <button type="button" {...b.on('proceed', `sure-act sure-act--${cost}`)} onClick={() => void proceed()}>{w('act.proceed')}</button>
        </div>
      </div>
    </div>
  );
}
