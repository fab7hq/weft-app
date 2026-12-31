// A team as the machine tells it: what this app reads of it, as `weft-proto`'s `team.rs` declares it for every app.
// Any part may be missing or null, and another Weft may say a word that is not listed here: what reads one always says
// what it does with any other.

export type ItemState = 'open' | 'working' | 'ready' | 'done' | 'not_done' | 'sealed' | 'stopped';
export type StepState = 'sending' | 'delivered' | 'not_the_ask' | 'unproven' | 'reported' | 'failed' | 'superseded' | 'stopped' | 'not_sent' | 'unconfirmed';
export type Waits = 'agents_at_once' | 'at_work' | 'after' | 'held' | 'stopping' | 'needs_me' | 'starts_work' | 'each_step' | 'lost';
export type Stands = 'working' | 'idle' | 'reported' | 'waits_for_you' | 'stopped_twice' | 'silent' | 'stopped';
export type Needs = 'failed' | 'unproven' | 'waits_for_you' | 'stopped_twice' | 'silent' | 'stopped';
export type RowKind = 'lead' | 'step' | 'coach';
export type Mark = 'working' | 'reported' | 'not_asked' | 'idle' | 'needs_you';
export type CardKind = 'not_sent' | 'unconfirmed' | 'unproven' | 'not_the_ask' | 'failed' | 'exited' | 'stalled' | 'not_started' | 'asks_you' | 'lead_gone' | 'watch_failed' | 'proposal' | 'coach_failed' | 'coach_held' | 'coach_off';
export type RunState = 'trial' | 'testing' | 'done' | 'not_done' | 'stopped' | 'held' | 'needs_you' | 'pending' | 'working';
export type GivenState = 'working' | 'failed' | 'stopped' | 'done' | 'queued' | 'waits';
export type MakingKind = 'new' | 'change';
export type FileState = 'new' | 'changed' | 'gone' | 'same';

export interface TeamView {
  /** Its folder's name. */
  weave?: string | null;
  /** Deleted: nothing else is said of it. */
  gone?: boolean | null;
  running?: boolean | null;
  /** Made in a pane and never saved. */
  draft?: boolean | null;
  /** A test round runs it. */
  trial?: boolean | null;
  /** A step failed: nothing more is sent until the person's Resume. */
  held?: boolean | null;
  stopping?: boolean | null;
  lead?: Lead | null;
  /** None while its folder does not read. */
  team?: Settings | null;
  agents?: Agent[] | null;
  items?: Record<string, Item> | null;
  /** Steps that wait for the person's Send. */
  staged?: Staged[] | null;
  cards?: Card[] | null;
  wakes?: Wake[] | null;
  coach?: Coach | null;
  folder?: string | null;
  files?: TeamFile[] | null;
  making?: Making | null;
  rows?: Rows | null;
  /** Its runs, newest first. */
  work?: Run[] | null;
  /** The test round that runs beside it, as a team of its own. */
  test?: TeamView | null;
  /** Since its coach's last round, the largest group first. */
  went_wrong?: Wrong[] | null;
}

export interface Lead {
  /** When this run of the team started. */
  since?: number | null;
}

/** What `team.md` says. */
export interface Settings {
  does?: string | null;
  on?: Trigger[] | null;
  limits?: Limits | null;
  steps?: Declared[] | null;
  auto_eval?: boolean | null;
  auto_coach?: boolean | null;
}

export interface Trigger {
  every?: string | null;
  watch?: string | null;
  at?: string | null;
  zone?: string | null;
  days?: string[] | null;
  /** When it comes next, in milliseconds. */
  next?: number | null;
}

export interface Limits {
  silent_after?: string | null;
}

/** A step `team.md` lists. */
export interface Declared {
  agent?: string | null;
  after?: string[] | null;
}

export interface Agent {
  name?: string | null;
  /** `lead` or `coach`; none for one that takes steps. */
  role?: string | null;
  execution?: Execution | null;
  body?: string | null;
  state?: Stands | null;
  panes?: number[] | null;
}

export interface Execution {
  /** Its app, by its name in Weft. */
  harness?: string | null;
  /** Its app's name, for the person. */
  title?: string | null;
  effort?: string | null;
}

export interface Item {
  title?: string | null;
  state?: ItemState | null;
  steps?: Step[] | null;
  /** Its result, or why it has none. */
  said?: string | null;
  at?: number | null;
  ready_at?: number | null;
  /** How many files it changed, once counted. */
  files?: number | null;
  /** It is a test round's. */
  trial?: boolean | null;
  /** The person stopped it, and may resume it. */
  resumes?: boolean | null;
  /** When they did. */
  stopped_at?: number | null;
}

export interface Step {
  id?: string | null;
  agent?: string | null;
  pane?: number | null;
  state?: StepState | null;
  cause?: string | null;
  sent_at?: number | null;
  reported_at?: number | null;
}

