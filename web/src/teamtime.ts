// When a team runs, and since when, as its screens say it.
import { clock } from './bar';
import { list, s } from './teamread';
import type { Trigger } from './teamview';
import { fill, w } from './words';

/** A period as the folder writes it (`10m`, `2h`, `1d`), as the screens say it. */
export function when(every: string): string {
  const n = every.slice(0, -1);
  switch (every.slice(-1)) {
    case 'm':
      return fill('team.minutes', { n });
    case 'h':
      return fill('team.hours', { n });
    case 'd':
      return n === '1' ? w('team.day') : fill('team.days', { n });
    default:
      return every;
  }
}

export function minutes(every: string): string {
  const n = every.slice(0, -1);
  const k = Number(n);
  switch (every.slice(-1)) {
    case 'h':
      return Number.isNaN(k) ? n : String(k * 60);
    case 'd':
      return Number.isNaN(k) ? n : String(k * 24 * 60);
    default:
      return n;
  }
}

/** How long since `from`, short: `4m`, `3h`, `2d`. */
export function lasted(from: number, now: number): string {
  const m = Math.max(0, Math.floor((now - from) / 60_000));
  return m < 60 ? fill('team.short_minutes', { n: String(m) })
    : m < 24 * 60 ? fill('team.short_hours', { n: String(Math.floor(m / 60)) })
    : fill('team.short_days', { n: String(Math.floor(m / (24 * 60))) });
}

/** The days of the week, in order, as a trigger names them. */
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** When a trigger set at a time fires, as the foot line says it: `Mon–Fri at 15:00 Paris time`. Three days or more in
 * a row are said as a span; no day is every day. */
export function atTime(t: Trigger): string {
  const days = DAYS.filter((d) => list(t.days).includes(d));
  const day = (d: string) => w(`team.day_${d}`);
  const span = days.length >= 3 && DAYS.indexOf(days.at(-1)!) - DAYS.indexOf(days[0]) === days.length - 1;
  const said = days.length === 0 ? w('team.every_day') : span ? `${day(days[0])}–${day(days.at(-1)!)}` : days.map(day).join(', ');
  const at = fill('team.at_days', { days: said, at: s(t.at) });
  const zone = s(t.zone);
  return zone ? fill('team.at_zone', { said: at, city: (zone.split('/').at(-1) ?? '').replaceAll('_', ' ') }) : at;
}

/** When a trigger comes next: in minutes within the hour, its time of day
 * within a day, else in days. `offset` is the distance from UTC. */
export function nextTime(next: number, now: number, offset: number = -new Date(now).getTimezoneOffset() * 60_000): string {
  const n = Math.floor((Math.max(next - now, 0) + 59_999) / 60_000);
  if (n < 60) return fill('team.next_in', { n: String(n) });
  if (n <= 1440) return fill('team.next_at', { time: clock(next + offset) });
  return fill('team.next_in_days', { n: String(Math.floor((n + 1439) / 1440)) });
}
