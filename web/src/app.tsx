import { effect, signal, untracked } from '@preact/signals';
import * as api from './api';
import { type View, back, go, here, reset, under } from './nav';
import { fill, w } from './words';
import { inFront } from './front';
import * as machine from './machine';
import * as said from './said';
import * as store from './store';
import { AddMachine } from './views/AddMachine';
import { Agent } from './views/Agent';
import { EndBar } from './views/AgentMenu';
import { PendingBar } from './views/Asked';
import { EvalAsk } from './views/EvalAsk';
import { HistoryList } from './views/History';
import { pageOf } from './views/pages';
import { SealDialog } from './views/Seal';
import { UndoDialog } from './views/Undo';
import { FailedLine, PreparingBar, WorkingBar } from './views/Wait';
import { tapped } from './tapped';
import { Mark, TreePage } from './views/Tree';
import { Machines } from './views/Machines';
import { Settings } from './views/Settings';
import { Wide } from './views/Wide';
import { SignIn } from './views/SignIn';
import { FileSheet } from './views/FileSheet';
import { NoticesPage } from './views/Notices';
import { NotKnown } from './views/Note';

/** The Eval's reader being watched. */
let watched: string | null = null;
/** One that is done closes: back to the page it was opened from. */
effect(() => {
  const top = here();
  const agent = top?.name === 'agent' ? top.agent : null;
  const runs = said.judges.value.some((j) => j.agent === agent);
  if (runs) watched = agent;
  // While the machine is not heard, none of its agents are known to be gone.
  if (runs || !agent || agent !== watched || !machine.welcomed.value) return;
  watched = null;
  untracked(back);
});

/** What the app knows about who is here and their machines. */
type Account =
  | { state: 'loading' }
  | { state: 'offline' }
  | { state: 'signed_out' }
  | { state: 'signed_in'; login: string; machines: api.Machine[] };

export const account = signal<Account>({ state: 'loading' });

/** A tablet or a desktop: the tree beside the agent. */
const wideQuery = matchMedia('(min-width: 768px)');
const wide = signal(wideQuery.matches);
wideQuery.addEventListener('change', (e) => (wide.value = e.matches));
effect(() => void document.documentElement.classList.toggle('phone', !wide.value));

/** What a notification asked to open, until it is; one left before the app ran is read at its start. */
const wanted = signal<string | null>(null);
const reading = store.get<string>('open', 'open').then((a) => {
  wanted.value = a ?? null;
});
// Opened as soon as the machine lists it, over the tab this browser had in front.
effect(() => {
  const m = machine.current.value;
  if (!wanted.value || !m || !machine.welcomed.value || !openTapped(m.id, wanted.value)) return;
  wanted.value = null;
  void store.del('open', 'open');
});

/** Open what a tapped notification names: its agent, or the Eval that
 * finished. False until the machine lists it. */
function openTapped(machineId: string, tag: string): boolean {
  const t = tapped(tag);
  if (t.open === 'agent') {
    if (!said.agents.value.some((a) => a.agent === t.agent)) return false;
    untracked(() => go({ name: 'agent', machine: machineId, agent: t.agent }));
    return true;
  }
  if (!said.tree.value.some((p) => p.project === t.project)) return false;
  untracked(() => go({ name: 'eval', machine: machineId, project: t.project, eval: t.eval }));
  return true;
}

export async function lookWho(): Promise<void> {
  await reading;
  try {
    const me = await api.me();
    if (!me) {
      account.value = { state: 'signed_out' };
      reset({ name: 'signin' });
      return;
    }
    const machines = await api.machines();
    account.value = { state: 'signed_in', login: me.login, machines };
    machine.mine.value = machines;
    // Back online, on a view that still holds: the person stays where they were.
    const v = here();
    const holds = v && v.name !== 'signin' && v.name !== 'add' && (!('machine' in v) || machines.some((x) => x.id === v.machine));
    if (holds && machines.length > 0) return;
    if (machines.length === 0) reset({ name: 'add' });
    else if (machines.length === 1) reset({ name: 'tree', machine: machines[0].id });
    else reset({ name: 'machines' });
  } catch {
    // One that was read stays: the machine may well be reached without the service.
    if (account.value.state !== 'signed_in') account.value = { state: 'offline' };
  }
}

/** A machine left the account: it goes from the list, and from the screen if open. */
function removed(id: string): void {
  const a = account.value;
  if (a.state !== 'signed_in') return;
  const machines = a.machines.filter((m) => m.id !== id);
  account.value = { ...a, machines };
  machine.mine.value = machines;
  if (machine.current.value?.id === id) machine.close();
  if (machines.length === 0) reset({ name: 'add' });
}

/** A machine joined while the account had none: look again, and open it. */
const joined = () => void lookWho();

export function NoConnection() {
  return (
    <div class="app">
      <div class="page">
        <h2>{w('refused.unreached')}</h2>
        <p class="lede">{w('web.offline.why')}</p>
        <button class="start-button start-button--plain" type="button" onClick={() => void lookWho()}>{w('web.try_again')}</button>
      </div>
    </div>
  );
}

