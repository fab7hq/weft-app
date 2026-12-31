// The confirmation over the page that every act that leaves asks first with
//: the question, what it does, Cancel and
// Proceed, coloured by what it costs. Cancel, Esc or a press outside closes it.
import { createPortal } from 'preact/compat';
import type { Stops } from '../closing';
import { takesFocus } from '../keys';
import { useLayer } from '../layers';
import asksFirst from '../asks_first.json';
import { fill, w } from '../words';
import { useBusy } from './Busy';

/** An act that asks first, by its name in the table both apps have from Weft. */
export type Asks = keyof typeof asksFirst;

/** The confirmation of `act`, `about` filling its words. Proceed, named as the act says, works until what it does has
 * answered, the dialog staying; why it was refused, or that it could not reach Weft, is said beside it until the
 * person acts again. `stops` lists what stops with it. Drawn over the whole app, whatever it is opened from. */
export function Confirm({ act, about = {}, stops, onProceed, onClose }: { act: Asks; about?: Record<string, string>; stops?: Stops | null; onProceed: () => void | string | null | Promise<void | string | null>; onClose: () => void }) {
  const asks = asksFirst[act];
  const [question, what] = [fill(asks.question, about), fill(asks.what, about)];
  const b = useBusy(`${question} ${what}`);
  const proceed = () => b.press('proceed', async () => {
    try {
      return (await onProceed()) || null;
    } catch {
      return w('refused.unreached');
    }
  });
  useLayer(true, 'dialog', onClose);
  return createPortal(
    <div class="sure-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sure" role="dialog" aria-modal="true" aria-label={question}>
        <h2 class="sure-title">{question}</h2>
        <p class="sure-what">{what}</p>
        {stops && (
          <>
            <ul class="sure-stops">
              {stops.rows.map((r, n) => (
                <li key={n}>
                  <span class={`agent-dot${r.tone}`} aria-hidden="true">{r.shape}</span>
                  <b>{r.name}</b>
                  <span class="sure-stops-said">{r.said}</span>
                </li>
              ))}
            </ul>
            <p class="sure-what">{stops.after}</p>
          </>
        )}
        <div class="sure-acts">
          <button ref={takesFocus} type="button" class="sure-act" onClick={onClose}>{w('act.cancel')}</button>
          {b.why('proceed')}
          <button type="button" {...b.on('proceed', `sure-act sure-act--${asks.cost}`)} onClick={() => void proceed()}>{w(asks.yes)}</button>
        </div>
      </div>
    </div>,
    document.getElementById('app') ?? document.body,
  );
}
