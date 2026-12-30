/** The switch the cards draw, kept a checkbox for whoever reads the page. */
export function Switch({ id, on, toggle, label }: { id: string; on: boolean; toggle: () => void; label?: string }) {
  return (
    <span class="switch">
      <input id={id} type="checkbox" checked={on} aria-label={label} onChange={toggle} class="switch-input" />
      <span class="switch-track" aria-hidden="true">
        <span class="switch-knob" />
      </span>
    </span>
  );
}
