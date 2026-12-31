// One machine, reached through its tunnel: the
// socket, pairing, reconnecting with a backoff, the ping, and what the
// machine says. The app holds no workflow rule: states, counts and pendings
// are the machine's words.
import type { Told } from './session';
export type { Told };
import type { Settings } from './settings';
import type { Fix } from './skip';
import type { View as Voice } from './voice';
import { w } from './words';
import { signal } from '@preact/signals';
import * as api from './api';
import { apart } from './judges';
import { refused } from './refused';
import { noted, pressed } from './acting';
import { jobs, notToldAgain, welcomed as welcomedAgain } from './jobs';
import * as store from './store';
import { TOLD_WITHIN, heardJobs, heardProgress, save } from './waits';
import { type View, withWeave } from './weave';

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

export type Link = 'connecting' | 'asking' | 'connected' | 'reconnecting' | 'refused';

/** The machines on this person's account. */
export const mine = signal<api.Machine[]>([]);
export const link = signal<Link>('connecting');
/** The open machine has welcomed this device since it was opened: there is a tree to show. */
export const welcomed = signal(false);
export const refusal = signal<string | null>(null);
/** The machine has not answered for a while: the page says what it waits for. */
export const unreachable = signal(false);
/** When the machine was last heard from. */
export const heardAt = signal(0);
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
/** Answers to requests, by req. */
const waiting = new Map<number, (m: Record<string, unknown>) => void>();
/** The most agents the machine shows a device at once: `welcome`'s `panes`. */
export const panes = signal(1);
/** What the machine takes with a message, by `welcome`'s `message`: `files`. */
export const takes = signal<string[]>([]);
/** What reads speech on the machine; null from one that reads none. */
export const voice = signal<Voice | null>(null);
/** Pendings answered elsewhere, for a sheet that was showing one. */
export const resolved = signal<{ id: string; yes: boolean } | null>(null);

/** The machine this device has open. */
export const current = signal<api.Machine | null>(null);
/** This machine's settings, as it last said; null until it does. */
export const settings = signal<Settings | null>(null);
/** Each open project's teams, as the machine last said each one's view. */
export const weaves = signal<Record<string, View[]>>({});
/** The remote protocol's version this page speaks. */
export const VERSION = 3;

/** The refusals a machine gives, by the words key that says each. */
const REFUSED = ['denied', 'expired', 'not_owner', 'busy'];
/** A socket that has not opened by then is closed and tried again. */
const OPEN_WITHIN = 10_000;
/** The longest wait between tries, so a machine back is reached within it. */
const LONGEST_WAIT = 10;
/** Not answering for this long, the page says it waits, and since when it was heard. */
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
  takes.value = [];
  voice.value = null;
  jobs.value = {};
  settings.value = null;
  unsaved.value = null;
  acts.clear();
  notKnown.value = null;
  unanswered('left');
}

/** What was asked and not answered has no answer: whether it was done is not
 * known (`unknown`), or the person left that machine (`left`). An act waits
 * on: the machine is asked what became of it once it is there again. */
function unanswered(code: 'unknown' | 'left'): void {
  for (const [req, done] of [...waiting]) {
    if (acts.has(req)) continue;
    waiting.delete(req);
    done({ type: 'error', code, lost: true, message: 'Not known: the connection closed.' });
  }
}

/** What does something, and so keeps an id until it is answered. A setting is read again instead. */
const ACTS = new Set(['text', 'session', 'eval', 'act', 'start', 'resolve', 'skip_add', 'weave']);

/** The acts the machine has not answered, by the request each went with. */
const acts = new Map<number, { id: string; message: Record<string, unknown>; asked: Asked; name: string | null }>();

/** The act the connection dropped under before the machine answered, which the machine there now does not know: what
 * its button said, kept over every page until the person puts it away, or asks it again. */
export const notKnown = signal<{ name: string | null; message: Record<string, unknown> } | null>(null);

/** The connection is back: ask what became of each act it dropped under. None is sent again. */
function askAfter(): void {
  for (const [req, act] of [...acts]) {
    const now = nextReq++;
    const { type, project, act: named } = act.message;
    if (!send({ type: 'became', of: type, act_id: act.id, project, act: named, req: now })) return;
    const done = waiting.get(req)!;
    waiting.delete(req);
    acts.delete(req);
    act.asked.req = now;
    acts.set(now, act);
    // A Weft that cannot say knows no more than one that never heard of it.
    waiting.set(now, (a) => {
      const unknown = a.type === 'error' && (a.code === 'bad_request' || a.code === 'unknown_act_id');
      if (unknown) notKnown.value = { name: act.name, message: act.message };
      done(unknown ? { ...a, code: 'unknown_act_id' } : a);
    });
  }
}

/** Not reached yet: after a while the page says it is waiting. */
function waiting_(): void {
  if (unreachableTimer !== undefined) return;
  unreachableTimer = window.setTimeout(() => (unreachable.value = true), UNREACHABLE_AFTER);
}

