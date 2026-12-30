// What a session has used: how full its conversation is, and the limits of
// the person's plan. A part its app does not tell is left out.
import { clock, dayOf } from './bar';
import type { AgentSession } from './session';
import { fill, w } from './words';

const DAY = 24 * 60 * 60 * 1000;

/** `percent` is of 100. */
export interface Use { name: string; said: string; percent: number }

/** How full its conversation is, of 100; null where that is not told. */
export function filled(s: AgentSession): number | null {
  const c = s.context;
  return c && c.size > 0 ? Math.min(100, Math.round((c.used * 100) / c.size)) : null;
}

/** A limit whose reset has passed is of before, and says nothing of now. `offset` is the distance from UTC, in milliseconds. */
export function usesOf(s: AgentSession, now: number, offset: number): Use[] {
  const full = filled(s);
  const conversation = full === null ? [] : [{ name: w('uses.conversation'), said: fill('uses.full', { n: String(full) }), percent: full }];
  const limits = (s.limits ?? []).filter((l) => l.resets === null || l.resets > now).map((l) => {
    const n = String(l.percent);
    const said = l.resets === null ? fill('uses.percent', { n }) : fill('uses.resets', { n, when: resets(l.resets, now, offset) });
    return { name: span(l.minutes), said, percent: Math.min(100, l.percent) };
  });
  return [...conversation, ...limits];
}

/** The span a limit is for: `5-hour limit`, `Week`. */
function span(minutes: number): string {
  const [hour, day] = [60, 24 * 60];
  if (minutes === 7 * day) return w('uses.week');
  if (minutes >= day && minutes % day === 0) return fill('uses.days', { n: String(minutes / day) });
  if (minutes >= hour && minutes % hour === 0) return fill('uses.hours', { n: String(minutes / hour) });
  return fill('uses.minutes', { n: String(minutes) });
}

/** Today by its time, within the week by its day, else by its date. */
function resets(at: number, now: number, offset: number): string {
  const days = Math.floor((at + offset) / DAY) - Math.floor((now + offset) / DAY);
  if (days === 0) return clock(at + offset);
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days < 7 ? names[new Date(at + offset).getUTCDay()] : dayOf(at, at + 2 * DAY, offset);
}
