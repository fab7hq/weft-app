// A machine the models' tests talk to in place of `src/machine`: it keeps what
// was asked, and answers when the test says. Import it before any model.
import { signal } from '@preact/signals';

type Message = Record<string, any>;

// The page's own, which the address asks for as it is read.
Object.assign(globalThis, { addEventListener: () => {}, history: { state: null, replaceState: () => {}, pushState: () => {}, go: () => {} } });

export const link = signal('connected');
export const welcomed = signal(true);
export const current = signal<{ id: string } | null>({ id: 'mac' });

/** What was asked, in order, and what was sent with no answer awaited. */
export const asked: { message: Message; answer: (a: Message) => Promise<void> }[] = [];
export const sent: Message[] = [];
let heard: ((m: Message) => void)[] = [];

/** Every answer awaited has been taken. */
export const settled = () => new Promise<void>((done) => setTimeout(done));

export function request(message: Message): Promise<Message> | null {
  if (link.value !== 'connected') return null;
  return new Promise((done) => asked.push({ message, answer: (a) => (done(a), settled()) }));
}
export const send = (message: Message) => (sent.push(message), true);
export const hear = (h: (m: Message) => void) => (heard.push(h), () => void (heard = heard.filter((x) => x !== h)));

/** The machine says something nobody asked for. */
export const says = (message: Message) => heard.forEach((h) => h(message));
/** What was asked, without its answers. */
export const messages = () => asked.map((a) => a.message);

export function fresh(): void {
  link.value = 'connected';
  asked.length = sent.length = heard.length = 0;
}
