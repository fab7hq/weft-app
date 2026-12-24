// Each button waits for its own act: the requests its press sent, and the jobs
// they began. While they work it takes no second press; after its first half
// second it shows that it waits. What only reads holds no button. On another
// page the same button is another act's, so leaving the page lets it go.
import { effect } from '@preact/signals';
import { QUIET_MS } from './acts';
import { byReq, jobs } from './jobs';
import { here } from './nav';

/** A request sent: its answer, and the number it goes with now. */
type Sent = Promise<unknown> & { req: number };

/** Requests that only read. */
const READS = new Set(['read', 'settings']);

/** The requests a press is sending, while its handlers run, and what its button says. */
let pressing: Sent[] | null = null;
let named: string | null = null;

/** What the button being pressed says: its words, or an icon's; null while none is. */
export const pressed = (): string | null => (pressing ? named : null);

/** A label without the sign at either end. */
const nameOf = (button: HTMLElement) => (button.getAttribute('aria-label') ?? button.textContent ?? '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || null;

/** A request is sent: a press under way holds it, unless it only reads. */
export function noted(type: string, sent: Sent): void {
  if (pressing && !READS.has(type)) pressing.push(sent);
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
    named = nameOf(button);
    const page = pageNow();
    // What the press sends before the page next draws is its own.
    setTimeout(() => {
      if (pressing === sent) pressing = null;
      if (sent.length > 0) wait(button, sent, page);
    });
  }, true);
}

/** The page in front, by what it shows. */
const pageNow = () => JSON.stringify(here());

function wait(button: HTMLElement, sent: Sent[], page: string): void {
  if (pageNow() !== page) return;
  button.dataset.acting = '';
  button.setAttribute('aria-busy', 'true');
  const shown = setTimeout(() => { button.dataset.acting = 'shown'; }, QUIET_MS);
  let answered = false;
  let held = true;
  let stop = (): void => {};
  const look = () => {
    const over = answered && !sent.some((s) => byReq(s.req) !== null);
    if (!held || (!over && pageNow() === page)) return;
    held = false;
    clearTimeout(shown);
    delete button.dataset.acting;
    button.removeAttribute('aria-busy');
    stop();
  };
  stop = effect(() => { void jobs.value; void here(); queueMicrotask(look); });
  void Promise.all(sent).then(() => (answered = true, look()));
}
