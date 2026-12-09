// The bell, at the header's right: grey while nothing is unread, amber with how
// many while anything is. A click opens Notifications: under the bell on a
// desktop, filling a phone as Settings do. A row marks it read and goes to
// it: an agent to its pane, a team's notice to its team, at the notice, or
// its coach's to the coach's screen.
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { back, go, here, swap, type View } from '../nav';
import { type Notice, noticesOf } from '../notices';
import { w } from '../words';
import { selectAgent } from './Tree';
import { itemTitle } from './Weave';

/** A tablet or a desktop: Notifications open under the bell. */
const WIDE = '(min-width: 768px)';

/** The desktop's Notifications are open. */
export const noticesOpen = signal(false);

/** An agent's session as the tree names it: its latest Ask. */
function sessionTitle(agent: string): string | null {
  for (const p of m.tree.value) {
    const row = p.agents.rows.find((r) => r.agent === agent);
    if (row) return row.title;
  }
  return null;
}

/** The bell's list, now. */
export const notices = () => noticesOf(m.agents.value, m.weaves.value, sessionTitle, itemTitle, Date.now());

const BellIcon = () => (
  <svg class="bell-icon" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M4 11V7a4 4 0 0 1 8 0v4l1.2 1.5H2.8z" />
    <path d="M6.5 14a1.5 1.5 0 0 0 3 0" />
  </svg>
);

const ReadIcon = () => (
  <svg class="notices-all-icon" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M1.5 8.5l3 3 6-7" />
    <path d="M8 11.5l6-7" />
  </svg>
);

/** The bell: the desktop's opens Notifications under it, a phone's opens them as a page. */
export function Bell({ machine }: { machine: Machine }) {
  const n = m.needsYou.value;
  const open = noticesOpen.value;
  useEffect(() => {
    if (!open) return;
    const shut = () => (noticesOpen.value = false);
    const outside = (e: PointerEvent) => !(e.target as Element).closest('.bell-at') && shut();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      shut();
    };
    addEventListener('pointerdown', outside);
    addEventListener('keydown', esc, true);
    addEventListener('popstate', shut);
    return () => {
      removeEventListener('pointerdown', outside);
      removeEventListener('keydown', esc, true);
      removeEventListener('popstate', shut);
    };
  }, [open]);
  const click = () => {
    if (matchMedia(WIDE).matches) noticesOpen.value = !open;
    else go({ name: 'notices', machine: machine.id });
  };
  return (
    <div class="bell-at">
      <button class={n > 0 ? 'bell bell--on' : 'bell'} type="button" aria-label={n > 0 ? `${w('notice.title')} ${n}` : w('notice.title')} aria-expanded={open} onClick={click}>
        <BellIcon />
        {n > 0 && <span class="bell-n" aria-hidden="true">{n}</span>}
      </button>
      {open && <><div class="notices-dim" aria-hidden="true" /><Dropdown machine={machine.id} /></>}
    </div>
  );
}

/** Mark it read and go to it: on a phone in the list's place, so Back goes where the bell was. */
function openNotice(machine: string, n: Notice, wide: boolean): void {
  noticesOpen.value = false;
  if (!n.read) void (n.kind === 'agent' ? m.noticeRead(n.agent) : m.weaveAct(n.project, 'dismiss', n.id));
  const to: View = n.kind === 'agent'
    ? { name: 'agent', machine, agent: n.agent }
    : n.coach ? { name: 'coach', machine, project: n.project, weave: n.weave }
    : { name: 'team', machine, project: n.project, weave: n.weave, at: n.id };
  const v = here();
  const same = n.kind === 'team' && v?.name === 'team' && v.project === n.project && v.weave === n.weave;
  if (!wide || same) swap(to);
  else go(to);
  // Its row selected, even when it was already in front.
  if (n.kind === 'agent') selectAgent(n.agent);
}

/** Mark everything read, saying why it could not be. */
function useReadAll(): [string | null, () => void] {
  const [said, setSaid] = useState<string | null>(null);
  return [said, () => void m.readAll().then(setSaid)];
}

function List({ machine, wide }: { machine: string; wide: boolean }) {
  const all = notices();
  if (all.length === 0) return <p class="notices-none">{w('why.nothing_needs_you')}</p>;
  return (
    <div class="notices-list">
      {all.map((n) => (
        <button key={n.key} type="button" class={n.read ? 'notice notice--read' : 'notice'} onClick={() => openNotice(machine, n, wide)}>
          <span class="notice-mark" aria-hidden="true">{n.read ? '○' : '■'}</span>
          <span class="notice-text">
            <span class="notice-where">{n.where}</span>
            <span class="notice-title">{n.title}</span>
            {!wide && <span class="notice-when">{n.when}</span>}
          </span>
          {wide && <span class="notice-when">{n.when}</span>}
          <span class="notice-go" aria-hidden="true">›</span>
        </button>
      ))}
    </div>
  );
}

/** A desktop's Notifications, under the bell. */
function Dropdown({ machine }: { machine: string }) {
  const [said, readAll] = useReadAll();
  return (
    <div class="notices-pop" role="dialog" aria-label={w('notice.title')}>
      <div class="notices-head">
        <h3>{w('notice.title')}</h3>
        <button class="notices-all" type="button" onClick={readAll}><ReadIcon />{w('notice.read_all')}</button>
      </div>
      {said && <p class="notices-said" role="alert">{said}</p>}
      <List machine={machine} wide />
    </div>
  );
}

/** A phone's Notifications: the whole screen, as Settings. */
export function NoticesPage({ machine }: { machine: Machine }) {
  const [said, readAll] = useReadAll();
  return (
    <div class="app notices-page">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${w('web.settings.back')}`}</button>
        <h1 class="notices-title">{w('notice.title')}</h1>
        <button class="notices-all notices-all--icon" type="button" aria-label={w('notice.read_all')} onClick={readAll}><ReadIcon /></button>
      </div>
      {said && <p class="notices-said" role="alert">{said}</p>}
      <List machine={machine.id} wide={false} />
    </div>
  );
}
