// Appearance is kept on this device alone: System, the default, follows the
// device; Light and Dark stay as chosen.
import { signal } from '@preact/signals';

export type Appearance = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_KEY = 'weft.appearance';

export function parseAppearance(raw: string | null | undefined): Appearance {
  return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
}

export function resolveTheme(pref: Appearance, systemLight: boolean): ResolvedTheme {
  return pref === 'system' ? (systemLight ? 'light' : 'dark') : pref;
}

function readStored(): Appearance {
  try {
    return parseAppearance(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
}

function systemPrefersLight(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: light)').matches
    : false;
}

export const appearance = signal<Appearance>(readStored());
export const resolvedTheme = signal<ResolvedTheme>(resolveTheme(appearance.value, systemPrefersLight()));

export function applyTheme(): void {
  const next = resolveTheme(appearance.value, systemPrefersLight());
  resolvedTheme.value = next;
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = next;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', next === 'light' ? '#f5f7fa' : '#090d16');
}

export function setAppearance(next: Appearance): void {
  appearance.value = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Private windows keep the choice for this session only.
  }
  applyTheme();
}

let listening = false;

export function initTheme(): void {
  appearance.value = readStored();
  applyTheme();
  if (listening || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  listening = true;
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  const onChange = () => {
    if (appearance.value === 'system') applyTheme();
  };
  mq.addEventListener?.('change', onChange);
}
