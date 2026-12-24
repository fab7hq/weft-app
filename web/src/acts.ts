// What each button asked of the machine, in one table: by what it is on and
// the act, so an act holds its own button and no other's, and is still held
// when the person comes back to its page. A button that waits looks as before
// for its first half second, so a quick answer never flickers; then it shows
// that it waits. It takes no second press. A failure says why beside it until
// the next press there.
import { signal } from '@preact/signals';

/** How long a button looks as before once pressed. */
export const QUIET_MS = 500;

/** What one act answers: null once done, else why not. */
export type Act = () => Promise<string | null | undefined | void>;

interface Row {
  waits: boolean;
  shows: boolean;
  /** Why its last press failed. */
  why: string | null;
}

/** An act at rest is not in it. */
const table = signal<ReadonlyMap<string, Row>>(new Map());
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function put(key: string, row: Row | null): void {
  const next = new Map(table.value);
  if (row) next.set(key, row);
  else next.delete(key);
  table.value = next;
}

/** An act's name in the table: what it is on, then what it does. */
export const keyOf = (on: string, act: string) => `${on}\n${act}`;

/** It waits, shown or not yet. */
export const waits = (key: string) => table.value.get(key)?.waits === true;

/** It waits, and shows it. */
export const shows = (key: string) => table.value.get(key)?.shows === true;

/** Why its last press failed, until the next press there. */
export const whyOf = (key: string) => table.value.get(key)?.why ?? null;

/** Whether any act waits. */
export const anyWaits = () => [...table.value.values()].some((r) => r.waits);

/** What was said of the acts on `on` is read. */
export function read(on: string): void {
  const said = [...table.value].filter(([k, r]) => r.why !== null && k.startsWith(`${on}\n`));
  for (const [k] of said) put(k, null);
}

/** An act began; false when the same one still works. */
export function began(key: string): boolean {
  if (waits(key)) return false;
  put(key, { waits: true, shows: false, why: null });
  timers.set(key, setTimeout(() => {
    if (waits(key)) put(key, { waits: true, shows: true, why: null });
  }, QUIET_MS));
  return true;
}

/** An act is over: done, or why not. */
export function ended(key: string, why: string | null = null): void {
  clearTimeout(timers.get(key));
  timers.delete(key);
  put(key, why ? { waits: false, shows: false, why } : null);
}

/** Press the button of `act` on `on`: it runs unless it already waits. Its answer: null once done, else why not;
 * undefined for a press it did not take. */
export async function press(on: string, name: string, act: Act): Promise<string | null | undefined> {
  const key = keyOf(on, name);
  if (waits(key)) return undefined;
  read(on);
  began(key);
  let why: string | null;
  try {
    why = (await act()) || null;
  } catch (e) {
    why = e instanceof Error ? e.message : String(e);
  }
  ended(key, why);
  return why;
}
