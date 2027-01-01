// The keyboard does what a pointer does: Enter and Space press a row, the
// arrows go through a list, and Tab stays in a dialog that covers the page.
const PRESSED = '[role="treeitem"], [role="option"], [role="button"], [role="menuitem"]';
const LIST = '[role="tree"], [role="menu"], [role="listbox"]';
const ITEM = '[role="treeitem"], [role="option"], [role^="menuitem"]';
const STOP = 'button, a[href], input, select, textarea, [tabindex="0"]';

const seen = (e: Element) => e.getClientRects().length > 0 && !e.matches(':disabled, [aria-disabled="true"]');
const all = (within: Element, what: string) => [...within.querySelectorAll<HTMLElement>(what)].filter(seen);

/** Where `key` goes from the item `at` of `n`, or null for another key. */
export function goes(key: string, at: number, n: number): number | null {
  if (key === 'ArrowDown') return Math.min(at + 1, n - 1);
  if (key === 'ArrowUp') return Math.max(at - 1, 0);
  return key === 'Home' ? 0 : key === 'End' ? n - 1 : null;
}

function pressed(e: KeyboardEvent): void {
  const on = e.target;
  if (!(on instanceof Element) || e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Tab') {
    const modal = on.closest('[aria-modal="true"]');
    const stops = modal ? all(modal, STOP) : [];
    if (stops.length === 0 || on !== stops.at(e.shiftKey ? 0 : -1)) return;
    e.preventDefault();
    return stops.at(e.shiftKey ? -1 : 0)!.focus();
  }
  if ((e.key === 'Enter' || e.key === ' ') && on.matches(PRESSED) && !on.matches('button')) {
    e.preventDefault();
    on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return;
  }
  if (on.matches('input, textarea, select')) return;
  // From the button that opened a menu, down goes into it.
  const opened = e.key === 'ArrowDown' && on.matches('[aria-expanded="true"]:not([role="treeitem"])');
  const list = opened ? (on.parentElement?.querySelector(LIST) ?? on.closest('form')?.querySelector(LIST)) : on.closest(LIST);
  if (!list) return;
  const items = all(list, ITEM);
  const to = goes(e.key, items.indexOf(on.closest<HTMLElement>(ITEM)!), items.length);
  if (to === null || items.length === 0) return;
  e.preventDefault();
  items[to].focus();
}

export function bindKeys(): void {
  document.addEventListener('keydown', pressed);
}

/** The `ref` of what has the keyboard as a dialog opens. What opened it is noted first, to have it back. */
export function takesFocus(box: HTMLElement | null): void {
  if (box) queueMicrotask(() => box.isConnected && !box.contains(document.activeElement) && box.focus());
}
