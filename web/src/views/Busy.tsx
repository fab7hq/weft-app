// The buttons of a view that wait for Weft's answer: what each shows while it
// waits, and why its last press failed, beside it.
import { useEffect, useRef, useState } from 'preact/hooks';
import { type Act, Busy } from '../busy';

export interface Busied {
  /** Press a button: its act runs unless it already waits. Null once done, else why not; undefined for a press not
   * taken. */
  press: (key: string, act: Act) => Promise<string | null | undefined>;
  /** What the button shows: its class (with the one it has), and that it waits. */
  on: (key: string, own: string) => { class: string; 'aria-busy'?: true; 'aria-disabled'?: true };
  /** Why its last press failed, beside it, until the next press. */
  why: (key: string) => preact.JSX.Element | null;
}

export function useBusy(): Busied {
  const [, render] = useState(0);
  const busy = useRef<Busy | null>(null);
  busy.current ??= new Busy(() => render((n) => n + 1));
  useEffect(() => () => busy.current?.drop(), []);
  const b = busy.current;
  return {
    press: (key, act) => b.press(key, act),
    on: (key, own) => (b.shows(key) ? { class: `${own} is-busy`, 'aria-busy': true, 'aria-disabled': true } : { class: own }),
    why: (key) => {
      const why = b.why(key);
      return why ? <span class="busy-why" role="alert">{`✗ ${why}`}</span> : null;
    },
  };
}
