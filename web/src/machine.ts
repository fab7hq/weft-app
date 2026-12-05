// One machine, reached through its tunnel (web-app.md §5, remote.md §6): the
// socket, pairing, reconnecting with a backoff, the ping, and what the
// machine says. The app holds no workflow rule: states, counts and pendings
// are the machine's words.
import type { Settings } from './settings';
import { withPending } from './reads';
import type { Finding, Fix } from './skip';
import type { Decisions } from './decisions';
import { w } from './words';
import { computed, signal } from '@preact/signals';
import * as api from './api';
import { apart } from './judges';
import { jobs } from './jobs';
import * as store from './store';
import { OPENING_TOLD_WITHIN, heardJobs, heardProgress, notToldAgain, save, welcomedAgain } from './waits';
import { teamsAsking, withWeave } from './weave';

export interface Agent {
  agent: string;
  project: string;
  harness: string;
  title: string;
  turn: 'ready' | 'working' | 'waiting' | 'ended';
  /** The agent still runs: `ended` is then its turn, not the agent. */
  running: boolean;
  since: number;
  /** The person read its current wait; a new wait is unread. */
  read?: boolean;
  /** Once its turn has really ended, the act its session's latest work needs next. */
  next?: 'eval' | 'seal' | null;
  /** The Eval it judges, for a judge the machine started. */
  judge?: string | null;
  /** While Weft opens its pane: the steps, since when, and whether its agent never took what Weft typed. */
  opening?: { steps: import('./jobs').Step[]; since: number; stuck: boolean } | null;
}

/** Why an act cannot run: a words key, and the harness and work it names. */
export interface Why {
  key: string;
  harness?: string;
  title?: string;
}

/** An Ask as a round lists it: its title and harness; ASKED or ASKING only under Open. */
export interface Ask {
  unit: string;
  title: string;
  harness: string;
  word?: 'asked' | 'asking';
}

