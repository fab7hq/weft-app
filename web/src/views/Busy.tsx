// The buttons of a view that wait for Weft's answer: what each shows while it
// waits, and why its last press failed, beside it.
import { useEffect } from 'preact/hooks';
import { saidHere } from '../refused';
import { type Act, keyOf, press, read, shows, whyOf } from '../acts';

export interface Busied {
  /** Press a button: its act runs unless it already waits. Null once done, else why not; undefined for a press not
   * taken. */
  press: (key: string, act: Act) => Promise<string | null | undefined>;
  /** What the button shows: its class (with the one it has), and that it waits. */
  on: (key: string, own: string) => { class: string; 'data-act': string; 'aria-busy'?: true; 'aria-disabled'?: true };
  /** It waits, and shows it. */
  shows: (key: string) => boolean;
  /** Why its last press failed, beside it, until the next press. */
  why: (key: string) => preact.JSX.Element | null;
}

/** The buttons on `on`: a team, a piece of its work, an agent. */
export function useBusy(on: string): Busied {
  // What was said here is read once the person leaves.
  useEffect(() => () => read(on), [on]);
  return {
    press: (key, act) => press(on, key, act),
    on: (key, own) => ({ 'data-act': key, ...(shows(keyOf(on, key)) ? { class: `${own} is-busy`, 'aria-busy': true, 'aria-disabled': true } : { class: own }) }),
    shows: (key) => shows(keyOf(on, key)),
    why: (key) => {
      const why = saidHere(whyOf(keyOf(on, key)));
      return why ? <span class="busy-why" role="alert">{`✗ ${why}`}</span> : null;
    },
  };
}
