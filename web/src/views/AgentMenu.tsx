// What a person rarely needs for an agent: a new session of its app, the
// app's own review, and ending it. On a desktop it is its tab's right-click
// menu, with closing tabs; on a phone, the header's ⋯.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import * as m from '../machine';
import { swap } from '../nav';
import { does } from '../speak';
import { setDraft, talkOf } from '../talks';
import { during } from '../waits';
import { fill, w } from '../words';

/** The agent the person is asked about before it ends. */
const ending = signal<string | null>(null);

/** A press on a menu leaves the keys where they were. */
export const keepFocus = (e: MouseEvent) => e.preventDefault();

/** A menu goes on Esc, on a press outside `inside`, and when the window loses the keys. */
export function useMenu(open: boolean, inside: string, shut: () => void): void {
  useEffect(() => {
    if (!open) return;
    const press = (e: Event) => !(e.target as Element).closest?.(inside) && shut();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && shut();
    addEventListener('pointerdown', press);
    addEventListener('keydown', key);
    addEventListener('blur', shut);
    return () => (removeEventListener('pointerdown', press), removeEventListener('keydown', key), removeEventListener('blur', shut));
  }, [open]);
}

/** A new session starts at once, with nothing to confirm. */
async function another(machine: string, a: m.Agent): Promise<void> {
  const answer = await during({ words: fill('wait.starting', { harness: a.harness }), about: a.project }, () => m.request({ type: 'start', project: a.project, harness: a.harness }));
  if (answer?.type === 'ok' && answer.agent) swap({ name: 'agent', machine, agent: String(answer.agent) });
}

/** The app's own review, put in the message field for the person to finish and send. */
function review(agent: string, typed: string): void {
  const held = talkOf(agent).draft;
  setDraft(agent, `${typed} ${held}`);
  document.querySelector<HTMLTextAreaElement>('.message-input')?.focus();
}

export const Item = ({ act, children }: { act: () => void; children: ComponentChildren }) => <button type="button" role="menuitem" onMouseDown={keepFocus} onClick={act}>{children}</button>;

/** An agent's own items, `amid` between them; a judge, or an agent with no session of its own, has none. */
export function AgentItems({ machine, agent, shut, amid }: { machine: string; agent: string; shut: () => void; amid?: ComponentChildren }) {
  const a = m.agents.value.find((x) => x.agent === agent);
  const s = m.sessions.value[agent]?.session;
  if (!a || !s) return <>{amid}</>;
  const app = m.harnesses.value.find((h) => h.project === a.project && h.harness === a.harness);
  const runs = s.runs !== 'ended' && s.runs !== 'closed';
  const pick = (act: () => void) => () => (shut(), act());
  return (
    <>
      {app && <Item act={pick(() => void another(machine, a))}>{fill('tab.new_session', { harness: a.harness })}</Item>}
      {app?.review && s.runs === 'headless' && <Item act={pick(() => review(agent, app.review!))}>{fill('tab.review', { harness: app.title })}</Item>}
      {amid && <><hr />{amid}</>}
      {runs && <><hr /><Item act={pick(() => (ending.value = agent))}>{fill('tab.end', { harness: a.harness })}</Item></>}
    </>
  );
}

/** A phone's ⋯, at the right of an agent's header. */
export function AgentMore({ machine, agent }: { machine: string; agent: string }) {
  const [open, setOpen] = useState(false);
  useMenu(open, '.agent-more-at', () => setOpen(false));
  if (!m.sessions.value[agent]) return null;
  return (
    <div class="agent-more-at">
      <button class="agent-more" type="button" aria-label={w('menu')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>⋯</button>
      {open && <div class="layout-menu" role="menu"><AgentItems machine={machine} agent={agent} shut={() => setOpen(false)} /></div>}
    </div>
  );
}

/** Ending an agent asks first: its conversation stays, and Resume goes on with it. */
export function EndBar() {
  const agent = ending.value;
  const s = agent === null ? undefined : m.sessions.value[agent]?.session;
  const shut = () => (ending.value = null);
  useMenu(s !== undefined, '.end-bar', shut);
  if (!agent || !s) return null;
  const title = fill('desktop.end.title', { harness: s.harness });
  return (
    <div class="pending-bar pending-bar--warn end-bar" role="dialog" aria-label={title}>
      <div class="pending-head"><span class="pending-what">{title}</span></div>
      <p class="pending-why">{w('desktop.end.what')}</p>
      {s.turn === true && <p class="pending-why ask-hint">{w('desktop.end.works')}</p>}
      <div class="pending-acts">
        <span class="spacer" />
        <button class="tree-act" type="button" onClick={shut}>{w('act.close')}</button>
        <button class="tree-act tree-act--warn" type="button" onClick={() => (shut(), void does(agent, { verb: 'end' }))}>{w('desktop.end.yes')}</button>
      </div>
    </div>
  );
}
