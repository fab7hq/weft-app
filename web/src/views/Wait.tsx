// Every wait says so: where the person acted, a breathing dot and what is
// being done; past a few seconds a moving bar and the time so far. Once the
// machine says how its job goes, its steps, the count under way and a bar
// filled by how much is done, when it can tell. What is
// still coming breathes where it will be. A failure is said in amber where
// the work was shown, until the person acts again.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Agent } from '../machine';
import { here } from '../nav';
import * as J from '../jobs';
import type { StepLine } from '../jobs';
import { acted, elapsed, failed, isLong, saving, working } from '../waits';
import { fill, w } from '../words';
import { opening } from '../opening';
export { Coming, ReadFailed } from './Read';

// A press on a control is the person acting: a failure said before has been read.
addEventListener('pointerdown', (e) => {
  if (failed.value && (e.target as Element | null)?.closest?.('button, select, input, textarea, a, [role="treeitem"], [role="button"]')) acted();
}, { capture: true });

/** The time now, a second at a time, while `on`. */
export function useNow(on: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

/** A breathing dot. */
export const Dot = () => <span class="wait-dot" aria-hidden="true" />;

/** A moving bar: working, how long unknown. */
export const Moving = () => <span class="wait-bar" aria-hidden="true"><i /></span>;

/** The bar: filled by how much is done when the machine can tell, else moving. */
export function Bar({ share, small = false }: { share: number | null; small?: boolean }) {
  if (share === null) return <Moving />;
  return (
    <span class={small ? 'wait-bar wait-bar--fill wait-bar--small' : 'wait-bar wait-bar--fill'} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
      <b style={{ width: `${(share * 100).toFixed(1)}%` }} />
    </span>
  );
}

/** Each step's mark: done ✓, under way the breathing dot, to come ○. */
function Mark({ state }: { state: StepLine['state'] }) {
  if (state === 'now') return <span class="wait-step-mark"><Dot /></span>;
  return <span class="wait-step-mark" aria-hidden="true">{state === 'done' ? '✓' : state === 'failed' ? '✕' : state === 'skipped' ? '–' : '○'}</span>;
}

/** A wait's steps: done ones muted with their time, the one under way with
 * its count and its time so far, those to come faint. */
export function Steps({ lines }: { lines: StepLine[] }) {
  return (
    <div class="wait-steps" role="list">
      {lines.map((l, i) => (
        <div key={i} class={`wait-step wait-step--${l.state}`} role="listitem" data-state={l.state}>
          <Mark state={l.state} />
          <div class="wait-step-body">
            <span class="wait-step-words">{l.words}</span>
            {l.count && (
              <span class="wait-step-count">
                <span class="mono">{l.count}</span>
                {l.fresh && <span class="wait-step-fresh">{` · ${l.fresh}`}</span>}
              </span>
            )}
            <span class="spacer" />
            {l.time && <span class="wait-step-time">{l.time}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** What is being done, as one line: the dot, its words, what it is on and,
 * past a few seconds, the time so far; the moving bar under it then. With the
 * machine's job for it, its time and bar at once, the bar filled by how much
 * is done, and its steps. */
export function WorkingLine({ words, about, since, job = null, children }: { words: string; about?: string; since: number; job?: J.Held | null; children?: ComponentChildren }) {
  const now = useNow(true);
  const long = !!job || isLong(since, now);
  return (
    <div class="wait-working" role="status">
      <div class="wait-head">
        <Dot />
        <b class="wait-words">{words}</b>
        {about && <span class="wait-about">{about}</span>}
        <span class="spacer" />
        {long && <span class="wait-time">{elapsed(now - Math.min(since, job?.since ?? since))}</span>}
      </div>
      {long && <Bar share={J.filled(job)} />}
      {job && job.steps.length > 0 && <Steps lines={J.lines(job, now)} />}
      {children}
    </div>
  );
}

/** Over an agent's conversation while Weft opens its pane: what it waits for, the
 * time, a moving bar and the steps; amber, with what to do, when its agent
 * never took what Weft typed. */
export function PaneOpening({ agent }: { agent: Agent | undefined }) {
  const shown = agent?.opening && agent.running;
  const now = useNow(Boolean(shown));
  const o = agent ? opening(agent, now) : null;
  if (!o) return null;
  return (
    <div class={o.stuck ? 'pane-opening pane-opening--stuck' : 'pane-opening'} role="status">
      <div class="wait-head">
        {o.stuck ? <span class="pane-opening-mark" aria-hidden="true">■</span> : <Dot />}
        <span class="pane-opening-words">{o.words}</span>
        <span class="wait-time">{o.time}</span>
      </div>
      {o.help ? <p class="pane-opening-help">{o.help}</p> : <Moving />}
      <Steps lines={o.lines} />
    </div>
  );
}

/** A short wait beside what it is about: the dot and its words. */
export const Asking = ({ words }: { words: string }) => (
  <span class="wait-inline" role="status"><Dot />{words}</span>
);

/** The bar after a yes: the act working, in the bar's place, until the machine answers. */
export function WorkingBar() {
  const now = working.value;
  if (!now) return null;
  return (
    <div class="pending-bar working-bar" role="dialog" aria-label={now.words}>
      <WorkingLine words={now.words} about={now.about} since={now.since} job={J.byReq(now.req)} />
    </div>
  );
}

/** A folder with no Git, or no first commit, while Weft prepares it: the machine's job, its steps and the time. */
export function PreparingBar() {
  const job = J.preparing();
  // On a phone an agent's own view keeps its message row, which it stands over.
  if (here()?.name === 'agent' && !matchMedia('(min-width: 768px)').matches) return null;
  if (!job) return null;
  const title = fill('prepare.title', { project: job.project });
  return (
    <div class="pending-bar opening-bar preparing-bar" role="dialog" aria-label={title}>
      <WorkingLine words={title} about={w('prepare.for')} since={job.since} job={job} />
    </div>
  );
}

/** A settings page's one line: Saving… while a setting goes, else what the machine would not take, else empty. */
export function Saving() {
  // It floats over the page, so nothing under the person's finger moves as a save comes and goes.
  if (saving.value > 0) return <p class="settings-saving"><Asking words={w('wait.saving')} /></p>;
  return failed.value ? <p class="settings-saving ask-hint" role="alert">{failed.value}</p> : null;
}

/** The last failure, one amber line where the act was, until the person acts again. */
export function FailedLine() {
  return failed.value ? <p class="tree-said" role="alert">{failed.value}</p> : null;
}
