// What the machine last said: its agents and their sessions, its projects,
// its teams, its settings, and what reads speech on it. The app holds no
// workflow rule: states, counts and pendings are the machine's words.
import { signal } from '@preact/signals';
import type { Supported } from './apps';
import { apart } from './judges';
import type { Told } from './session';
import type { Settings } from './settings';
import { type View, withWeave } from './teamread';
import type { View as Voice } from './voice';

export interface Agent {
  agent: string;
  project: string;
  harness: string;
  /** Its app, and its account when that has several. */
  called?: string;
  /** That account's id. */
  account?: string | null;
  title: string;
  turn: 'ready' | 'working' | 'waiting' | 'ended';
  /** The agent still runs: `ended` is then its turn, not the agent. */
  running: boolean;
  since: number;
  /** The Eval it judges, for a judge the machine started. */
  judge?: string | null;
}

/** One session weftd holds, as AGENTS lists it, whichever program runs it. */
export interface Session {
  /** Empty for a running agent whose harness has named no session yet. */
  session: string;
  harness: string;
  /** Its app, and its account when that has several. */
  called?: string;
  /** `quiet`: neither running nor ended can be known; it reads "last active 11:25". */
  state: 'running' | 'ended' | 'quiet';
  turn: 'ready' | 'working' | 'waiting' | 'turn_ended' | null;
  /** Its latest Ask's title; null reads "no Ask yet". */
  title: string | null;
  /** The line its title was cut from, when it was cut. */
  whole?: string | null;
  /** Not sent for a project's own rows by Weft 0.9.0; nor is `resumable`. */
  started?: number;
  at: number;
  /** Whether its app can go on with it; not said, the machine answers when asked to. */
  resumable?: boolean;
  asks: number;
  /** The tab that holds it, while a Weft pane does. */
  agent: string | null;
}

/** An Eval's report, as counts: what it found, what it could not settle, what the agent declared, what goes against a decision. */
export interface Report {
  faults: number;
  cannot_settle: number;
  declared: number;
  against_decisions: number;
}

/** Where a unit of work stands, in one status. */
export type Status =
  | { state: 'asking' }
  | { state: 'asked' }
  | { state: 'judging' }
  | { state: 'evaluated'; report: Report }
  | { state: 'sealed'; decision: string };

/** What a project still needs before RingFrame is set up in it; null where nothing could say. */
export interface Needs {
  ringframe: boolean;
  git: boolean | null;
  commit: boolean | null;
}

/** One project of the tree, as weft_core::tree built it on the machine. */
export interface Project {
  project: string;
  needs: number;
  /** Null when RingFrame is set up there. */
  setup: Needs | null;
  /** Agents started here from now on run in turbo mode (the header's ⚡ turbo). */
  turbo?: boolean;
  /** When Weft on the machine reopened it after ending uncleanly, until someone acts in it. */
  reopened?: number | null;
  /** AGENTS: every running session, then the last 3 ended; `earlier` counts the rest. */
  agents: { running: number; ended: number; rows: Session[]; earlier: number };
  /** Each unit's newest Eval, once it ended with nothing decided on it. */
  ended_evals?: EndedEval[];
}

/** An Eval that ended, as the bell tells of it: the unit it read (`session:<id>`, `item:<id>`), and whose session. */
export interface EndedEval {
  eval: string;
  unit: string;
  state: 'done' | 'failed';
  title: string;
  at: number;
  harness: string | null;
  /** Its app, and its account when that has several. */
  called?: string | null;
  session: string | null;
}

/** Which of the bell's notifications were put away, on any device: each by its id, and every one up to `before`. */
export interface Away {
  before: number;
  ids: Record<string, number>;
}

/** A harness a project can start. */
export interface Start {
  project: string;
  harness: string;
  title: string;
}

export interface Pending {
  id: string;
  agent: string;
  what: string;
  why: string;
  text: string;
  /** Its yes button, when not Send. */
  go?: import('./bar').Go | null;
}

