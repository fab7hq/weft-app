// Times as the screens say them, and the confirmation bar's words, from the machine's own.
import { fill, w } from './words';

/** The machine's why, as the bar says it: its wrapped lines joined into sentences. */
export function why(text: string): string[] {
  const said: string[] = [];
  let open = false;
  for (const line of text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
    if (open) said[said.length - 1] += ` ${line}`;
    else said.push(line);
    open = !/[.?!:]$/.test(line);
  }
  return said;
}

/** A time of day, as the desktop app says one: HH:MM of the record's UTC day. */
export function clock(at: number): string {
  const minutes = Math.floor(at / 60_000) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** A time of day on this device's clock. */
export const clockHere = (at: number): string => clock(at - new Date(at).getTimezoneOffset() * 60_000);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 24 * 60 * 60 * 1000;

/** A time with its day, as an agent's row reads it, as the desktop app says
 * one: `Today 11:29`, `Yesterday 18:40`, or its date, `Nov 12 08:15`, with
 * the year when it is not this one, `Dec 12 2025 12:00`. `offset` is the
 * distance from UTC, in milliseconds; a time after `now` is today. */
export function dayTime(at: number, now: number, offset: number): string {
  const local = at + offset;
  const time = clock(local);
  const days = Math.floor((now + offset) / DAY) - Math.floor(local / DAY);
  if (days <= 0) return fill('time.today', { time });
  if (days === 1) return fill('time.yesterday', { time });
  const d = new Date(local);
  const date = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  const year = d.getUTCFullYear();
  return year === new Date(now + offset).getUTCFullYear() ? `${date} ${time}` : `${date} ${year} ${time}`;
}

/** A time to come with its day: `Today 07:00`, `Tomorrow 07:00`, or its date, `Dec 26 07:00`. */
export function nextDayTime(at: number, now: number, offset: number): string {
  const days = Math.floor((at + offset) / DAY) - Math.floor((now + offset) / DAY);
  if (days === 1) return `${w('time.day_tomorrow')} ${clock(at + offset)}`;
  return dayTime(at, days === 0 ? now : at + 2 * DAY, offset);
}

/** A time to come, on this device's clock, as short as it can be: its time of day when it is today, else with its day. */
export function aheadHere(at: number, now: number): string {
  const offset = -new Date(now).getTimezoneOffset() * 60_000;
  const today = Math.floor((at + offset) / DAY) === Math.floor((now + offset) / DAY);
  return today ? clock(at + offset) : nextDayTime(at, now, offset);
}

/** Its day alone: `Today`, `Yesterday`, `Nov 28`. */
export function dayOf(at: number, now: number, offset: number): string {
  const said = dayTime(at, now, offset);
  return said.slice(0, said.lastIndexOf(' ')) || said;
}

/** A time as short as it can be: its time of day when it is of today, else with its day. */
export function shortTime(at: number, now: number, offset: number): string {
  const today = Math.floor((now + offset) / DAY) <= Math.floor((at + offset) / DAY);
  return today ? clock(at + offset) : dayTime(at, now, offset);
}

/** When something of a conversation was, on this device's clock. */
export const whenHere = (at: number): string => shortTime(at, Date.now(), -new Date(at).getTimezoneOffset() * 60_000);

/** An agent's time with its day, on this device's clock; nothing when it has none. */
export function agentTime(at: number, now: number = Date.now()): string {
  return at > 0 ? dayTime(at, now, -new Date(now).getTimezoneOffset() * 60_000) : '';
}

/** A day and a time, as the desktop app stamps one: `2026-10-08 11:29`, of the record's UTC day. */
export function stamp(at: number): string {
  return `${new Date(at).toISOString().slice(0, 10)} ${clock(at)}`;
}

/** A dialog's yes button, as the machine names it. */
export interface Go {
  word: string;
  /** It stops something: amber. */
  warn: boolean;
}

/** A dialog's yes: Send, or the button the machine names, amber when it stops something. */
export function yesOf(pending: { go?: Go | null }): { label: string; tone: 'go' | 'warn' } {
  const go = pending.go;
  return { label: w(go?.word ?? 'act.send'), tone: go?.warn ? 'warn' : 'go' };
}

/** The time a wait has taken, as m:ss. */
export function elapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
