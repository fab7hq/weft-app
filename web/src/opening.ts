// A pane Weft opens, as the machine tells it: its steps until its agent is
// ready and has taken what Weft typed, and whether it never took it, when the
// pane asks its person. Its time runs on this device's clock.
import type { Agent } from './machine';
import { stepLine, stepWords, type StepLine } from './jobs';
import { elapsed } from './waits';
import { fill, w } from './words';

export interface Shown {
  stuck: boolean;
  /** What it waits for now, or, stuck, what its agent has not done. */
  words: string;
  /** What the person does, when stuck. */
  help: string | null;
  time: string;
  lines: StepLine[];
}

/** What `a`'s pane shows over its screen at `now`, while Weft opens it. */
export function opening(a: Agent, now: number): Shown | null {
  const o = a.opening;
  if (!o || !a.running) return null;
  const at = o.steps.find((s) => s.state === 'now');
  const agent = o.steps.find((s) => s.args?.agent)?.args?.agent ?? a.title;
  return {
    stuck: o.stuck,
    words: o.stuck ? fill('pane.not_taken', { agent }) : at ? stepWords(at) : '',
    help: o.stuck ? w('pane.not_taken_help') : null,
    time: elapsed(Math.max(0, now - o.since)),
    lines: o.steps.map((s) => stepLine(s, now, now)),
  };
}
