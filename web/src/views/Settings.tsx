// Settings, grouped by what the person wants to do: the open
// machine's General, Eval and Agent apps, then the account and its
// detail. A desktop lists the sections beside the one shown; a phone lists
// them, each opening its page. While projects' own settings stop, what that
// changes stands under Eval's until the person proceeds. And the desktop's ☰
// menu: the machines, Settings… and Sign out.
import { useEffect, useState } from 'preact/hooks';
import * as api from '../api';
import { appsNeeding } from '../apps';
import { Confirm, type Cost } from './Confirm';
import * as m from '../machine';
import { back, go, reset, swap, type Section } from '../nav';
import { ENTRIES, HOW_HARD, type HowHard, KEYS, ROLES, howHard, judgesIn, machineName, machineSwitch, offersOf } from '../settings';
import { type Appearance, appearance, setAppearance } from '../theme';
import { fill, w } from '../words';
import { Mark } from './Tree';
import * as push from '../push';
import * as store from '../store';
import { forget } from '../talks';
import { KeepSessions, MachineName, RoleRow, Row, useSettings } from './MachineSettings';
import { AppsSection, useSupported } from './Apps';
import { EvalNever, Head } from './Never';
import { Unsaved } from './Unsaved';
import { Coming, NotSaved } from './Wait';

/** Notifications from the open machine on this device: on or off, and why not when they cannot be. */
function usePush(): [on: boolean, said: string | null, toggle: () => Promise<void>] {
  const machine = m.current.value;
  const [on, setOn] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    if (machine) void store.get<store.Kept>('macs', machine.id).then((k) => setOn(Boolean(k?.push)));
  }, [machine?.id]);
  const toggle = async () => {
    if (!machine) return;
    setSaid(null);
    if (on) {
      await push.turnOff(machine.id);
      return setOn(false);
    }
    const why = await push.turnOn(machine.id);
    if (why) setSaid(why);
    else setOn(true);
  };
  return [on, said, toggle];
}

/** The switch the cards draw, kept a checkbox for whoever reads the page. */
function Switch({ id, on, toggle }: { id: string; on: boolean; toggle: () => void }) {
  return (
    <span class="switch">
      <input id={id} type="checkbox" checked={on} onChange={toggle} class="switch-input" />
      <span class="switch-track" aria-hidden="true">
        <span class="switch-knob" />
      </span>
    </span>
  );
}

/** Why notifications did not turn on. */
function PushSaid({ said }: { said: string | null }) {
  if (!said) return null;
  return said === 'web.push.home_screen' ? (
    <div role="status" class="push-said push-said--home">
      <strong>{w('web.push.home_screen')}</strong>
      <span>{w('web.push.home_screen_how')}</span>
    </div>
  ) : (
    <p class="push-said" role="status">{w(said)}</p>
  );
}

/** The account's machines in ☰: the open one says so; another opens its tree. */
function MachineRows({ then }: { then: () => void }) {
  const open = m.current.value;
  return (
    <>
      {m.mine.value.map((x) => {
        const here = x.id === open?.id && m.link.value === 'connected';
        return (
          <button key={x.id} class={`menu-row menu-machine${here ? ' menu-machine--here' : ''}`} type="button" onClick={() => (then(), here || reset({ name: 'tree', machine: x.id }))}>
            <span class={here ? 'set-dot set-dot--on' : 'set-dot'} aria-hidden="true">●</span>
            <span class="settings-text">{x.name}</span>
            {here ? <span class="settings-connected">{w('web.settings.connected')}</span> : <span class="eval-more">›</span>}
          </button>
        );
      })}
    </>
  );
}

type Leave = 'out' | 'everywhere' | 'forget' | 'delete';

/** What each way of leaving asks first, and what it costs. */
const ASKS: Record<Leave, [ask: string, what: string, cost: Cost]> = {
  out: ['web.settings.sign_out_ask', 'web.settings.sign_out_what', 'go'],
  everywhere: ['web.settings.everywhere_ask', 'web.settings.everywhere_what', 'go'],
  forget: ['web.settings.forget_ask', 'web.settings.forget_what', 'warn'],
  delete: ['web.settings.delete_ask', 'web.settings.delete_what', 'danger'],
};

/** The confirmation for one way of leaving; Proceed leaves. */
function Leaving({ how, login, onClose }: { how: Leave; login: string; onClose: () => void }) {
  const [ask, what, cost] = ASKS[how];
  return <Confirm question={w(ask)} what={fill(what, { login })} cost={cost} onProceed={() => leave(how)} onClose={onClose} />;
}

