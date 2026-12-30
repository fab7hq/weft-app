// What is open over the page: at most one menu and one dialog. Escape closes
// the one opened last, and the keyboard goes back to what opened it.
import { useLayoutEffect, useRef } from 'preact/hooks';

export interface Layer { kind: 'menu' | 'dialog'; shut: (by?: 'escape') => void }

const layers: Layer[] = [];

/** `layer` is open, in the place of another of its kind; what this gives takes it away once it is closed. */
export function opened(layer: Layer): () => void {
  for (const other of layers.filter((o) => o.kind === layer.kind)) other.shut();
  layers.push(layer);
  return () => {
    const i = layers.indexOf(layer);
    if (i >= 0) layers.splice(i, 1);
  };
}

/** Close everything open over the page. */
export function shutAll(): void {
  for (const l of [...layers]) l.shut();
}

/** Close what was opened last; whether there was one. */
export function escape(): boolean {
  const top = layers.at(-1);
  top?.shut('escape');
  return top !== undefined;
}

// Before the page's own keys: with something open, Escape is for it alone.
if (typeof document !== 'undefined') {
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing && escape()) e.stopImmediatePropagation();
  }, true);
}

/** Open while `on`. A press outside `inside` closes it too; a menu also goes with the window's keys and with the page. */
export function useLayer(on: boolean, kind: Layer['kind'], shut: Layer['shut'], inside?: string): void {
  const last = useRef(shut);
  last.current = shut;
  useLayoutEffect(() => {
    if (!on) return;
    const from = document.activeElement;
    const close = () => last.current();
    const gone = opened({ kind, shut: (by) => last.current(by) });
    const press = (e: Event) => inside && !(e.target as Element).closest?.(inside) && close();
    addEventListener('pointerdown', press);
    if (kind === 'menu') {
      addEventListener('blur', close);
      addEventListener('popstate', close);
    }
    return () => {
      gone();
      removeEventListener('pointerdown', press);
      removeEventListener('blur', close);
      removeEventListener('popstate', close);
      queueMicrotask(() => {
        const lost = !document.activeElement || document.activeElement === document.body;
        if (lost && from instanceof HTMLElement && from.isConnected && from.matches('button, a, [role]')) from.focus();
      });
    };
  }, [on, kind, inside]);
}
