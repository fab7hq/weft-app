import { signal } from '@preact/signals';
import * as api from './api';
import { go, here, reset, under } from './nav';
import { fill, w } from './words';
import * as machine from './machine';
import * as store from './store';
import { AddMachine } from './views/AddMachine';
import { Agent } from './views/Agent';
import { PendingBar } from './views/Asked';
import { AskSheet } from './views/Ask';
import { SealDialog } from './views/Seal';
import { UndoDialog } from './views/Undo';
import { OpeningBar, PreparingBar, WorkingBar } from './views/Wait';
import { sealWork } from './views/Bar';
import { tapped } from './tapped';
import { Details, RoundDetails, SealDetails, UnitDetails } from './views/Details';
import { SessionDetails } from './views/Session';
import { EvalView } from './views/EvalView';
import { Mark, TreePage } from './views/Tree';
import { StartPage } from './views/Start';
import { Machines } from './views/Machines';
import { ProjectSettings } from './views/MachineSettings';
import { Settings } from './views/Settings';
import { Wide } from './views/Wide';
import { SignIn } from './views/SignIn';
import { FileSheet } from './views/FileSheet';
import { TeamScreen, TeamSettings } from './views/Weave';
import { NoticesPage } from './views/Notices';
import { NewTeamScreen } from './views/NewTeam';
import { CoachScreen } from './views/Coach';
import { ReviewScreen } from './views/Review';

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

/** The agent a notification asked to open (web-app.md §8), read once at start. */
let wanted: string | null = null;
const reading = store.get<string>('open', 'open').then((a) => {
  wanted = a ?? null;
});

/** Open the agent a notification asked for, once the machine lists it. */
function openWanted(machineId: string): void {
  if (!wanted || !openTapped(machineId, wanted)) return;
  wanted = null;
  void store.del('open', 'open');
}

/** Open what a tapped notification names: its agent, the Seal dialog of
 * work ready to seal, or the Eval that needs the person. False until the
 * machine lists it. */
function openTapped(machineId: string, tag: string): boolean {
  const t = tapped(tag);
  if (t.open === 'agent') {
    if (!machine.agents.value.some((a) => a.agent === t.agent)) return false;
    go({ name: 'agent', machine: machineId, agent: t.agent });
    return true;
  }
  const p = machine.tree.value.find((x) => x.work.units.some((u) => u.unit === t.unit));
  const row = p?.work.units.find((u) => u.unit === t.unit);
  if (!p || !row) return false;
  if (t.open === 'seal') void sealWork(p.project, t.unit, row.seal);
  else go({ name: 'eval', machine: machineId, project: p.project, eval: t.eval });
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
    account.value = { state: 'offline' };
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
        <h2>No connection</h2>
        <p class="lede">Weft needs the network to reach your machines. It will try again when you are back online.</p>
        <button class="start-button start-button--plain" type="button" onClick={() => void lookWho()}>{w('web.try_again')}</button>
      </div>
    </div>
  );
}

/** Allowing this device (M8.1, D8.1): the machine asks, and only it can answer. */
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

/** The refusals that need the person (M13.2–M13.4): a title naming the
 * machine, what to do, and the way on. */
const NEEDS_YOU: Record<string, { title: string; act: 'again' | 'reload' }> = {
  'web.refused.update': { title: 'web.refused.update_title', act: 'again' },
  'web.refused.reload': { title: 'web.refused.reload_title', act: 'reload' },
  'web.refused.signed_out': { title: 'web.refused.signed_out_title', act: 'again' },
};

/** Not allowed (M8.2–M8.4, D8.2): why, and Your machines, the way on; or what
 * to do first, when it needs the person (M13.2–M13.4). */
