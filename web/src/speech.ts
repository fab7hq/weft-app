// A message spoken: the microphone while it is open, what the machine read of
// it so far, and where those words stand in the message field. One message is
// spoken at a time.
import { effect, signal } from '@preact/signals';
import * as m from './machine';
import * as mic from './mic';
import { refused } from './refused';
import { setDraft, talkOf } from './talks';
import { failed } from './waits';
import { faultWord, placed } from './voice';
import { w } from './words';

/** Something of Voice's settings done at the machine; why not is said on the page. */
export async function does(act: Record<string, unknown>): Promise<void> {
  failed.value = null;
  const r = await m.request({ type: 'voice', ...act });
  if (r?.type === 'ok') return;
  if (!r) failed.value = w('web.why.not_connected');
  else if (!r.lost) failed.value = w(`voice.fault.${r.code}`) === `voice.fault.${r.code}` ? refused(r) : faultWord(String(r.code));
}

/** One recording, until the last of its words are in the field. */
interface Speaking {
  agent: string;
  /** Its number, once the machine gave it one. */
  listening: number | null;
  mic: mic.Mic;
  /** What was heard before the machine gave it a number. */
  held: Uint8Array[];
  heard: boolean;
  /** The microphone has given all it heard. */
  closed: boolean;
  /** The draft around the words. */
  before: string;
  after: string;
  /** What the field had under the words' place, back when nothing was said. */
  under: string;
  /** The draft as this last wrote it. */
  wrote: string;
}

let now: Speaking | null = null;

/** The message being spoken: whose; whether the person has stopped and its last words are still to come; and where
 * its words end in the draft, with how many letters of them may still change. */
export const speaking = signal<{ agent: string; ending: boolean; end: number; open: number } | null>(null);
/** Why nothing was heard, at the agent it was pressed at, while that is shown. */
export const unheard = signal<{ agent: string; no: mic.No } | null>(null);
/** Where the caret goes once the words are in the field. */
export const caret = signal<{ agent: string; at: number } | null>(null);

function done(): void {
  const was = now;
  now = null;
  if (was && speaking.value) caret.value = { agent: was.agent, at: speaking.value.end };
  speaking.value = null;
}

const base64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

function handOn(s: Speaking): void {
  if (s.listening === null) return;
  for (const bytes of s.held.splice(0)) m.send({ type: 'voice', act: 'sound', listening: s.listening, sound: base64(bytes) });
  if (s.closed) m.send({ type: 'voice', act: 'stop', listening: s.listening });
}

/** Speak a message to this agent: its words replace what is picked in the field. */
export function speak(agent: string, from: number, to: number): void {
  if (now) return;
  failed.value = null;
  unheard.value = null;
  caret.value = null;
  const { draft } = talkOf(agent);
  const s: Speaking = {
    agent, listening: null, held: [], heard: false, closed: false,
    before: draft.slice(0, from), under: draft.slice(from, to), after: draft.slice(to), wrote: draft,
    mic: mic.open({
      sound: (bytes) => {
        if (now !== s) return;
        s.heard = true;
        s.held.push(bytes);
        handOn(s);
      },
      ended: (no) => {
        if (now !== s) return;
        s.closed = true;
        if (no && !s.heard) {
          if (s.listening !== null) m.send({ type: 'voice', act: 'drop', listening: s.listening });
          unheard.value = { agent, no };
          return done();
        }
        // It went: what was said before is still read.
        if (no) failed.value = w('voice.none');
        speaking.value = speaking.value && { ...speaking.value, ending: true };
        handOn(s);
      },
    }),
  };
  now = s;
  speaking.value = { agent, ending: false, end: to, open: 0 };
  const asked = m.request({ type: 'voice', act: 'listen', agent });
  if (!asked) {
    s.mic.close();
    return done();
  }
  void asked.then((r) => {
    const listening = r.type === 'ok' ? Number((r.answer as { listening: number }).listening) : null;
    // Nothing waits for it any more.
    if (now !== s) return void (listening !== null && m.send({ type: 'voice', act: 'drop', listening }));
    if (listening === null) {
      s.mic.close();
      if (!r.lost) failed.value = w(`voice.fault.${r.code}`) === `voice.fault.${r.code}` ? refused(r) : faultWord(String(r.code));
      return done();
    }
    s.listening = listening;
    handOn(s);
  });
}

/** The person has said it, or what they speak to is no longer in front of them: the last words still come. */
export function stop(agent?: string): void {
  if (!now || (agent !== undefined && now.agent !== agent) || speaking.value?.ending) return;
  speaking.value = speaking.value && { ...speaking.value, ending: true };
  now.mic.close();
}

/** What the machine read so far, in the field it was said into. */
m.hear((msg) => {
  const s = now;
  if (msg.type !== 'heard' || !s || s.listening !== msg.listening) return;
  const [text, open] = [String(msg.text).trim(), String(msg.open).trim()];
  const words = [text, open].filter(Boolean).join(' ');
  // Words put back before the draft since then stay before it.
  const { draft } = talkOf(s.agent);
  if (draft !== s.wrote && draft.endsWith(s.wrote)) s.before = draft.slice(0, draft.length - s.wrote.length) + s.before;
  // Nothing said leaves the draft as it was.
  const at = words ? placed(s.before, words, s.after) : { text: s.before + s.under + s.after, end: s.before.length + s.under.length };
  s.wrote = at.text;
  setDraft(s.agent, at.text);
  speaking.value = { agent: s.agent, ending: speaking.value?.ending ?? true, end: at.end, open: msg.done ? 0 : open.length };
  // Nothing was said for a while, or it is as long as one gets: it stopped by itself.
  if (msg.closed) stop();
  if (!msg.done) return;
  if (msg.fault) failed.value = faultWord(String(msg.fault));
  s.mic.close();
  done();
});

// The connection went: the words it read stay, and no more come.
effect(() => {
  if (m.link.value === 'connected' || !now) return;
  const { mic } = now;
  done();
  mic.close();
});
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && stop());
