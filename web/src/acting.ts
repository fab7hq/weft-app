// Each button waits for its own act: the requests its press sent, and the jobs
// they began. While they work it takes no second press; after its first half
// second it shows that it waits. What only reads holds no button.
import { effect } from '@preact/signals';
import { QUIET_MS } from './busy';
import { byReq, jobs } from './jobs';

/** Requests that only read. */
const READS = new Set(['read', 'settings']);

/** The requests a press is sending, while its handlers run. */
let pressing: { req: number; answered: Promise<unknown> }[] | null = null;

/** A request is sent: a press under way holds it, unless it only reads. */
export function noted(type: unknown, req: number, answered: Promise<unknown>): void {
  if (pressing && !READS.has(String(type))) pressing.push({ req, answered });
}

/** The button pressed last: only a second click on the same one is a double click. */
let last: Element | null = null;

/** The page's buttons wait for their acts, and a double click is one click. */
export function bindActs(root: Document = document): void {
  root.addEventListener('click', (e) => {
    const button = (e.target as Element | null)?.closest?.('button, [role="button"]');
    if (!(button instanceof HTMLElement)) return;
    const again = button === last && e.detail > 1;
    last = button;
    if (button.dataset.acting !== undefined || again) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const sent: typeof pressing = [];
    pressing = sent;
    // What the press sends before the page next draws is its own.
    setTimeout(() => {
      if (pressing === sent) pressing = null;
      if (sent.length > 0) wait(button, sent);
    });
  }, true);
}

function wait(button: HTMLElement, sent: { req: number; answered: Promise<unknown> }[]): void {
  button.dataset.acting = '';
  button.setAttribute('aria-busy', 'true');
  const shown = setTimeout(() => { button.dataset.acting = 'shown'; }, QUIET_MS);
  let answered = false;
  let stop = (): void => {};
  const over = () => {
    if (!answered || sent.some((s) => byReq(s.req) !== null)) return;
    clearTimeout(shown);
    delete button.dataset.acting;
    button.removeAttribute('aria-busy');
    stop();
  };
  void Promise.all(sent.map((s) => s.answered)).then(() => {
    answered = true;
    stop = effect(() => { void jobs.value; queueMicrotask(over); });
  });
}