/** A newer Weft installed on the machine, waiting for no agent to run. */
export const update = signal<string | null>(null);
export const agents = signal<Agent[]>([]);
/** The judges the machine started for its Evals, which are no agents. */
export const judges = signal<Agent[]>([]);
export const tree = signal<Project[]>([]);
/** Null on a machine that keeps none: its bell tells only what asks. */
export const away = signal<Away | null>(null);
export const harnesses = signal<Start[]>([]);
export const pendings = signal<Pending[]>([]);
export const vapid = signal<string | null>(null);
/** Each agent's session, as the machine last told it. */
export const sessions = signal<Record<string, Told>>({});
/** The most agents the machine shows a device at once: `welcome`'s `panes`. */
export const panes = signal(1);
/** What the machine takes with a message, by `welcome`'s `message`: `files`. */
export const takes = signal<string[]>([]);
/** What reads speech on the machine; null from one that reads none. */
export const voice = signal<Voice | null>(null);
/** Pendings answered elsewhere, for a sheet that was showing one. */
export const resolved = signal<{ id: string; yes: boolean } | null>(null);
/** This machine's settings, as it last said; null until it does. */
/** The agent apps, once they moved since they were read. */
export const apps = signal<Supported[] | null>(null);
export const settings = signal<Settings | null>(null);
/** A change the connection dropped under: whether the machine took it is not
 * known until its settings are read again. It is never sent again. */
export const unsaved = signal<{ key: string; asked: unknown } | null>(null);
/** Each open project's teams, as the machine last said each one's view. */
export const weaves = signal<Record<string, View[]>>({});

const versionOf = (msg: Record<string, unknown>) => (msg.update as { version?: string } | null)?.version ?? null;

/** The machine welcomed this device: everything it says first. */
export function welcome(msg: Record<string, unknown>): void {
  ({ agents: agents.value, judges: judges.value } = apart((msg.agents as Agent[]) ?? []));
  tree.value = (msg.tree as Project[]) ?? [];
  sessions.value = Object.fromEntries(((msg.sessions as ({ agent: string } & Told)[]) ?? []).map((t) => [t.agent, t]));
  away.value = (msg.notices as Away | null) ?? null;
  harnesses.value = (msg.harnesses as Start[]) ?? [];
  pendings.value = (msg.pendings as Pending[]) ?? [];
  apps.value = null;
  // Each open project's are said again after it.
  weaves.value = {};
  vapid.value = (msg.vapid as string | null) ?? null;
  update.value = versionOf(msg);
  panes.value = typeof msg.panes === 'number' ? msg.panes : 1;
  takes.value = (msg.message as string[] | undefined) ?? [];
  voice.value = (msg.voice as Voice | null | undefined) ?? null;
}

/** Something it said changed. */
export function heard(msg: Record<string, unknown>): void {
  switch (msg.type) {
    case 'update':
      update.value = versionOf(msg);
      break;
    case 'agents':
      ({ agents: agents.value, judges: judges.value } = apart(msg.agents as Agent[]));
      break;
    case 'session':
      heardSession(String(msg.agent), msg as unknown as Told);
      break;
    case 'notices':
      away.value = msg.away as Away;
      break;
    case 'tree':
      tree.value = msg.tree as Project[];
      break;
    case 'harnesses':
      harnesses.value = msg.harnesses as Start[];
      break;
    case 'apps':
      apps.value = msg.apps as Supported[];
      break;
    case 'settings':
      heardSettings(msg.settings as Settings);
      break;
    case 'pending':
      pendings.value = [...pendings.value.filter((p) => p.id !== msg.id), msg as unknown as Pending];
      break;
    case 'weaves':
      weaves.value = { ...weaves.value, [String(msg.project)]: (msg.weaves as View[]) ?? [] };
      break;
    case 'weave': {
      const project = String(msg.project);
      weaves.value = { ...weaves.value, [project]: withWeave(weaves.value[project] ?? [], msg.weave as View) };
      break;
    }
    case 'resolved':
      pendings.value = pendings.value.filter((p) => p.id !== msg.id);
      resolved.value = { id: String(msg.id), yes: Boolean(msg.yes) };
      break;
    case 'voice':
      voice.value = msg.voice as Voice;
      break;
  }
}

/** An agent's session as it stands now; one closed is gone. */
function heardSession(agent: string, told: Told): void {
  const { [agent]: _, ...others } = sessions.value;
  sessions.value = told.session.runs === 'closed' ? others : { ...others, [agent]: told };
}

/** Its settings as they stand now, or as they stood, said again to every control. */
export const heardSettings = (now: Settings | null) => void (settings.value = now);
/** A change that is not known to be saved; null once nothing is. */
export const notSaved = (change: { key: string; asked: unknown } | null) => void (unsaved.value = change);
/** Notifications put away here, each by its id. */
export const putAway = (ids: Record<string, number>) => void (away.value = away.value && { ...away.value, ids: { ...away.value.ids, ...ids } });

/** The machine is left: what holds only while it is open goes. */
export function left(): void {
  update.value = null;
  panes.value = 1;
  takes.value = [];
  voice.value = null;
  heardSettings(null);
  notSaved(null);
}
