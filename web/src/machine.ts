// One machine, reached through its tunnel: the socket, pairing, reconnecting
// with a backoff, the ping, and requests with their answers. What the machine
// says of its work goes to `said.ts`.
import { signal } from '@preact/signals';
import * as api from './api';
import { noted, pressed } from './acting';
import { jobs, notToldAgain, welcomed as welcomedAgain } from './jobs';
import * as said from './said';
import * as store from './store';
import { TOLD_WITHIN, heardJobs, heardProgress } from './waits';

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
/** Answers to requests, by req. */
const waiting = new Map<number, (m: Record<string, unknown>) => void>();
/** The machine this device has open. */
export const current = signal<api.Machine | null>(null);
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
let wait = 1;
let retry: number | undefined;
let pinger: number | undefined;
let pongDue: number | undefined;
/** The address the socket was opened at. */
let reached: string | null = null;
let nextReq = 1;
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
  said.left();
  jobs.value = {};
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
  const kept = await store.kept(m.id);
  const address = kept.address ?? m.address;
  if (machine !== m) return;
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
    if (assertion === null) {
      // The machine is not on this account. Asked again it says the same: the person is told, and nothing is tried.
      if (socket === s) (refusal.value = 'web.refused.not_owner'), (link.value = 'refused');
      return s.close();
    }
    s.send(JSON.stringify({ type: 'pair', v: VERSION, device: me.id, name: me.name, assertion }));
  } catch {
    s.close();
  }
}

function heard(s: WebSocket, m: api.Machine, msg: Record<string, unknown>): void {
  if (link.value === 'connected') heardAt.value = Date.now();
  switch (msg.type) {
    case 'welcome':
      said.welcome(msg);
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
      askAfter();
      // What the machine is doing is said again after a welcome; what is not said by then has ended.
      welcomedAgain();
      clearTimeout(toldAgain);
      toldAgain = window.setTimeout(notToldAgain, TOLD_WITHIN);
      break;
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
    case 'progress':
      heardProgress(msg);
      break;
    case 'jobs':
      heardJobs(msg);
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
    default:
      said.heard(msg);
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
  unanswered('unknown');
  if (!machine || link.value === 'refused') return;
  // Until it first answers, it is still connecting.
  link.value = welcomed.value ? 'reconnecting' : 'connecting';
  waiting_();
  later();
}

/** Ask the service for the address again (it may be new), then retry after 1, 2, 4 … 10 s. */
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
export function look(): void {
  if (!machine || link.value === 'refused') return;
  if (link.value === 'connected' && socket?.readyState === WebSocket.OPEN) {
    ping(socket);
    return;
  }
  wait = 1;
  clearTimeout(retry);
  void connect();
}

/** Let the connection go: the page is hidden. */
export const rest = () => socket?.close();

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

/** Who hears what a followed agent's conversation adds, and what was read of the person's speech. */
const hearing = new Set<(msg: Record<string, unknown>) => void>();

/** Hear `conversation` and `heard` messages until the returned function is called. */
export function hear(heard: (msg: Record<string, unknown>) => void): () => void {
  hearing.add(heard);
  return () => hearing.delete(heard);
}
