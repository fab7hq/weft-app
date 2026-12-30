// The bell, at the header's right: grey with no notification; with how many,
// amber while one asks and blue when none does. A click opens Notifications:
// under the bell on a desktop, filling a phone. They are grouped by type, and
// a row goes to what it is about.
import { effect, signal, untracked } from '@preact/signals';
import { Fragment } from 'preact';
import type { Machine } from '../api';
import { useLayer } from '../layers';
import * as m from '../machine';
import { back, go, here, swap, type View } from '../nav';
import { type Notice, type State, noticesOf } from '../notices';
import { back as again } from '../talks';
import { capital } from '../weave';
import { w } from '../words';
import { Icon } from './Icon';
import { NotKnown } from './Note';

/** A tablet or a desktop: Notifications open under the bell. */
const WIDE = '(min-width: 768px)';

/** The desktop's Notifications are open. */
export const noticesOpen = signal(false);

/** An agent's session as the list names it. */
function sessionTitle(agent: string): string | null {
  for (const p of m.tree.value) {
    const row = p.agents.rows.find((r) => r.agent === agent);
    if (row) return row.title;
  }
  return null;
}

/** What an agent asks. A machine of an earlier Weft says it without the question. */
function asks(agent: string): string | null {
  const told = m.sessions.value[agent];
  return told?.question ?? (told?.asks_for ? capital(told.asks_for) : null);
}

/** The bell's list, now. */
export const notices = () => {
  const evals = Object.fromEntries(m.tree.value.map((p) => [p.project, p.ended_evals ?? []]));
  return noticesOf(m.agents.value, m.weaves.value, evals, m.away.value, sessionTitle, asks, Date.now());
};

/** The page gone to shows what a notification is about: it is seen. */
effect(() => {
  const v = here();
  if (v?.name !== 'eval' && v?.name !== 'team_work') return;
  untracked(() => m.putAway(notices().filter(({ about: a }) => (v.name === 'eval' ? a.is === 'eval' && a.eval === v.eval : a.is === 'work' && a.item === v.item))));
});

const BellIcon = () => (
  <svg class="bell-icon" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M4 11V7a4 4 0 0 1 8 0v4l1.2 1.5H2.8z" />
    <path d="M6.5 14a1.5 1.5 0 0 0 3 0" />
  </svg>
);

/** The bell: the desktop's opens Notifications under it, a phone's opens them as a page. */
export function Bell({ machine }: { machine: Machine }) {
  const all = notices();
  const n = all.length;
  const colour = n === 0 ? '' : all.some((x) => x.state === 'asks') ? ' bell--on' : ' bell--news';
  const open = noticesOpen.value;
  useLayer(open, 'menu', () => (noticesOpen.value = false), '.bell, .notices-pop');
  const click = () => {
    if (matchMedia(WIDE).matches) noticesOpen.value = !open;
    else go({ name: 'notices', machine: machine.id });
  };
  return (
    <div class="bell-at">
      <button class={`bell${colour}`} type="button" aria-label={n > 0 ? `${w('notice.title')} ${n}` : w('notice.title')} aria-expanded={open} onClick={click}>
        <BellIcon />
        {n > 0 && <span class="bell-n" aria-hidden="true">{n}</span>}
      </button>
      {open && <><div class="notices-dim" aria-hidden="true" /><Dropdown machine={machine.id} /></>}
    </div>
  );
}

/** Go to it: on a phone in the list's place, so Back goes where the bell was. What asks nothing is then gone. */
function openNotice(machine: string, n: Notice, wide: boolean): void {
  noticesOpen.value = false;
  if (n.state !== 'asks') m.putAway([n]);
  const a = n.about;
  const to: View = a.is === 'agent'
    ? { name: 'agent', machine, agent: a.agent }
    : a.is === 'eval' ? { name: 'eval', machine, project: a.project, eval: a.eval }
    : a.is === 'work' ? { name: 'team_work', machine, project: a.project, weave: a.weave, item: a.item }
    : a.coach ? { name: 'coach', machine, project: a.project, weave: a.weave }
    : { name: 'team', machine, project: a.project, weave: a.weave, at: a.id };
  const v = here();
  const same = a.is === 'team' && v?.name === 'team' && v.project === a.project && v.weave === a.weave;
  if (!wide || same) swap(to);
  else go(to);
  // Put away on this device, its request is shown again.
  if (a.is === 'agent') again(a.agent);
}

/** Every notification that asks nothing, put away. */
function Clear() {
  const over = notices().filter((n) => n.state !== 'asks');
  if (over.length === 0) return null;
  return <button class="notices-clear" type="button" onClick={() => m.putAway(over)}>{w('notice.clear')}</button>;
}

const SAID: Record<State, string> = { asks: 'notice.state.asks', done: 'notice.state.done', failed: 'notice.state.failed' };

function List({ machine, wide }: { machine: string; wide: boolean }) {
  const all = notices();
  if (all.length === 0) return <p class="notices-none">{w('notice.none')}</p>;
  return (
    <div class="notices-list">
      {all.map((n, i) => (
        <Fragment key={n.id}>
          {all[i - 1]?.type !== n.type && <h4 class="notice-type"><Icon name={n.type} />{w(`notice.type.${n.type}`)}</h4>}
          <button type="button" class="notice" onClick={() => openNotice(machine, n, wide)}>
            <span class="notice-text">
              <span class="notice-where">{n.where}</span>
              <span class="notice-title">{n.title}</span>
            </span>
            <span class="notice-aside">
              <span class="notice-when">{n.when}</span>
              <span class={`notice-state notice-state--${n.state}`}>{w(SAID[n.state])}</span>
            </span>
          </button>
        </Fragment>
      ))}
    </div>
  );
}

/** A desktop's Notifications, under the bell. */
function Dropdown({ machine }: { machine: string }) {
  return (
    <div class="notices-pop" role="dialog" aria-label={w('notice.title')}>
      <div class="notices-head"><h3>{w('notice.title')}</h3><Clear /></div>
      <List machine={machine} wide />
    </div>
  );
}

/** A phone's Notifications: the whole screen. */
export function NoticesPage({ machine }: { machine: Machine }) {
  return (
    <div class="app notices-page">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{w('web.back.tree')}</button>
        <h1 class="notices-title">{w('notice.title')}</h1>
        <Clear />
      </div>
      <NotKnown />
      <List machine={machine.id} wide={false} />
    </div>
  );
}
