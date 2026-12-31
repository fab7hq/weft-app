// The signs a button can be, and the buttons made of one: its name is for a
// screen reader and under the pointer.
import type { JSX } from 'preact';

const ICON = {
  play: <path d="M5 3.5v9l7-4.5z" fill="currentColor" />,
  close: <path d="M4 4l8 8M12 4l-8 8" />,
  edit: <path d="M3 13l.7-2.9L10.6 3.2a1.2 1.2 0 0 1 1.7 0l.5.5a1.2 1.2 0 0 1 0 1.7L5.9 12.3z" />,
  copy: <><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" /><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" /></>,
  check: <path d="M3 8.5l3.5 3.5L13 4.5" />,
  bin: <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />,
  undo: <path d="M5.5 3L3 5.5 5.5 8M3.2 5.5H10a3.2 3.2 0 0 1 0 6.5H6" />,
  set: <><path d="M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6" /><circle cx="10" cy="5" r="1.5" /><circle cx="6" cy="11" r="1.5" /></>,
  stop: <rect x="4" y="4" width="8" height="8" rx="1" fill="currentColor" />,
  add: <path d="M8 3v10M3 8h10" />,
  agent: <path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z" />,
  team: <><circle cx="8" cy="3.8" r="1.8" /><circle cx="3.6" cy="12" r="1.8" /><circle cx="12.4" cy="12" r="1.8" /><path d="M7.1 5.4l-2.6 5M8.9 5.4l2.6 5" /></>,
  eval: <><circle cx="7" cy="7" r="4.5" /><path d="M10.3 10.3l3.2 3.2" /></>,
  side: <><rect x="1.5" y="2.5" width="13" height="11" rx="2" /><path d="M10 2.5v11" /></>,
  mic: <><rect x="6" y="1.5" width="4" height="8" rx="2" /><path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" /></>,
  file: <path d="M4 1.5h5l3 3v10H4zM9 1.5v3h3" />,
};
export type IconName = keyof typeof ICON;

export const Icon = ({ name }: { name: IconName }) => (
  <svg class="ic" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {ICON[name]}
  </svg>
);

type Props = { icon: IconName; label: string; class?: string } & Omit<JSX.IntrinsicElements['button'], 'icon' | 'label' | 'class'>;

/** A button whose sign says what it does. */
export const Sign = ({ icon, label, class: own = 'icon-act', ...rest }: Props) => (
  <button type="button" class={own} aria-label={label} title={label} {...rest}><Icon name={icon} /></button>
);

/** What a button that started work is while it runs: the circle says so, the square stops it. */
export const Running = ({ label, stop }: { label: string; stop: () => void }) => (
  <button class="send-key is-working" type="button" aria-label={label} title={label} onClick={stop}>
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="7.5" fill="none" stroke="currentColor" stroke-width="1.5" />
      <rect x="6" y="6" width="6" height="6" rx="1" fill="currentColor" />
    </svg>
  </button>
);