/** Allowing this device: the machine asks, and only it can answer. */
function Asking({ name }: { name: string }) {
  const where = wide.value ? 'browser' : 'phone';
  return (
    <div class="app">
      <div class="appbar">
        <Mark />
        <span class="spacer" />
        <span class="link-pill">{w('web.link.asking')}</span>
      </div>
      <div class="page allow">
        <h2>{w(`web.allow.${where}`)}</h2>
        <p class="lede">
          {fill('web.allow.go', { machine: name })}
        </p>
        <p class="allow-waits">{w(`web.allow.waits_${where}`)}</p>
      </div>
    </div>
  );
}

/** The refusals that need the person: a title naming the
 * machine, what to do, and the way on. */
const REFUSED: Record<string, { title: string; act: 'again' | 'reload' }> = {
  'web.refused.update': { title: 'web.refused.update_title', act: 'again' },
  'web.refused.reload': { title: 'web.refused.reload_title', act: 'reload' },
  'web.refused.signed_out': { title: 'web.refused.signed_out_title', act: 'again' },
};

/** Not allowed: why, and Your machines, the way on; or what
 * to do first, when it needs the person. */
function Refused({ name }: { name: string }) {
  const machines = () => {
    machine.close();
    go({ name: 'machines' });
  };
  const key = machine.refusal.value ?? 'web.refused.other';
  const needs = REFUSED[key];
  if (needs) {
    return (
      <div class="app">
        <div class="appbar">
          <Mark />
          <span class="spacer" />
          <span class="link-pill">{w('web.link.refused')}</span>
        </div>
        <div class="page allow">
          <h2>{fill(needs.title, { machine: name })}</h2>
          <p class="lede">{fill(key, { machine: name })}</p>
          <div class="refused-acts">
            {needs.act === 'reload' ? (
              <button class="start-button start-button--go" type="button" onClick={() => location.reload()}>{w('web.reload')}</button>
            ) : (
              <button class="start-button start-button--go" type="button" onClick={() => machine.again()}>{w('web.try_again')}</button>
            )}
            <button class="start-button" type="button" onClick={machines}>{w('web.machines.title')}</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div class="app">
      <div class="appbar">
        <Mark />
        <span class="spacer" />
        <span class="link-pill">{w('web.link.refused')}</span>
      </div>
      <div class="page allow">
        <h2>{w('web.refused.title')}</h2>
        <p class="lede">{w(machine.refusal.value ?? 'web.refused.other')}</p>
        <button class="start-button start-button--go start-button--wide" type="button" onClick={machines}>{w('web.machines.title')}</button>
      </div>
    </div>
  );
}

/** A phone shows one view at a time. */
function Phone({ machine: m, view }: { machine: api.Machine; view: View }) {
  switch (view.name) {
    case 'agent': return <Agent machine={m} agent={view.agent} />;
    case 'history': return <div class="app done-page"><NotKnown /><HistoryList machine={m} project={view.project} wide={false} /><FailedLine /></div>;
    default: return pageOf(view, m, false) ?? <TreePage machine={m} />;
  }
}

export function App() {
  const a = account.value;
  if (a.state === 'loading') return <div class="app loading" aria-busy="true"><Mark /></div>;
  if (a.state === 'offline') return <NoConnection />;
  // A file opens over the view it came from, which stays as it was under it.
  const top = here();
  const view = under();
  if (a.state === 'signed_out' || !view || view.name === 'signin') return <SignIn />;
  switch (view.name) {
    case 'add':
      return <AddMachine login={a.login} wide={wide.value} onJoined={joined} />;
    case 'machines':
      return <Machines list={a.machines} wide={wide.value} onRemoved={removed} />;
    case 'settings': {
      // The machine named, else the open one; Settings for none holds this device and the account.
      const m = a.machines.find((x) => x.id === (view.machine ?? machine.current.value?.id)) ?? null;
      if (m) machine.open(m);
      return <Settings login={a.login} wide={wide.value} machine={m} section={view.section} />;
    }
    case 'notices': {
      const m = a.machines.find((x) => x.id === view.machine);
      if (!m) return <Machines list={a.machines} wide={wide.value} onRemoved={removed} />;
      machine.open(m);
      return <NoticesPage machine={m} />;
    }
    default: {
      const m = a.machines.find((x) => x.id === view.machine);
      if (!m) return <Machines list={a.machines} wide={wide.value} onRemoved={removed} />;
      machine.open(m);
      if (machine.link.value === 'asking') return <Asking name={m.name} />;
      if (machine.link.value === 'refused') return <Refused name={m.name} />;
      return (
        <>
          {wide.value ? <Wide login={a.login} machine={m} view={view} /> : <Phone machine={m} view={view} />}
          <EvalAsk wide={wide.value} />
          <PendingBar />
          <EndBar />
          <PreparingBar />
          <WorkingBar />
          <SealDialog wide={wide.value} />
          <UndoDialog />
          {top?.name === 'file' && top.machine === m.id && <FileSheet key={`${JSON.stringify(top.of)} ${top.ref.path}`} of={top.of} fileRef={top.ref} />}
        </>
      );
    }
  }
}

// A notification tapped while the app is open (the service worker says which).
navigator.serviceWorker?.addEventListener('message', (e) => {
  const msg = e.data as { type?: string; agent?: string };
  if (msg.type === 'open' && msg.agent) wanted.value = msg.agent;
});

void lookWho();
addEventListener('online', () => void lookWho());
addEventListener(api.SIGNED_OUT, () => void lookWho());
// The agent the person has in front is no news to them.
effect(() => {
  const v = here();
  inFront(v?.name === 'agent' ? v.agent : null);
});
