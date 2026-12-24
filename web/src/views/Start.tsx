// Start an agent: from a project's +, the agent apps its machine has, the
// first that can start picked. One that cannot says why. Start opens the new
// agent.
import { saidHere } from '../refused';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { restsFor } from '../apps';
import type { Machine } from '../api';
import * as m from '../machine';
import { back, still, swap } from '../nav';
import { during, failed } from '../waits';
import { fill, w } from '../words';
import { useSupported } from './Apps';
import { Sign } from './Icon';
import { NotKnown } from './Note';

/** The agent apps a project can start, the one picked, and choosing another. */
export function usePick(project: string, first?: string): { starts: m.Start[]; pick: m.Start | undefined; rests: (harness: string) => string | null; choose: (harness: string) => void } {
  const starts = m.harnesses.value.filter((s) => s.project === project);
  const supported = useSupported();
  const rests = (h: string) => restsFor(supported, h);
  const [chosen, choose] = useState(first);
  const can = starts.filter((s) => !rests(s.harness));
  return { starts, pick: can.find((s) => s.harness === chosen) ?? can[0], rests, choose };
}

/** Those apps as a list: one that cannot start says why, and cannot be picked. */
export function PickApp({ machine, phone, label, of: { starts, pick, rests, choose } }: { machine: Machine; phone: boolean; label: string; of: ReturnType<typeof usePick> }) {
  if (starts.length === 0) return <p class="start-said" role="status">{fill('web.start.none', { machine: machine.name })}</p>;
  return (
    <>
      {phone && <div class="fab7-group settings-group start-pick">{w('web.start.pick_one')}</div>}
      <div class="start-list" role="radiogroup" aria-label={label}>
        {starts.map((s) => {
          const why = rests(s.harness);
          return (
            <button key={s.harness} type="button" role="radio" aria-checked={s === pick} disabled={!!why} class="start-option" onClick={() => choose(s.harness)}>
              <span class="start-radio" aria-hidden="true" />
              <span class="start-name">{s.harness}</span>
              <span class="start-aside">{why}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** The frame of a page that starts an agent: its title and a close sign, or the phone's bar; what it holds; its one button. */
export function StartFrame({ title, from, phone, can, start, children }: { title: string; from: string; phone: boolean; can: boolean; start: () => void; children: ComponentChildren }) {
  const why = saidHere(failed.value);
  const said = why && <p class="start-said ask-hint" role="alert">{why}</p>;
  const go = <button class="tree-act tree-act--go" type="button" disabled={!can} onClick={start}>{w('act.start')}</button>;
  if (phone) {
    return (
      <div class="app">
        <div class="appbar">
          <button class="back" type="button" onClick={back}>{`‹ ${from}`}</button>
          <h1>{title}</h1>
        </div>
        <NotKnown />
        <div class="start">{children}{said}</div>
        <div class="tree-bar"><div class="tree-acts">{go}</div></div>
      </div>
    );
  }
  return (
    <>
      <h2 class="start-head">{title}<span class="spacer" /><Sign icon="close" class="icon-act bare" label={w('act.close')} onClick={back} /></h2>
      <div class="start start--wide">{children}{said}</div>
      <div class="start-bar">{go}</div>
    </>
  );
}

/** Start in a project, the one whose + was pressed. */
export function StartPage({ machine, from, harness, project, wide }: { machine: Machine; from: string; harness?: string; project: string; wide: boolean }) {
  const of = usePick(project, harness);
  // Starting… in the bar's place until it runs, a second press doing nothing; why not stays here after.
  const start = async () => {
    if (!of.pick) return;
    const here = still();
    const answer = await during({ of: `start ${project} ${of.pick.harness}`, words: fill('wait.starting', { harness: of.pick.harness }), about: project }, () => m.request({ type: 'start', project, harness: of.pick!.harness }));
    if (answer?.type === 'ok' && answer.agent && here()) swap({ name: 'agent', machine: machine.id, agent: String(answer.agent) });
  };
  return (
    <StartFrame title={fill('web.start.in', { project })} from={from} phone={!wide} can={!!of.pick} start={() => void start()}>
      <p class="start-lede">{w('web.start.runs_on')}</p>
      <PickApp machine={machine} phone={!wide} label={w('start.title')} of={of} />
    </StartFrame>
  );
}
