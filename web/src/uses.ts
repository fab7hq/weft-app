// What a session has used: how full its conversation is, and what is left of
// the person's plan. A part its app does not tell is left out.
import { clock, dayOf } from './bar';
import type { AgentSession } from './session';
import { fill, w } from './words';

const DAY = 24 * 60 * 60 * 1000;

/** One limit of the person's plan. What its app does not say is not there. */
export interface Limit {
  /** The models that share it, by the name their app gives them. */
  group?: string;
  /** The one model it is for. */
  model?: string;
  plan?: string;
  /** How long it is for. */
  minutes?: number;
  /** How much of it is used, of 100. */
  percent?: number;
  /** How much is left, for one that is counted. */
  count?: number;
  /** When it starts again. */
  resets?: number | null;
}

/** `percent` is how much of its bar is full, of 100: what is used of a conversation, what is left of a limit; null when that is not known. */
export interface Use { name: string; said: string; percent: number | null }

/** The limits that some models share, under their name; under none, all do. */
export interface Group { name: string | null; limits: Use[] }

/** How full its conversation is, of 100; null where that is not told. */
export function filled(s: AgentSession): number | null {
  const c = s.context;
  return c && c.size > 0 ? Math.min(100, Math.round((c.used * 100) / c.size)) : null;
}

export function conversation(s: AgentSession): Use | null {
  const percent = filled(s);
  return percent === null ? null : { name: w('uses.conversation'), said: fill('uses.full', { n: String(percent) }), percent };
}

/** A limit whose reset has passed is of before, and says nothing of now. `offset` is the distance from UTC, in milliseconds. */
export function limitsOf(all: Limit[] | null | undefined, now: number, offset: number): Group[] {
  const groups: Group[] = [];
  for (const l of all ?? []) {
    if (l.resets != null && l.resets <= now) continue;
    const name = l.group ?? null;
    if (groups.length === 0 || groups[groups.length - 1].name !== name) groups.push({ name, limits: [] });
    groups[groups.length - 1].limits.push(left(l, now, offset));
  }
  return groups;
}

function left(l: Limit, now: number, offset: number): Use {
  const percent = l.percent == null ? null : 100 - Math.min(100, l.percent);
  const n = percent ?? l.count;
  const said = n == null ? w('uses.unknown') : fill(percent === null ? 'uses.count' : 'uses.left', { n: String(n) });
  const name = l.minutes != null ? span(l.minutes) : l.plan ? fill('uses.plan', { plan: l.plan }) : w('uses.limit');
  return {
    name: l.model ? `${name} · ${l.model}` : name,
    said: l.resets == null ? said : fill('uses.resets', { said, when: resets(l.resets, now, offset) }),
    percent,
  };
}

/** Here, now: the distance from UTC that a time is said with. */
export const offsetAt = (now: number): number => -new Date(now).getTimezoneOffset() * 60_000;

/** The span a limit is for: `5-hour limit`, `Week`. */
function span(minutes: number): string {
  const [hour, day] = [60, 24 * 60];
  if (minutes === 7 * day) return w('uses.week');
  if (minutes >= 28 * day && minutes <= 31 * day) return w('uses.month');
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