/** Try again now, after a refusal the person dealt with. */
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
  // What a connection let go of still says is of the machine left.
  s.onmessage = (e) => socket === s && heard(s, m, JSON.parse(String(e.data)));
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
  if (link.value === 'connected') heardAt.value = Date.now();
  switch (msg.type) {
    case 'welcome': {
      // A machine that started again knows none of what this device holds.
      if (epoch !== msg.epoch) {
        epoch = String(msg.epoch);
      }
      ({ agents: agents.value, judges: judges.value } = apart((msg.agents as Agent[]) ?? []));
      tree.value = (msg.tree as Project[]) ?? [];
      sessions.value = Object.fromEntries(((msg.sessions as ({ agent: string } & Told)[]) ?? []).map((t) => [t.agent, t]));
      away.value = (msg.notices as Away | null) ?? null;
      harnesses.value = (msg.harnesses as Start[]) ?? [];
      pendings.value = (msg.pendings as Pending[]) ?? [];
      // Each open project's are said again after it.
      weaves.value = {};
      vapid.value = (msg.vapid as string | null) ?? null;
      update.value = (msg.update as { version?: string } | null)?.version ?? null;
      panes.value = typeof msg.panes === 'number' ? msg.panes : 1;
      takes.value = (msg.message as string[] | undefined) ?? [];
      voice.value = (msg.voice as Voice | null | undefined) ?? null;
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
      sendSeen();
      askAfter();
      // What the machine is doing is said again after a welcome; what is not said by then has ended.
      welcomedAgain();
      clearTimeout(toldAgain);
      toldAgain = window.setTimeout(notToldAgain, TOLD_WITHIN);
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
        // A version or a sign-in refusal says what to do; the
        // rest are the person's answers to a pair.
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
    case 'session':
      heardSession(String(msg.agent), msg as unknown as Told);
      break;
    case 'notices':
      away.value = msg.away as Away;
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
      settings.value = msg.settings as Settings;
      break;
    case 'pending':
      pendings.value = [...pendings.value.filter((p) => p.id !== msg.id), msg as unknown as Pending];
      break;
    case 'weaves':
      weaves.value = { ...weaves.value, [String(msg.project)]: (msg.weaves as View[]) ?? [] };
      break;
    case 'weave': {
      const view = msg.weave as Record<string, any>;
      const project = String(msg.project);
      weaves.value = { ...weaves.value, [project]: withWeave(weaves.value[project] ?? [], view) };
      break;
    }
    case 'resolved':
      pendings.value = pendings.value.filter((p) => p.id !== msg.id);
      resolved.value = { id: String(msg.id), yes: Boolean(msg.yes) };
      break;
    case 'voice':
      voice.value = msg.voice as Voice;
      break;
    case 'conversation':
    case 'heard':
      for (const heard of hearing) heard(msg);
      break;
    case 'pong':
      clearTimeout(pongDue);
      break;
    case 'ok':
    case 'error': {
      const done = waiting.get(Number(msg.req));
      waiting.delete(Number(msg.req));
      acts.delete(Number(msg.req));
      done?.(msg);
      break;
    }
  }
}

/** An agent's session as it stands now; one closed is gone. */
function heardSession(agent: string, told: Told): void {
  const { [agent]: _, ...others } = sessions.value;
  sessions.value = told.session.runs === 'closed' ? others : { ...others, [agent]: told };
}

/** What the person does to one agent's session; its answer, or why not, said by whom asked. */
export async function onSession(agent: string, verb: Record<string, unknown>): Promise<{ answer: Record<string, any> } | { why: string }> {
  return answered(await request({ type: 'session', agent, verb }));
}

