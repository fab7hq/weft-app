// What this device holds of each agent besides what its machine tells: what
// the person has chosen of its request, what they answered, the messages it
// took that its conversation does not show yet, and the draft. A draft is kept
// in this browser, so a page opened again has it.
import { signal } from '@preact/signals';
import { current } from './machine';
import { type AgentSession, type Answering, type Message, answeringOf, choose, landed, write as written } from './session';
import { type Step, stepOf } from './steps';

export interface Talk {
  answering: Answering | null;
  /** Each permission answered here, as its conversation keeps it. */
  answered: { at: number; text: string }[];
  /** What its agent took, until its conversation has it. */
  landed: Message[];
  draft: string;
  /** The step picked for it. */
  step: Step | null;
  /** How many messages went from this page: its conversation goes to its end with each. */
  spoke: number;
}

const KEPT = 'weft.drafts';
const NONE: Talk = { answering: null, answered: [], landed: [], draft: '', step: null, spoke: 0 };

type Draft = Pick<Talk, 'draft' | 'step'>;
/** As kept: the words alone, or with their step. */
function keptDrafts(): Record<string, string | Draft> {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? '{}');
  } catch {
    return {};
  }
}

const read = (kept: string | Draft): Draft => (typeof kept === 'string' ? { draft: kept, step: null } : { draft: String(kept?.draft ?? ''), step: stepOf(kept?.step) });
const start = () => Object.fromEntries(Object.entries(keptDrafts()).map(([agent, kept]) => [agent, { ...NONE, ...read(kept) }]));
const talks = signal<Record<string, Talk>>(start());

/** By its machine: another's agents may have the same names. */
const keyOf = (agent: string) => (current.value ? `${current.value.id}|${agent}` : agent);

export const talkOf = (agent: string): Talk => talks.value[keyOf(agent)] ?? NONE;
const set = (agent: string, to: Partial<Talk>) => (talks.value = { ...talks.peek(), [keyOf(agent)]: { ...(talks.peek()[keyOf(agent)] ?? NONE), ...to } });
/** A message goes. */
export const spoke = (agent: string) => set(agent, { spoke: talkOf(agent).spoke + 1 });
/** Keep a permission answered here in its conversation. */
export const answeredNow = (agent: string, text: string, at: number) => set(agent, { answered: [...talkOf(agent).answered, { at, text }] });
/** For tests: nothing held. */
export const reset = () => void (talks.value = {});
/** The person leaves: nothing they wrote here stays in this browser. */
export function forget(): void {
  reset();
  try {
    localStorage.removeItem(KEPT);
  } catch {
    // Nothing was kept.
  }
}

const same = (a: Answering | null, b: Answering | null) => JSON.stringify(a?.need) === JSON.stringify(b?.need);

/** The machine told of a session: what was chosen stands while it asks the same. */
export function heardOf(agent: string, was: AgentSession | null, now: AgentSession): void {
  const had = talks.peek()[keyOf(agent)] ?? NONE;
  const asks = answeringOf(now);
  const took = was ? landed(was, now) : [];
  if (same(had.answering, asks) && took.length === 0) return;
  set(agent, { answering: same(had.answering, asks) ? had.answering : asks, landed: [...had.landed, ...took] });
}

const change = (agent: string, how: (a: Answering) => Answering) => {
  const a = talkOf(agent).answering;
  if (a) set(agent, { answering: how(a) });
};
export const pick = (agent: string, part: number, option: number, many: boolean) => change(agent, (a) => choose(a, part, option, many));
export const write = (agent: string, part: number, text: string, many: boolean) => change(agent, (a) => written(a, part, text, many));
/** What was chosen goes: it is asked once. */
export const answers = (agent: string) => change(agent, (a) => ({ ...a, sent: true }));

/** Back with the person: the request whose answer could not be taken, or the words of a message that did not go, before what the field holds, with its step. */
export function back(agent: string, words?: string, step: Step | null = null): void {
  if (words === undefined) return change(agent, (a) => ({ ...a, sent: false }));
  const held = talkOf(agent).draft;
  setDraft(agent, held ? `${words}\n${held}` : words, step ?? undefined);
}

/** What the field holds; its step stays when none is told. */
export function setDraft(agent: string, draft: string, step: Step | null = talkOf(agent).step): void {
  set(agent, { draft, step });
  try {
    const key = keyOf(agent);
    const { [key]: _, ...others } = keptDrafts();
    const kept = step ? { draft, step } : draft;
    localStorage.setItem(KEPT, JSON.stringify(kept ? { ...others, [key]: kept } : others));
  } catch {
    // A private window keeps it for this page only.
  }
}

/**
 * What its agent took that its conversation does not show yet. What the
 * conversation has from the person since then is these, in their order: an app
 * may keep a command in other words, and its clock may be a little behind:
 * what it has from just before is the first of these only in the same words, or
 * it is the message before it.
 * One without times has those that its last ones are, by their words.
 */
export function remaining(landed: Message[], items: Shown[]): Message[] {
  if (landed.length === 0) return landed;
  const persons = items.filter((i) => i.kind === 'person');
  // `/plan` and the like may be kept without the command.
  const is = (i: Shown, m: Message) => m.text.trim().endsWith((i.text ?? '').trim());
  if (persons.every((i) => i.at !== null)) {
    const near = persons.filter((i) => i.at! >= landed[0].at - 2000);
    const first = near.findIndex((i) => i.at! >= landed[0].at || is(i, landed[0]));
    return first < 0 ? landed : landed.slice(near.length - first);
  }
  const last = (n: number) => persons.slice(-n).every((i, at) => is(i, landed[at]));
  let shown = Math.min(persons.length, landed.length);
  while (shown > 0 && !last(shown)) shown--;
  return landed.slice(shown);
}

type Shown = { kind: string; at: number | null; text?: string };

/**
 * What the conversation does not show yet: what its agent took, then what is
 * on its way. An app may say that it took a message only as its turn ends,
 * and have it there before. With `older` pages not read, the first item is as
 * far back as `items` tells: what was taken before it is in one of those.
 */
export function comingOf(taken: Message[], sending: Message[], items: Shown[], older = false): { message: Message; sending: boolean }[] {
  const reach = older ? items.find((i) => i.at !== null)?.at : null;
  const landed = taken.filter((m) => reach == null || m.at >= reach);
  const handed = sending.filter((m) => m.state === 'handed');
  const waiting = sending.filter((m) => m.state !== 'handed');
  return [...remaining([...landed, ...handed], items), ...waiting].map((message) => ({ message, sending: sending.includes(message) }));
}