export interface Staged {
  id?: string | null;
  agent?: string | null;
  item?: string | null;
  text?: string | null;
  at?: number | null;
  read?: boolean | null;
  /** The agents before it that gave no report. */
  lost?: string[] | null;
  /** Why it waits: `not_started`, its agent could not be. */
  why?: string | null;
}

export interface Card {
  id?: string | null;
  kind?: CardKind | null;
  at?: number | null;
  read?: boolean | null;
  item?: string | null;
  step?: string | null;
  pane?: number | null;
  agent?: string | null;
  watch?: string | null;
  why?: string | null;
  text?: string | null;
  /** A change offered: its line, what it changes, and whether a test round of it runs. */
  line?: string | null;
  edits?: Edit[] | null;
  testing?: boolean | null;
}

/** What a change does to one file: each line, after its sign: `+`, `-` or a space. */
export interface Edit {
  file?: string | null;
  lines?: [string, string][] | null;
}

export interface Wake {
  item?: string | null;
  at?: number | null;
  text?: string | null;
}

export interface Coach {
  pane?: number | null;
  /** A round of it runs. */
  round?: boolean | null;
  at?: number | null;
  reads_from?: number | null;
  changes?: Change[] | null;
  /** Defects of Weft's own it named. */
  issues?: Issue[] | null;
}

export interface Change {
  commit?: string | null;
  line?: string | null;
  at?: number | null;
  undone?: boolean | null;
  undone_at?: number | null;
  edits?: Edit[] | null;
  /** How often each kind went wrong before it, and since. */
  before?: Record<string, number> | null;
  after?: Record<string, number> | null;
}

export interface Issue {
  text?: string | null;
  at?: number | null;
}

export interface TeamFile {
  file?: string | null;
}

/** The pane that makes or changes it. */
export interface Making {
  pane?: number | null;
  kind?: MakingKind | null;
  files?: Record<string, FileState> | null;
  folder?: string | null;
  /** Its folder reads. */
  ready?: boolean | null;
  /** A test round is at work. */
  testing?: boolean | null;
}

/** Its rows and the lines between them, laid out. */
export interface Rows {
  rows?: Row[] | null;
  edges?: Edge[] | null;
  lanes?: number | null;
  panes?: Pane[] | null;
}

export interface Row {
  kind?: RowKind | null;
  agent?: string | null;
  /** What it is called: its agent, or `analyst.2` for one of many. */
  name?: string | null;
  app?: string | null;
  mark?: Mark | null;
  pane?: number | null;
  lane?: number | null;
  for_each?: string | null;
  /** Whom its findings go back to. */
  back?: string | null;
  after?: string[] | null;
  changed?: boolean | null;
  /** Its file is not written yet. */
  missing?: boolean | null;
  at_work?: number | null;
  items?: string[] | null;
  queued?: Queued[] | null;
  /** For one of many: what it was asked, when, while it is at work, why it needs the person, and its run when more
   * than one has some. */
  title?: string | null;
  sent_at?: number | null;
  needs?: Needs | null;
  on?: string | null;
}

export interface Queued {
  item?: string | null;
  after?: string[] | null;
}

/** From one row to another, by their index. */
export interface Edge {
  from?: number | null;
  to?: number | null;
  back?: boolean | null;
}

/** A running pane of one of its agents, by its newest step. */
export interface Pane {
  agent?: string | null;
  name?: string | null;
  pane?: number | null;
  item?: string | null;
  mark?: Stands | null;
}

export interface Run {
  item?: string | null;
  state?: RunState | null;
  over?: boolean | null;
  at_work?: number | null;
  /** What is unread on it. */
  needs?: number | null;
  /** Its steps in the order sent, those side by side in one group. */
  stage?: Sent[][] | null;
  next?: Next | null;
  wake?: number | null;
  last?: Last | null;
  assigned?: Given[] | null;
}

export interface Sent {
  agent?: string | null;
  mark?: GivenState | null;
  copies?: number | null;
  try?: number | null;
}

export interface Next {
  agent?: string | null;
  after?: string[] | null;
  why?: Waits | null;
}

/** Who spoke last on a run that is not done. */
export interface Last {
  agent?: string | null;
  said?: string | null;
}

/** An agent a run was given to, or will be. */
export interface Given {
  agent?: string | null;
  name?: string | null;
  /** How many steps of its the run has. */
  of?: number | null;
  app?: string | null;
  state?: GivenState | null;
  title?: string | null;
  said?: string | null;
  times?: number | null;
  failed?: number | null;
  try?: number | null;
  failed_at?: number[] | null;
  sent_at?: number | null;
  reported_at?: number | null;
  cause?: string | null;
  after?: string[] | null;
  pane?: number | null;
  session?: Had | null;
}

/** The session a step had. */
export interface Had {
  harness?: string | null;
  session?: string | null;
}

export interface Wrong {
  kind?: string | null;
  /** Oldest first. */
  cases?: Case[] | null;
}

export interface Case {
  item?: string | null;
  agent?: string | null;
  /** Who sent it back. */
  by?: string | null;
  text?: string | null;
  at?: number | null;
}