/** Leave: sign out here or everywhere, forget this device, delete the account. */
async function leave(how: Leave) {
  if (how === 'forget') {
    // This browser drops its name, its tokens and its notifications; the
    // next time it opens a machine, the machine asks again.
    m.send({ type: 'push', subscription: null });
    // Safari in a tab has no pushManager: there is nothing to drop, and forgetting goes on.
    await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription().then((s) => s?.unsubscribe()).catch(() => {});
    await store.clear('macs');
    await store.clear('devices');
    forget();
    m.close();
    return location.assign('/');
  }
  if (how === 'delete') await api.deleteAccount();
  else await api.signOut(how === 'everywhere');
  forget();
  m.close();
  location.assign('/');
}

/** What ☰ opens on a desktop, dropping down from it: the machines,
 * Settings… and Sign out. A click outside, or Esc, closes it. */
export function Menu({ onClose, onSignOut }: { onClose: () => void; onSignOut: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div class="menu-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="menu-pop" role="menu" aria-label="Weft">
        <div class="menu-part menu-part--machines">
          <div class="fab7-group settings-group">{w('web.settings.machines')}</div>
          <MachineRows then={onClose} />
        </div>
        <div class="menu-part menu-part--acts">
          <button class="menu-row" type="button" onClick={() => (onClose(), go({ name: 'settings', machine: m.current.value?.id }))}>{w('web.menu.settings')}</button>
          <button class="menu-row" type="button" onClick={() => (onClose(), onSignOut())}>{w('web.settings.sign_out')}</button>
        </div>
      </div>
    </div>
  );
}

/** ☰ at the top right of a desktop's tree: it opens the menu. */
export function MenuButton({ login }: { login: string }) {
  const [open, setOpen] = useState(false);
  const [out, setOut] = useState(false);
  return (
    <>
      <button class="menu" type="button" aria-label={w('menu')} aria-expanded={open} onClick={() => setOpen(!open)}>☰</button>
      {open && <Menu onClose={() => setOpen(false)} onSignOut={() => setOut(true)} />}
      {out && <Leaving how="out" login={login} onClose={() => setOut(false)} />}
    </>
  );
}

/** The sections of the open machine, in their order, and their names. */
const SECTIONS: [Section, string][] = [
  ['general', 'settings.general'],
  ['eval', 'settings.eval'],
  ['apps', 'settings.apps'],
];

