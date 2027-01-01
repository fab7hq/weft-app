// The ring over the message field: a part for each of the four steps with its
// sign, and the button that opens it, whose place the step picked takes.
import { useLayer } from '../layers';
import { STEPS, type Step, stepClass, stepName } from '../steps';
import { fill, w } from '../words';
import { Icon } from './Icon';

const SIGNS = [
  <path d="M8 1.8a4.3 4.3 0 0 0-2.4 7.9V11h4.800V9.7A4.3 4.3 0 0 0 8 1.8zM6.2 13.6h3.6" />,
  <path d="M3 4h1M3 8h1M3 12h1M6.5 4H13M6.5 8H13M6.5 12H10.5" />,
  <path d="M1.5 8c2.2-2.6 4.3-3.6 6.5-3.6S12.3 5.4 14.5 8c-2.2 2.6-4.3 3.6-6.5 3.6S3.7 10.600 1.5 8zM5.5 8h5" />,
  <><circle cx="7" cy="7" r="4.3" /><path d="M10.2 10.2L13.7 13.7" /></>,
];

/** A point of a circle about `c`, at degrees from its right, clockwise. */
const point = (c: number, r: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180;
  return `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`;
};

const [C, OUTER, INNER] = [82, 78, 41];
/** One of the four parts, as far from the next at its inner edge as at its outer. */
function part(i: number): string {
  const [from, to] = [90 * i - 135, 90 * i - 45];
  const gap = (r: number) => ((1.6 / r) * 180) / Math.PI;
  const [o, n] = [gap(OUTER), gap(INNER)];
  return `M${point(C, OUTER, from + o)}A${OUTER} ${OUTER} 0 0 1 ${point(C, OUTER, to - o)}L${point(C, INNER, to - n)}A${INNER} ${INNER} 0 0 0 ${point(C, INNER, from + n)}Z`;
}
const signAt = (i: number) => point(C - 9, 59, 90 * i - 90);
const arc = (i: number) => `M${point(11, 7.6, 90 * i - 122)}A7.6 7.6 0 0 1 ${point(11, 7.6, 90 * i - 58)}`;

/** Before the words: the ring, small, or the step picked in its place. A press on the step takes it off. Open, the ring is ✕. */
export function RingKey({ picked, open, off, press, drop }: { picked: Step | null; open: boolean; off: boolean; press: () => void; drop: () => void }) {
  const keep = (e: Event) => e.preventDefault();
  if (picked) {
    const label = fill('steps.off', { step: stepName(picked) });
    return (
      <button class={`step-on ${stepClass(picked)}`} type="button" aria-label={label} title={label} disabled={off} onMouseDown={keep} onClick={drop}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">{SIGNS[STEPS.indexOf(picked)]}</svg>
        <Icon name="close" />
        {stepName(picked)}
      </button>
    );
  }
  const label = w(open ? 'steps.close' : 'steps.title');
  return (
    <button class="msg-add ring-key" type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} disabled={off} onMouseDown={keep} onClick={press}>
      {open ? <Icon name="close" /> : (
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="4" aria-hidden="true">
          {STEPS.map((s, i) => <path key={s} d={arc(i)} />)}
        </svg>
      )}
    </button>
  );
}

/** A press picks a step and closes the ring. */
export function Ring({ pick, shut }: { pick: (to: Step) => void; shut: () => void }) {
  useLayer(true, 'menu', shut, '.ring, .ring-key');
  return (
    <div class="ring" role="menu" aria-label={w('steps.title')} onMouseDown={(e) => e.preventDefault()}>
      <svg viewBox="0 0 164 164">
        <circle class="ring-disc" cx={C} cy={C} r="81" />
        {STEPS.map((s, i) => (
          <g key={s} class={`ring-step ${stepClass(s)}`} role="menuitem" tabindex={0} aria-label={stepName(s)} onClick={() => (pick(s), shut())}>
            <title>{stepName(s)}</title>
            <path class="ring-part" d={part(i)} />
            <g class="ring-sign" transform={`translate(${signAt(i)}) scale(1.125)`}>{SIGNS[i]}</g>
          </g>
        ))}
      </svg>
    </div>
  );
}