function Refused({ name }: { name: string }) {
  const machines = () => {
    machine.close();
    go({ name: 'machines' });
  };
  const key = machine.refusal.value ?? 'web.refused.other';
  const needs = NEEDS_YOU[key];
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
    case 'tree':
    case 'agent':
    case 'work':
    case 'detail':
    case 'round':
    case 'seal':
    case 'session':
    case 'eval':
    case 'start':
    case 'team':
    case 'coach':
    case 'review':
    case 'new_team': {
      const m = a.machines.find((x) => x.id === view.machine);
      if (!m) return <Machines list={a.machines} wide={wide.value} onRemoved={removed} />;
      machine.open(m);
      if (machine.link.value === 'asking') return <Asking name={m.name} />;
      if (machine.link.value === 'refused') return <Refused name={m.name} />;
      if (view.name === 'tree') queueMicrotask(() => openWanted(m.id));
      const shown =
        wide.value ? <Wide login={a.login} machine={m} agent={view.name === 'agent' ? view.agent : null} starting={view.name === 'start' ? view.harness ?? '' : null} view={view} />
        : view.name === 'eval' ? <EvalView key={view.eval} machine={m} project={view.project} eval={view.eval} at={view.at} />
        : view.name === 'work' ? <UnitDetails key={view.unit} machine={m} project={view.project} unit={view.unit} />
        : view.name === 'detail' ? <Details key={view.unit} machine={m} project={view.project} unit={view.unit} />
        : view.name === 'round' ? <RoundDetails key={view.eval} machine={m} project={view.project} eval={view.eval} />
        : view.name === 'seal' ? <SealDetails key={view.seal} machine={m} project={view.project} seal={view.seal} />
        : view.name === 'session' ? <SessionDetails key={view.session} machine={m} project={view.project} session={view.session} />
        : view.name === 'start' ? <StartPage machine={m} from={view.from} harness={view.harness} project={view.project} />
        : view.name === 'agent' ? <Agent machine={m} agent={view.agent} />
        : view.name === 'team' ? <TeamScreen key={`${view.project} ${view.weave}`} machine={m} project={view.project} weave={view.weave} at={view.at} wide={false} />
        : view.name === 'new_team' ? <NewTeamScreen key={`${view.project} ${view.weave ?? ''}`} machine={m} project={view.project} weave={view.weave} wide={false} />
        : view.name === 'coach' ? <CoachScreen key={`${view.project} ${view.weave}`} machine={m} project={view.project} weave={view.weave} wide={false} />
        : view.name === 'review' ? <ReviewScreen key={`${view.project} ${view.weave}`} machine={m} project={view.project} weave={view.weave} unit={view.unit} wide={false} />
        : <TreePage machine={m} />;
      return (
        <>
          {shown}
          <AskSheet />
          <PendingBar />
          <OpeningBar />
          <PreparingBar />
          <WorkingBar />
          <SealDialog />
          <UndoDialog />
          {top?.name === 'file' && top.machine === m.id && <FileSheet key={`${top.agent} ${top.ref.path}`} agent={top.agent} fileRef={top.ref} />}
        </>
      );
    }
    case 'settings': {
      // The machine named, else the open one; Settings for none holds this device and the account.
      const m = a.machines.find((x) => x.id === (view.machine ?? machine.current.value?.id)) ?? null;
      if (m) machine.open(m);
      return <Settings login={a.login} wide={wide.value} machine={m} section={view.section} practice={view.practice} />;
    }
    case 'project': {
      const m = a.machines.find((x) => x.id === view.machine);
      if (!m) return <Machines list={a.machines} wide={wide.value} onRemoved={removed} />;
      machine.open(m);
      return <ProjectSettings machine={m} project={view.project} wide={wide.value} />;
    }
    case 'team_settings': {
      const m = a.machines.find((x) => x.id === view.machine);
      if (!m) return <Machines list={a.machines} wide={wide.value} onRemoved={removed} />;
      machine.open(m);
      return <TeamSettings key={`${view.project} ${view.weave}`} machine={m} project={view.project} weave={view.weave} wide={wide.value} />;
    }
    case 'notices': {
      const m = a.machines.find((x) => x.id === view.machine);
      if (!m) return <Machines list={a.machines} wide={wide.value} onRemoved={removed} />;
      machine.open(m);
      return <NoticesPage machine={m} />;
    }
    default:
      return <div class="app" />;
  }
}

// A notification tapped while the app is open (the service worker says which).
navigator.serviceWorker?.addEventListener('message', (e) => {
  const msg = e.data as { type?: string; agent?: string };
  const m = machine.current.value;
  if (msg.type !== 'open' || !msg.agent || !m) return;
  void store.del('open', 'open');
  if (!openTapped(m.id, msg.agent)) wanted = msg.agent;
});

void lookWho();
addEventListener('online', () => void lookWho());