/** Which machine Settings is for: the account's machines, the open one picked. */
function MachinePicker({ machine, section }: { machine: api.Machine | null; section?: Section }) {
  const connected = machine && m.link.value === 'connected';
  if (m.mine.value.length === 0) return null;
  return (
    <label class="set-machine">
      <span class={connected ? 'set-dot set-dot--on' : 'set-dot'} aria-hidden="true">●</span>
      <select class="set-machine-select" aria-label={w('web.settings.machines')} value={machine?.id ?? ''}
        onChange={(e) => swap({ name: 'settings', machine: (e.target as HTMLSelectElement).value, section })}>
        {!machine && <option value="">—</option>}
        {m.mine.value.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
      {connected && <span class="settings-connected set-machine-said">{w('settings.connected')}</span>}
      <span class="set-machine-chev" aria-hidden="true">▾</span>
    </label>
  );
}

/** What a switch's change that may not be saved says. */
const SwitchUnsaved = ({ which, on }: { which: 'login' | 'notify'; on: boolean }) => (
  <Unsaved of={KEYS[which]} asked={(v) => w(v ? 'settings.on' : 'settings.off')} was={w(on ? 'settings.on' : 'settings.off')} />
);

/** Start Weft at login: the machine's switch. */
function LoginRow() {
  const on = machineSwitch(m.settings.value, 'login');
  return (
    <label for="machine-login" class="settings-row">
      <span class="settings-text">
        <span>{w('settings.login')}</span>
        <span class="settings-sub">{w('settings.login_what')}</span>
        <SwitchUnsaved which="login" on={on} />
      </span>
      <Switch id="machine-login" on={on} toggle={() => void m.setSetting(KEYS.login, !on)} />
    </label>
  );
}

/** Notify me: the machine tells you when an agent waits, here too. On, it
 * turns the machine's notifications on and subscribes this device; why this
 * device cannot be told shows under it. Off, it turns both off. */
function NotifyRow() {
  const told = machineSwitch(m.settings.value, 'notify');
  const [here, said, toggle] = usePush();
  const on = told && here;
  const flip = async () => {
    if (told !== !on) await m.setSetting(KEYS.notify, !on);
    if (here === on) await toggle();
  };
  return (
    <>
      <label for="machine-notify" class="settings-row">
        <span class="settings-text">
          <span>{w('settings.notify')}</span>
          <span class="settings-sub">{w('settings.notify_what')}</span>
          <SwitchUnsaved which="notify" on={told} />
        </span>
        <Switch id="machine-notify" on={on} toggle={() => void flip()} />
      </label>
      <PushSaid said={said} />
    </>
  );
}

const APPEARANCES: [Appearance, string][] = [
  ['system', 'settings.appearance.system'],
  ['light', 'settings.appearance.light'],
  ['dark', 'settings.appearance.dark'],
];

/** Appearance: System, Light or Dark, stored on this device only. */
function AppearanceRow() {
  const current = appearance.value;
  return (
    <div class="settings-row settings-row--setting">
      <span class="settings-text">
        <span>{w('settings.appearance')}</span>
        <span class="settings-sub">{w('settings.appearance_what')}</span>
      </span>
      <span class="set-theme" role="radiogroup" aria-label={w('settings.appearance')}>
        {APPEARANCES.map(([choice, key]) => (
          <button
            key={choice}
            type="button"
            role="radio"
            aria-checked={current === choice}
            class="set-theme-opt"
            onClick={() => setAppearance(choice)}
          >
            {w(key)}
          </button>
        ))}
      </span>
    </div>
  );
}

/** General: the machine's name, Start Weft at login, Notify me and how long
 * finished sessions stay. */
function General({ machine }: { machine: api.Machine }) {
  return (
    <>
      <MachineName listed={machine.name} />
      <LoginRow />
      <NotifyRow />
      <KeepSessions />
    </>
  );
}

const CARE: [Exclude<HowHard, 'custom'>, string, string][] = [
  ['quick', 'desktop.settings.quick', 'settings.eval.quick_what'],
  ['balanced', 'desktop.settings.balanced', 'settings.eval.balanced_what'],
  ['thorough', 'desktop.settings.thorough', 'settings.eval.thorough_what'],
];

/** How carefully Eval reads: Quick, Balanced or Thorough for every reader, or
 * Custom once a reader is set on its own. */
function Care() {
  const hard = howHard(m.settings.value?.machine);
  // One that did not go is not followed by the rest.
  const choose = async (h: Exclude<HowHard, 'custom'>) => {
    for (const [role] of ROLES) if (await m.setSetting(['eval', 'debate', role, 'effort'], HOW_HARD[h])) return;
  };
  return (
    <div class="set-care" role="radiogroup" aria-label={w('settings.eval.care')}>
      {CARE.map(([h, word, what]) => (
        <button key={h} type="button" role="radio" aria-checked={hard === h} class={hard === h ? 'set-care-opt set-care-opt--on' : 'set-care-opt'} onClick={() => void choose(h)}>
          <span class="set-care-name">{w(word)}</span>
          <span class="set-care-what">{w(what)}</span>
        </button>
      ))}
      {hard === 'custom' && (
        <span class="set-care-opt set-care-opt--on" role="radio" aria-checked>
          <span class="set-care-name">{w('desktop.settings.custom')}</span>
          <span class="set-care-what">{w('settings.eval.custom_what')}</span>
        </span>
      )}
    </div>
  );
}

/** Eval: which agent app reads, how carefully, each reader's own model and
 * effort once opened, and what it never does. */
function EvalSection() {
  const s = m.settings.value?.machine;
  const supported = useSupported();
  const harness = judgesIn(s);
  const judge = supported?.find((h) => h.harness === harness)?.eval ?? undefined;
  const offers = offersOf(m.settings.value, harness);
  const [each, setEach] = useState(false);
  return (
    <>
      <Row e={ENTRIES[0]} s={s} named={['settings.eval.read_by', 'settings.eval.read_by_what']} />
      <Head label={w('settings.eval.care')} />
      <Care />
      {/* The work's own app is another for each work: it reads as it starts. */}
      {harness && (
        <button class="settings-row set-each" type="button" aria-expanded={each} onClick={() => setEach(!each)}>
          <span class="settings-text">{w('settings.eval.each')}</span>
          <span class="settings-sub" aria-hidden="true">{each ? '▾' : '▸'}</span>
        </button>
      )}
      {harness && each && ROLES.map(([role, , word]) => <RoleRow key={role} role={role} word={word} s={s} on={{ judge, offers }} />)}
      <EvalNever />
    </>
  );
}

/** What changes for each project whose own settings stop, as the machine says
 * it: nothing is taken out before Proceed. */
function WhatStops({ rows, named }: { rows: { name: string; said: string }[]; named: string }) {
  return (
    <div class="pending-bar what-stops" role="dialog" aria-label={w('settings.review.title')}>
      <div class="pending-head">
        <span class="pending-what">{w('settings.review.title')}</span>
        <span class="pending-into">{fill('settings.review.every', { machine: named })}</span>
      </div>
      <div class="moves">
        {rows.map((r, i) => <div key={i} class="move"><span>{r.name}</span><span>{r.said}</span></div>)}
      </div>
      <div class="pending-acts">
        <span class="pending-why">{w('settings.review.why')}</span>
        <span class="spacer" />
        <button class="tree-act" type="button" onClick={back}>{w('act.close')}</button>
        <button class="tree-act tree-act--go" type="button" disabled={m.link.value !== 'connected'} onClick={() => void m.retireProjects()}>{w('act.proceed')}</button>
      </div>
    </div>
  );
}

/** One way of leaving, as a row: it asks first. */
function LeaveRow({ how, word, cost = '', ask }: { how: Leave; word: string; cost?: string; ask: (how: Leave) => void }) {
  return <button class={`settings-row settings-leave ${cost}`} type="button" onClick={() => ask(how)}>{w(word)}</button>;
}

/** Account: its detail, then signing out and forgetting this device. */
function Account({ login }: { login: string }) {
  const [asking, setAsking] = useState<Leave | null>(null);
  return (
    <>
      <span class="set-gap" aria-hidden="true" />
      <button class="settings-row set-detail" type="button" onClick={() => go({ name: 'settings', machine: m.current.value?.id, section: 'detail' })}>
        <span class="set-avatar" aria-hidden="true">{login.slice(0, 1)}</span>
        <span class="settings-text">
          <span>{w('web.settings.detail')}</span>
          <span class="settings-sub">{fill('web.settings.detail_what', { login })}</span>
        </span>
        <span class="eval-more" aria-hidden="true">›</span>
      </button>
      <LeaveRow how="out" word="web.settings.sign_out" ask={setAsking} />
      <LeaveRow how="forget" word="web.settings.forget" cost="leave--warn" ask={setAsking} />
      {asking && <Leaving how={asking} login={login} onClose={() => setAsking(null)} />}
    </>
  );
}

/** Account detail: who you are, this device and your machines, then
 * signing out everywhere, deleting the account, and Privacy. */
function Detail({ login }: { login: string }) {
  const [asking, setAsking] = useState<Leave | null>(null);
  const [device, setDevice] = useState('');
  useEffect(() => void store.device().then((d) => setDevice(d.name)), []);
  const said = (word: string, value: string) => (
    <div class="settings-row set-kv">
      <span class="settings-text">{w(word)}</span>
      <span class="set-said">{value}</span>
    </div>
  );
  return (
    <>
      <span class="set-gap" aria-hidden="true" />
      {said('web.settings.signed_in_as', login)}
      {said('web.settings.with', w('web.settings.github'))}
      {said('web.settings.this_device', device)}
      {said('web.settings.yours', m.mine.value.map((x) => x.name).join(', '))}
      <div class="fab7-group settings-group">{w('web.settings.leave')}</div>
      <LeaveRow how="everywhere" word="web.settings.sign_out_everywhere" ask={setAsking} />
      <LeaveRow how="delete" word="web.settings.delete" cost="leave--danger" ask={setAsking} />
      {asking && <Leaving how={asking} login={login} onClose={() => setAsking(null)} />}
      <a class="set-privacy" href="/privacy">{w('web.settings.privacy')}</a>
    </>
  );
}

/** One section's page: what the machine has said, else that it is coming. */
function Shown({ section, login, machine }: { section: Section; login: string; machine: api.Machine | null }) {
  const s = useSettings();
  if (section === 'you') return <Account login={login} />;
  if (section === 'detail') return <Detail login={login} />;
  if (!machine) return null;
  const off = m.link.value !== 'connected';
  return (
    <>
      {section === 'general' && <AppearanceRow />}
      {off && <p class="set-save set-save--no set-offline" role="alert"><span aria-hidden="true">■</span><span>{fill('settings.offline', { machine: machineName(s, machine.name) })}</span></p>}
      <fieldset class="set-fields" disabled={off}>
        {section === 'apps' ? <AppsSection /> : !s ? !off && <Coming /> : section === 'general' ? <General machine={machine} /> : <EvalSection />}
      </fieldset>
    </>
  );
}

/** Agent apps' mark in a desktop's list: how many need the person. */
function AppsMark() {
  const { n } = appsNeeding(useSupported());
  return n > 0 ? <span class="set-needs">{`■ ${n}`}</span> : null;
}

/** A phone's list: each section with what it holds now, then the account. */
function PhoneList({ login, machine }: { login: string; machine: api.Machine | null }) {
  const open = (section: Section) => go({ name: 'settings', machine: machine?.id, section });
  return (
    <>
      <MachinePicker machine={machine} />
      {machine && <Summaries open={open} />}
      <div class="fab7-group settings-group">{w('word.you')}</div>
      <ListRow word={w('settings.account')} said={login} onClick={() => open('you')} />
    </>
  );
}

function ListRow({ word, said, warn = false, onClick }: { word: string; said?: string; warn?: boolean; onClick: () => void }) {
  return (
    <button class="settings-row set-list-row" type="button" onClick={onClick}>
      <span class="settings-text">{word}</span>
      {said && <span class={warn ? 'set-said set-said--warn' : 'set-said'}>{warn ? `■ ${said}` : said}</span>}
      <span class="eval-more" aria-hidden="true">›</span>
    </button>
  );
}

/** The phone's list rows for a machine: each with its summary. */
function Summaries({ open }: { open: (s: Section) => void }) {
  const s = useSettings();
  const supported = useSupported();
  const hard = howHard(s?.machine);
  const apps = appsNeeding(supported);
  return (
    <>
      <ListRow word={w('settings.general')} onClick={() => open('general')} />
      <ListRow word={w('settings.eval')} said={s ? w(`desktop.settings.${hard}`) : ''} onClick={() => open('eval')} />
      <ListRow word={w('settings.apps')} said={apps.said} warn={apps.n > 0} onClick={() => open('apps')} />
    </>
  );
}

/** Settings: a desktop's list beside the section shown; a phone's list, or one section's page. */
export function Settings({ login, wide, machine, section }: { login: string; wide: boolean; machine: api.Machine | null; section?: Section }) {
  const said = useSettings();
  // One thing at a time: what stops, over Eval's settings alone.
  const stops = machine && said?.retired?.length ? said.what_stops ?? [] : null;
  const at: Section | undefined = stops ? 'eval' : section ?? (wide ? (machine ? 'general' : 'you') : undefined);
  const title = (sec: Section) => w(sec === 'you' ? 'settings.account' : sec === 'detail' ? 'web.settings.detail' : SECTIONS.find(([x]) => x === sec)?.[1] ?? '');
  // Account detail opens from Account, and goes back to it.
  const up = at === 'detail' ? w('settings.account') : w('web.settings.title');
  const foot = stops && <WhatStops rows={stops} named={machineName(said, machine!.name)} />;
  if (!wide) {
    const page = at && !stops;
    return (
      <div class="app">
        <div class="appbar">
          <button class="back" type="button" onClick={back}>{`‹ ${page ? up : w('web.settings.back')}`}</button>
          <h1>{page ? title(at) : w('web.settings.title')}</h1>
          <span class="spacer" />
        </div>
        <div class={`settings settings--machine${at ? '' : ' set-list'}`}>
          <NotSaved />
          {at ? <Shown section={at} login={login} machine={machine} /> : <PhoneList login={login} machine={machine} />}
        </div>
        {foot}
      </div>
    );
  }
  const shown = at === 'detail' ? 'you' : at;
  const item = (sec: Section, word: string) => (
    <button key={sec} type="button" class={`set-item${sec === shown ? ' set-item--on' : ''}`} aria-current={sec === shown ? 'page' : undefined}
      onClick={() => swap({ name: 'settings', machine: machine?.id, section: sec })}>
      <span>{w(word)}</span>
      {sec === 'apps' && machine && <AppsMark />}
    </button>
  );
  return (
    <div class="app">
      <div class="appbar">
        <Mark />
        <span class="spacer" />
        <button class="back" type="button" onClick={back}>{`‹ ${w('web.settings.back')}`}</button>
      </div>
      <div class="set-wrap">
        {!stops && (
          <nav class="set-nav" aria-label={w('web.settings.title')}>
            <h1 class="settings-title">{w('web.settings.title')}</h1>
            <MachinePicker machine={machine} section={at} />
            {machine && SECTIONS.map(([sec, word]) => item(sec, word))}
            <div class="fab7-group settings-group">{w('word.you')}</div>
            {item('you', 'settings.account')}
          </nav>
        )}
        <div class="settings settings--machine set-col">
          {at === 'detail' && <button class="set-up" type="button" onClick={back}>{`‹ ${up}`}</button>}
          <h2 class="set-title">{at && title(at)}</h2>
          <NotSaved />
          {at && <Shown section={at} login={login} machine={machine} />}
        </div>
      </div>
      {foot}
    </div>
  );
}