/** One session weftd holds, as AGENTS lists it (remote.md §6), whichever program runs it. */
export interface Session {
  /** Empty for a running agent whose harness has named no session yet. */
  session: string;
  harness: string;
  /** `quiet`: neither running nor ended can be known; it reads "last active 11:25". */
  state: 'running' | 'ended' | 'quiet';
  turn: 'ready' | 'working' | 'waiting' | 'turn_ended' | null;
  /** Its turn ended with a reply asking its person: it needs them, as `waiting` does. */
  asked?: boolean;
  /** Its latest Ask's title; null reads "no Ask yet". */
  title: string | null;
  at: number;
  asks: number;
  /** The tab that holds it, while a Weft pane does. */
  agent: string | null;
  /** Why an Ask cannot go to it, else null. */
  ask: Why | null;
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

/** A unit of work: its root Ask's title and harness, and one status. */
export interface WorkRow {
  /** Its root Ask. */
  unit: string;
  title: string;
  harness: string;
  status: Status;
  asks: number;
  /** Its Asks no Seal has closed: the Asks since its last Seal. */
  open: number;
  /** Why Eval cannot run on it, else null. */
  eval: Why | null;
  /** Why Seal cannot run on it, else null. */
  seal: Why | null;
}

/** What a project still needs before RingFrame is set up in it; null where nothing could say. */
export interface Needs {
  ringframe: boolean;
  git: boolean | null;
  commit: boolean | null;
}

/** One project of the tree, as weft_core::tree built it on the machine. */
export interface Project {
  project: string;
  open: number;
  needs: number;
  ask: Why | null;
  /** Null when RingFrame is set up there. */
  setup: Needs | null;
  /** Agents started here from now on run in turbo mode (the header's ⚡ turbo). */
  turbo?: boolean;
  /** When Weft on the machine reopened it after ending uncleanly (M13.5), until someone acts in it. */
  reopened?: number | null;
  /** AGENTS: every running session, then the last 3 ended; `earlier` counts the rest. */
  agents: { running: number; ended: number; rows: Session[]; earlier: number };
  /** WORK: a row per unit of work, open ones first, then the newest sealed; `earlier` counts the sealed past those. */
  work: { units: WorkRow[]; earlier: number };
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
  /** The work whose prompt this sends: it can go to another agent, or a new one. */
  sends?: string | null;
  /** Its yes button, when not Send. */
  go?: import('./bar').Go | null;
  /** An Eval's: what it will read. */
  reads?: import('./reads').Reads | null;
}

export interface Frame {
  agent: string;
  seq: number;
  full: boolean;
  rows: number;
  cols: number;
  bytes: string;
}

export type Link = 'connecting' | 'asking' | 'connected' | 'reconnecting' | 'refused';

/** The machines on this person's account. */
export const mine = signal<api.Machine[]>([]);
export const link = signal<Link>('connecting');
/** The open machine has welcomed this device since it was opened: there is a tree to show. */
export const welcomed = signal(false);
export const refusal = signal<string | null>(null);
/** The machine has not answered for a while (M13.1): the page says what it waits for. */
export const unreachable = signal(false);
/** A newer Weft installed on the machine, waiting for no agent to run (M13.6). */
export const update = signal<string | null>(null);
export const agents = signal<Agent[]>([]);
/** The judges the machine started for its Evals, which are no agents. */
export const judges = signal<Agent[]>([]);
export const tree = signal<Project[]>([]);
export const harnesses = signal<Start[]>([]);
export const pendings = signal<Pending[]>([]);
export const vapid = signal<string | null>(null);
/** Who has the keys of each agent this device drove: `you` or `mac`. */
export const control = signal<Record<string, 'you' | 'mac'>>({});
/** Answers to requests, by req. */
const waiting = new Map<number, (m: Record<string, unknown>) => void>();
/** The agents whose screens this device watches, one to each of its panes,
 * each with the size this device would draw it at (the machine gives it when
 * nobody is at the Mac, remote.md §9) and who hears its frames. */
const watching = new Map<string, { size: { rows: number; cols: number } | null; frames: (f: Frame) => void }>();
/** The most agents the machine shows a device at once: `welcome`'s `panes`;
 * a machine that says only `split` shows two, one that says neither, one. */
export const panes = signal(1);
/** Pendings answered elsewhere, for a sheet that was showing one. */
export const resolved = signal<{ id: string; yes: boolean } | null>(null);

/** The machine this device has open. */
export const current = signal<api.Machine | null>(null);
/** Each open project's settings on this machine, as it last said (remote.md §6). */
export const settings = signal<Record<string, Settings>>({});
/** Each open project's files an Eval should skip, as the machine's read check last found them. */
export const skips = signal<Record<string, Finding[]>>({});
/** Each open project's teams, as the machine last said each one's view (remote.md §6 Teams). */
export const weaves = signal<Record<string, Record<string, any>[]>>({});

/** What waits for the person and they have not read: each agent asking, and each staged step and card of a team. */
export const needsYou = computed(
  () => agents.value.filter((a) => a.turn === 'waiting' && a.running && a.read !== true).length + teamsAsking(weaves.value).reduce((n, t) => n + t.n, 0),
);

/** The remote protocol's version this page speaks (remote.md §6). */
export const VERSION = 2;

/** The refusals a machine gives, by the words key that says each. */
const REFUSED = ['denied', 'expired', 'not_owner', 'busy'];
/** A socket that has not opened by then is closed and tried again. */
const OPEN_WITHIN = 10_000;
/** The longest wait between tries, so a machine back is reached within it. */
const LONGEST_WAIT = 10;
/** Not answering for this long, the page says it waits, and since when it was heard (M13.1). */
const UNREACHABLE_AFTER = 10_000;

let socket: WebSocket | null = null;
let machine: api.Machine | null = null;
let epoch: string | null = null;
let wait = 1;
let retry: number | undefined;
let pinger: number | undefined;
let pongDue: number | undefined;
/** The address the socket was opened at. */
let reached: string | null = null;
let nextReq = 1;
let hiddenClose: number | undefined;
let opening: number | undefined;
let unreachableTimer: number | undefined;
let toldAgain: number | undefined;

function wsUrl(address: string): string {
  return `${address.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:').replace(/\/$/, '')}/ws`;
}

/** The address the open connection reached: what a link the machine gives is relative to. */
export const reachedAt = (): string | null => reached;

/** Reach this machine, and keep reaching it. */
export function open(m: api.Machine): void {
  if (machine?.id === m.id && socket) return;
  close();
  machine = m;
  current.value = m;
  wait = 1;
  void connect();
}

export function close(): void {
  clearTimeout(retry);
  clearInterval(pinger);
  clearTimeout(opening);
  clearTimeout(unreachableTimer);
  unreachableTimer = undefined;
  machine = null;
  const s = socket;
  socket = null;
  s?.close();
  link.value = 'connecting';
  welcomed.value = false;
  unreachable.value = false;
  update.value = null;
  panes.value = 1;
  jobs.value = {};
}

/** Not reached yet: after a while the page says it is waiting (M13.1). */
function waiting_(): void {
  if (unreachableTimer !== undefined) return;
  unreachableTimer = window.setTimeout(() => (unreachable.value = true), UNREACHABLE_AFTER);
}

/** Try again now, after a refusal the person dealt with (M13.2, M13.4). */
export function again(): void {
  const m = machine;
  if (!m) return;
  refusal.value = null;
  link.value = 'connecting';
  wait = 1;
  clearTimeout(retry);
  void connect();
}

async function connect(): Promise<void> {
  const m = machine;
  if (!m) return;
  const kept = (await store.get<store.Kept>('macs', m.id)) ?? {};
  const address = kept.address ?? m.address;
  waiting_();
  if (!address) return later();
  // A socket of a connection that is no more is let go.
  const old = socket;
  const s = new WebSocket(wsUrl(address));
  socket = s;
  if (old && old !== s) old.close();
  reached = address;
  // One that hangs (a network changed under it) is closed and tried again.
  clearTimeout(opening);
  // WebKit does not say a closed one that never opened has closed, so it is
  // let go of here, and the next try made here.
  opening = window.setTimeout(() => {
    if (s.readyState === WebSocket.OPEN || socket !== s) return;
    s.onopen = s.onmessage = s.onclose = null;
    s.close();
    lost();
  }, OPEN_WITHIN);
  s.onopen = () => {
    clearTimeout(opening);
    void greet(s, m, kept);
  };
  s.onmessage = (e) => heard(s, m, JSON.parse(String(e.data)));
  s.onclose = () => {
    if (socket === s) lost();
  };
}

async function greet(s: WebSocket, m: api.Machine, kept: store.Kept): Promise<void> {
  const me = await store.device();
  if (kept.token) {
    s.send(JSON.stringify({ type: 'hello', v: VERSION, device: me.id, token: kept.token }));
    return;
  }
  try {
    const assertion = await api.assertion(m.id, me.id);
    s.send(JSON.stringify({ type: 'pair', v: VERSION, device: me.id, name: me.name, assertion }));
  } catch {
    s.close();
  }
}

function heard(s: WebSocket, m: api.Machine, msg: Record<string, unknown>): void {
  switch (msg.type) {
    case 'welcome': {
      // A machine that started again knows none of what this device holds.
      if (epoch !== msg.epoch) {
        epoch = String(msg.epoch);
        control.value = {};
      }
      ({ agents: agents.value, judges: judges.value } = apart((msg.agents as Agent[]) ?? []));
      tree.value = (msg.tree as Project[]) ?? [];
      harnesses.value = (msg.harnesses as Start[]) ?? [];
      pendings.value = (msg.pendings as Pending[]) ?? [];
      // Each open project's are said again after it.
      skips.value = {};
      weaves.value = {};
      vapid.value = (msg.vapid as string | null) ?? null;
      update.value = (msg.update as { version?: string } | null)?.version ?? null;
      panes.value = typeof msg.panes === 'number' ? msg.panes : msg.split === true ? 2 : 1;
      link.value = 'connected';
      welcomed.value = true;
      refusal.value = null;
      unreachable.value = false;
      clearTimeout(unreachableTimer);
      unreachableTimer = undefined;
      wait = 1;
      clearInterval(pinger);
      pinger = window.setInterval(() => ping(s), 20_000);
      void store.get<store.Kept>('macs', m.id).then((k) => store.set('macs', m.id, { ...k, address: reached ?? undefined }));
      if (watching.size) sendWatch();
      sendSeen();
      // What the machine is doing is said again after a welcome; what is not said by then has ended.
      welcomedAgain();
      clearTimeout(toldAgain);
      toldAgain = window.setTimeout(notToldAgain, OPENING_TOLD_WITHIN);
      break;
    }
    case 'asking':
      link.value = 'asking';
      break;
    case 'paired':
      void store.get<store.Kept>('macs', m.id).then(async (k) => {
        await store.set('macs', m.id, { ...k, token: String(msg.token) });
        const me = await store.device();
        s.send(JSON.stringify({ type: 'hello', v: VERSION, device: me.id, token: msg.token }));
      });
      break;
    case 'refused':
      if (msg.code === 'unknown_device') {
        // Removed on the machine, or never allowed: ask to be allowed again.
        void store.get<store.Kept>('macs', m.id).then((k) => store.set('macs', m.id, { ...k, token: undefined }));
      } else {
        // A version or a sign-in refusal says what to do (M13.2–M13.4); the
        // rest are the person's answers to a pair (M8.2–M8.4).
        const code = String(msg.code);
        refusal.value =
          code === 'version' ? (msg.newer === 'machine' ? 'web.refused.reload' : 'web.refused.update')
          : code === 'signed_out' ? 'web.refused.signed_out'
          : `web.refused.${REFUSED.includes(code) ? code : 'other'}`;
        link.value = 'refused';
      }
      break;
    case 'update':
      update.value = (msg.update as { version?: string } | null)?.version ?? null;
      break;
    case 'agents':
      ({ agents: agents.value, judges: judges.value } = apart(msg.agents as Agent[]));
      break;
    case 'tree':
      tree.value = msg.tree as Project[];
      break;
    case 'progress':
      heardProgress(msg);
      break;
    case 'jobs':
      heardJobs(msg);
      break;
    case 'harnesses':
      harnesses.value = msg.harnesses as Start[];
      break;
    case 'settings':
      settings.value = { ...settings.value, [String(msg.project)]: msg.settings as Settings };
      break;
    case 'pending':
      pendings.value = withPending(pendings.value, msg as unknown as Pending);
      break;
    case 'weaves':
      weaves.value = { ...weaves.value, [String(msg.project)]: (msg.weaves as Record<string, any>[]) ?? [] };
      break;
    case 'weave': {
      const view = msg.weave as Record<string, any>;
      const project = String(msg.project);
      weaves.value = { ...weaves.value, [project]: withWeave(weaves.value[project] ?? [], view) };
      break;
    }
    case 'skip':
      skips.value = { ...skips.value, [String(msg.project)]: (msg.findings as Finding[]) ?? [] };
      break;
    case 'resolved':
      pendings.value = pendings.value.filter((p) => p.id !== msg.id);
      resolved.value = { id: String(msg.id), yes: Boolean(msg.yes) };
      break;
    case 'control':
      control.value = { ...control.value, [String(msg.agent)]: msg.by as 'you' | 'mac' };
      break;
    case 'screen':
      watching.get(String(msg.agent))?.frames(msg as unknown as Frame);
      break;
    case 'conversation':
      for (const heard of hearing) heard(msg);
      break;
    case 'pong':
      clearTimeout(pongDue);
      break;
    case 'ok':
    case 'error': {
      const done = waiting.get(Number(msg.req));
      waiting.delete(Number(msg.req));
      done?.(msg);
      break;
    }
  }
}

function ping(s: WebSocket): void {
  s.send(JSON.stringify({ type: 'ping', t: Date.now() }));
  // No pong in ten seconds counts as closed.
  clearTimeout(pongDue);
  pongDue = window.setTimeout(() => s.close(), 10_000);
}

function lost(): void {
  clearInterval(pinger);
  clearTimeout(pongDue);
  // `lost`: the machine may still be doing what was asked.
  for (const done of waiting.values()) done({ type: 'error', code: 'unknown', lost: true, message: 'Not known: the connection closed.' });
  waiting.clear();
  if (!machine || link.value === 'refused') return;
  // Until it first answers, it is still connecting.
  link.value = welcomed.value ? 'reconnecting' : 'connecting';
  waiting_();
  later();
}

/** Ask the service for the address again (it may be new), then retry after 1, 2, 4 … 30 s. */
function later(): void {
  const m = machine;
  clearTimeout(retry);
  retry = window.setTimeout(async () => {
    if (!m || machine !== m) return;
    try {
      const fresh = (await api.machines()).find((x) => x.id === m.id);
      // When the service last heard from it, for the page that waits (M13.1).
      if (fresh && machine === m) current.value = fresh;
      if (fresh?.address) {
        machine = fresh;
        const k = (await store.get<store.Kept>('macs', m.id)) ?? {};
        if (k.address !== fresh.address) await store.set('macs', m.id, { ...k, address: fresh.address });
      }
    } catch {
      // The service is away too: try the machine at the address we have.
    }
    void connect();
  }, wait * 1000);
  wait = Math.min(wait * 2, LONGEST_WAIT);
}

/** The network may be another: a connection that seems open is asked, and
 * one that is not is tried at once. */
function look(): void {
  if (!machine || link.value === 'refused') return;
  if (link.value === 'connected' && socket?.readyState === WebSocket.OPEN) {
    ping(socket);
    return;
  }
  wait = 1;
  clearTimeout(retry);
  void connect();
}

/** Send, only while connected: keys are never queued. */
export function send(message: Record<string, unknown>): boolean {
  if (link.value !== 'connected' || socket?.readyState !== WebSocket.OPEN) return false;
  socket.send(JSON.stringify(message));
  return true;
}

/** A request sent: its answer, and the number it went with, which the machine's job for it names. */
export type Asked = Promise<Record<string, unknown>> & { req: number };

/** A request: its answer, `ok` or `error`; not sent at all while not connected. */
export function request(message: Record<string, unknown>): Asked | null {
  const req = nextReq++;
  if (!send({ ...message, req })) return null;
  return Object.assign(new Promise<Record<string, unknown>>((done) => waiting.set(req, done)), { req });
}

/** A project's settings, asked of the machine. */
export async function askSettings(project: string): Promise<void> {
  const r = await request({ type: 'settings', project });
  if (r?.type === 'ok') settings.value = { ...settings.value, [project]: r.settings as Settings };
}

/** What Settings reads of RingFrame through the machine: its `rules`, a
 * `preview` (`<host>|<route>|<task>`) or a harness's `profile`; or, when
 * RingFrame would not say, `refused` with its reason. */
export async function readSettings(project: string, what: 'rules' | 'preview' | 'profile' | 'harnesses' | 'ask', unit: string, agent?: string): Promise<unknown> {
  // An Ask sheet names the agent it goes to: the plans of the folder it works in.
  const r = await request({ type: 'settings', project, what, unit, ...(agent ? { agent } : {}) });
  if (r?.type === 'error') return { refused: String(r.message ?? r.code) };
  return r?.type === 'ok' ? (r.settings as Record<string, unknown>) : null;
}

/** One setting changed on the machine, for every project or this one; every
 * device is told. What the machine would not take, it says. */
export async function setSetting(project: string, scope: 'machine' | 'project', key: string[], value: unknown): Promise<string | null> {
  // Said saving while it goes; what the machine would not take stays said.
  const r = await save(() => request({ type: 'set', project, scope, key, value }));
  if (r?.type === 'ok') {
    settings.value = { ...settings.value, [project]: r.settings as Settings };
    return null;
  }
  return r ? String(r.message ?? r.code) : null;
}

/** The project checked again for files an Eval should skip; what the machine
 * would not do, it says. */
export async function checkSkip(project: string): Promise<string | null> {
  return skipAnswered(project, await request({ type: 'skip_check', project }));
}

/** The person's decisions in a project, as its settings list them; null when the machine would not say. */
export async function readDecisions(project: string): Promise<Decisions | null> {
  const r = await request({ type: 'decisions', project });
  return r?.type === 'ok' && r.decisions && typeof r.decisions === 'object' ? (r.decisions as Decisions) : null;
}

/** A finding's line written into its file, and the project checked again. */
export async function addSkip(project: string, fix: Fix): Promise<string | null> {
  return skipAnswered(project, await request({ type: 'skip_add', project, file: fix.file, line: fix.line }));
}

function skipAnswered(project: string, r: Record<string, unknown> | null): string | null {
  if (r?.type === 'ok') {
    skips.value = { ...skips.value, [project]: (r.findings as Finding[]) ?? [] };
    return null;
  }
  return r ? String(r.message ?? r.code) : w('web.why.not_connected');
}

/** A team's verb, as the person's (start, stop, check, test, new, save, fix): the machine's answer, or why not. */
export async function weaveVerb(project: string, verb: Record<string, unknown>): Promise<{ answer: Record<string, any> } | { why: string }> {
  const r = await request({ type: 'weave', project, verb });
  if (!r) return { why: w('web.why.not_connected') };
  if (r.type !== 'ok') return { why: String(r.message ?? r.code ?? '') };
  return { answer: (r.answer as Record<string, any>) ?? {} };
}

/** The person's answer to a team's card or staged step: null once taken, else why not. */
export async function weaveAct(project: string, act: string, id: string, text?: string): Promise<string | null> {
  const r = await request({ type: 'act', act: `weave.${act}`, project, id, ...(text !== undefined ? { text } : {}) });
  if (!r) return w('web.why.not_connected');
  return r.type === 'ok' ? null : String(r.message ?? r.code ?? '');
}

/** Mark an agent's wait read; why not, else null. */
export async function noticeRead(agent: string): Promise<string | null> {
  const r = await request({ type: 'act', act: 'notice.read', agent });
  if (!r) return w('web.why.not_connected');
  return r.type === 'ok' ? null : String(r.message ?? r.code ?? '');
}

/** Mark everything the bell lists read: every agent's wait and every team's notice, in each open project. */
export async function readAll(): Promise<string | null> {
  const answers = await Promise.all(tree.value.map((p) => request({ type: 'act', act: 'notice.read_all', project: p.project })));
  const r = answers.find((a) => !a || a.type !== 'ok');
  if (r === undefined) return null;
  if (!r) return w('web.why.not_connected');
  return String(r.message ?? r.code ?? '');
}

/** Who hears what a followed agent's conversation adds (remote.md §6d). */
const hearing = new Set<(msg: Record<string, unknown>) => void>();

/** Hear `conversation` messages until the returned function is called. */
export function hear(heard: (msg: Record<string, unknown>) => void): () => void {
  hearing.add(heard);
  return () => hearing.delete(heard);
}

/** The agents whose conversation this device shows, one to each of its panes, each from the cursor its page gave. */
const following = new Map<string, string>();

/** Follow an agent's conversation from a cursor, beside those its other panes follow. */
export function follow(agent: string, after: string): void {
  following.set(agent, after);
  sendFollow();
}

/** Follow this agent's conversation no more; the other panes' stay followed. */
export function unfollow(agent: string): void {
  if (following.delete(agent)) sendFollow();
}

function sendFollow(): void {
  const [first, ...also] = [...following].map(([agent, after]) => ({ agent, after }));
  send(first ? { type: 'follow', ...first, ...(also.length > 0 && { also }) } : { type: 'follow', agent: null });
}

/** Watch an agent's screen, beside those already watched in the other panes. */
export function watch(agent: string, frames: (f: Frame) => void, size: { rows: number; cols: number } | null = null): void {
  watching.set(agent, { size, frames });
  sendWatch();
}

/** Watch this agent's screen no more. */
export function unwatch(agent: string): void {
  if (watching.delete(agent)) sendWatch();
}

function sendWatch(): void {
  const [first, ...rest] = [...watching].map(([agent, w]) => ({ agent, ...w.size }));
  // One beside it is sent as one, as a machine that shows two reads it.
  const also = rest.length === 1 ? rest[0] : rest.length ? rest : null;
  send({ type: 'watch', ...(first ?? { agent: null }), ...(also && { also }) });
  sendSeen();
}

function sendSeen(): void {
  send({ type: 'seen', foreground: document.visibilityState === 'visible', agent: watching.keys().next().value ?? null });
}

// Hidden: say so, and close after 30 seconds; shown: reconnect, or look at
// the connection that seems open, and say what is open.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    sendSeen();
    hiddenClose = window.setTimeout(() => socket?.close(), 30_000);
  } else {
    clearTimeout(hiddenClose);
    if (link.value === 'connected') sendSeen();
    look();
  }
});
// Back on a network: reconnect at once rather than at the next try.
window.addEventListener('online', look);