/** A machine's answer: what it gave, or why not. */
export function answered(r: Record<string, unknown> | null): { answer: Record<string, any> } | { why: string } {
  if (!r) return { why: w('web.why.not_connected') };
  if (r.type !== 'ok') return { why: refused(r) };
  return { answer: (r.answer as Record<string, any>) ?? {} };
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
  unanswered('unknown');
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
      // When the service last heard from it, for the page that waits.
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

/** A request: its answer, `ok` or `error`; not sent at all while not connected.
 * An act already asked and not answered is not sent a second time: both
 * presses have its one answer. Two messages may well say the same. */
export function request(message: Record<string, unknown>): Asked | null {
  const type = String(message.type);
  if (ACTS.has(type) && type !== 'text' && type !== 'session') {
    const same = JSON.stringify(message);
    const going = [...acts.values()].find((a) => JSON.stringify(a.message) === same);
    if (going) return noted(type, going.asked), going.asked;
  }
  const req = nextReq++;
  const id = ACTS.has(type) ? crypto.randomUUID() : null;
  if (!send({ ...message, ...(id && { act_id: id }), req })) return null;
  const asked = Object.assign(new Promise<Record<string, unknown>>((done) => waiting.set(req, done)), { req });
  if (id) {
    acts.set(req, { id, message, asked, name: pressed() });
    if (JSON.stringify(notKnown.value?.message) === JSON.stringify(message)) notKnown.value = null;
  }
  noted(type, asked);
  return asked;
}

/** Notifications opened or cleared here: gone on every device, and here at once. */
export function putAway(notices: { id: string; at: number }[]): void {
  if (!away.value || notices.length === 0) return;
  const now = notices.map((n): [string, number] => [n.id, n.at]);
  if (send({ type: 'act', act: 'put_away', notices: now })) away.value = { ...away.value, ids: { ...away.value.ids, ...Object.fromEntries(now) } };
}

/** The machine's settings, asked of it. */
export async function askSettings(): Promise<void> {
  const r = await request({ type: 'settings' });
  if (r?.type !== 'ok') return;
  settings.value = r.settings as Settings;
  unsaved.value = null;
}

/** A change the connection dropped under: whether the machine took it is not
 * known until its settings are read again. It is never sent again. */
export const unsaved = signal<{ key: string; asked: unknown } | null>(null);

/** What else Settings shows: the `rules` an Eval's readers keep, or the
 * `harnesses` Weft supports; or, when the machine would not say, `refused` with
 * its reason. */
export async function readSettings(what: 'rules' | 'harnesses'): Promise<unknown> {
  const r = await request({ type: 'settings', what });
  if (r?.type === 'error') return { refused: refused(r) };
  return r?.type === 'ok' ? (r.settings as Record<string, unknown>) : null;
}

/** One of the machine's settings changed; every device is told. What the
 * machine would not take, it says. */
export async function setSetting(key: string[], value: unknown): Promise<string | null> {
  unsaved.value = null;
  // What the machine would not take stays said.
  const r = await save(() => request({ type: 'set', scope: 'machine', key, value }));
  if (r?.type === 'ok') {
    settings.value = r.settings as Settings;
    return null;
  }
  if (r?.code === 'unknown') unsaved.value = { key: key.join('.'), asked: value };
  // Every control says again what the machine last confirmed.
  settings.value = settings.value && { ...settings.value };
  return r ? refused(r) : null;
}

/** What stops with projects' own settings was read: the machine takes them out. */
export async function retireProjects(): Promise<void> {
  const r = await save(() => request({ type: 'retire' }));
  if (r?.type === 'ok') settings.value = r.settings as Settings;
}

/** A line that skips files written into its file: null, or why not. */
export async function addSkip(project: string, fix: Fix): Promise<string | null> {
  const r = await request({ type: 'skip_add', project, file: fix.file, line: fix.line });
  if (r?.type === 'ok') return null;
  return refused(r);
}

/** A team's verb, as the person's (start, stop, check, test, new, save, fix): the machine's answer, or why not, short. */
export async function weaveVerb(project: string, verb: Record<string, unknown>): Promise<{ answer: Record<string, any> } | { why: string }> {
  const r = await request({ type: 'weave', project, verb });
  return r?.type === 'ok' ? { answer: (r.answer as Record<string, any>) ?? {} } : { why: refused(r) };
}

/** The person's answer to a team's card or staged step: null once taken, else why not, short. */
export async function weaveAct(project: string, act: string, id: string, text?: string): Promise<string | null> {
  const r = await request({ type: 'act', act: `weave.${act}`, project, id, ...(text !== undefined ? { text } : {}) });
  return r?.type === 'ok' ? null : refused(r);
}

/** Who hears what a followed agent's conversation adds, and what was read of the person's speech. */
const hearing = new Set<(msg: Record<string, unknown>) => void>();

/** Hear `conversation` and `heard` messages until the returned function is called. */
export function hear(heard: (msg: Record<string, unknown>) => void): () => void {
  hearing.add(heard);
  return () => hearing.delete(heard);
}

/** The conversations this device shows, one to each of its panes, each from the cursor its page gave: an agent's, or one of its subagents'. */
const following = new Map<string, { agent: string; child?: string; after: string }>();
const followed = (agent: string, child?: string) => (child === undefined ? agent : `${agent} ${child}`);

/** Follow a conversation from a cursor, beside those the other panes follow. */
export function follow(agent: string, after: string, child?: string): void {
  following.set(followed(agent, child), { agent, after, ...(child !== undefined && { child }) });
  sendFollow();
}

/** Follow this conversation no more; the other panes' stay followed. */
export function unfollow(agent: string, child?: string): void {
  if (following.delete(followed(agent, child))) sendFollow();
}

function sendFollow(): void {
  const [first, ...also] = [...following.values()];
  send(first ? { type: 'follow', ...first, ...(also.length > 0 && { also }) } : { type: 'follow', agent: null });
}

/** The agent in front on this device, whose waits it needs no notification of. */
let front: string | null = null;
export function inFront(agent: string | null): void {
  if (front === agent) return;
  front = agent;
  sendSeen();
}

function sendSeen(): void {
  send({ type: 'seen', foreground: document.visibilityState === 'visible', agent: front });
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
