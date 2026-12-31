// The files the person added to a message, until it is sent: each goes to the
// machine at once, over a private link that takes that one file, and the
// message names it by where the machine keeps it.
import { signal } from '@preact/signals';
import { reachedAt, request } from './machine';
import { sentPicture } from './sent';
import { answered, failed } from './waits';
import { fill, w } from './words';

export interface Added {
  id: number;
  name: string;
  /** What is shown of a picture; none for any other file. */
  shown: string | null;
  /** Where the machine keeps it; null until it has all of it. */
  file: string | null;
}

/** The most a file may have, in bytes. */
const MOST = 50 * 1024 * 1024;
/** The longest side a picture goes with: no app gives its model more. */
const SIDE = 2000;
/** The pictures every app takes. */
const TAKEN = ['image/png', 'image/jpeg', 'image/webp'];
/** How long after each try that was cut off the next one comes. */
const AGAIN = [500, 2000];

const all = signal<Record<string, Added[]>>({});
let last = 0;

export const addedTo = (agent: string): Added[] => all.value[agent] ?? [];
const set = (agent: string, to: Added[]) => (all.value = { ...all.peek(), [agent]: to });
const change = (agent: string, id: number, to: Partial<Added>) => set(agent, addedTo(agent).map((a) => (a.id === id ? { ...a, ...to } : a)));

const without = (agent: string, ids: number[]) => {
  for (const a of addedTo(agent)) if (ids.includes(a.id) && a.shown) URL.revokeObjectURL(a.shown);
  set(agent, addedTo(agent).filter((a) => !ids.includes(a.id)));
};
export const remove = (agent: string, id: number): void => without(agent, [id]);

/** Those of a message that goes: they are in the field no more. */
export function took(agent: string): Added[] {
  const files = addedTo(agent);
  // Shown in the conversation as it was in the field.
  for (const a of files) if (a.file && a.shown) sentPicture(a.file, a.shown);
  set(agent, []);
  return files;
}
/** Back in the field, with a message that did not go. */
export const giveBack = (agent: string, files: Added[]): void => void (files.length && set(agent, [...files, ...addedTo(agent)]));
/** The files of a message taken back. */
export const addedAt = (paths: unknown): Added[] =>
  (Array.isArray(paths) ? paths : []).filter((p): p is string => typeof p === 'string').map((file) => ({ id: ++last, name: file.split('/').pop() ?? file, shown: null, file }));
/** The person leaves, or a test starts: nothing held. */
export const forgetAdded = (): void => void (all.value = {});

/** A picture that was copied, not a file of its own. */
const copied = (f: File) => /^image\.\w+$/.test(f.name);

/** The files of a paste or a drop. Words copied from a document may bring a picture of themselves: they are words. */
export function filesOf(d: DataTransfer | null): File[] {
  const files = [...(d?.files ?? [])];
  return d?.types.includes('text/plain') && files.every(copied) ? [] : files;
}

export function add(agent: string, files: File[], pasted = false): void {
  failed.value = null;
  for (const file of files) {
    const id = ++last;
    // A picture that was copied has no name of its own.
    const bare = pasted && copied(file);
    const name = bare ? w('composer.screenshot') : file.name;
    const shown = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
    set(agent, [...addedTo(agent), { id, name, shown, file: null }]);
    void send(agent, id, bare ? new File([file], file.name.replace(/^image/, 'screenshot'), { type: file.type }) : file).then((r) => {
      // Taken off meanwhile, it goes with nothing.
      if (!addedTo(agent).some((a) => a.id === id)) return;
      if ('file' in r) return change(agent, id, { file: r.file });
      remove(agent, id);
      failed.value = fill('composer.not_added', { name, why: r.why });
    });
  }
}

async function send(agent: string, id: number, picked: File): Promise<{ file: string } | { why: string }> {
  const file = await smaller(picked);
  if (file.size > MOST) return { why: w('refused.too_big') };
  const r = await request({ type: 'place', agent, name: file.name, size: file.size });
  const asked = answered(r);
  if ('why' in asked) return asked;
  const place = r?.place as { url: string; file: string } | undefined;
  const address = reachedAt();
  if (!place || !address) return { why: w('refused.unreached') };
  for (const wait of [...AGAIN, null]) {
    try {
      // The bytes alone: no cookie and no name of the page go with them.
      const r = await fetch(new URL(place.url, address), { method: 'PUT', body: file, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (r.ok) return { file: place.file };
      if (r.status === 404) break;
    } catch {
      // Cut off: the link takes it again.
    }
    if (wait === null || !addedTo(agent).some((a) => a.id === id)) break;
    await new Promise((done) => setTimeout(done, wait));
  }
  return { why: w('refused.cut') };
}

/** A picture larger than any app gives its model, or in a form not every app takes, as a JPEG that is; as it is where this browser cannot read it. */
async function smaller(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || ['image/gif', 'image/svg+xml'].includes(file.type)) return file;
  try {
    const image = await createImageBitmap(file);
    const by = Math.min(1, SIDE / Math.max(image.width, image.height));
    if (by === 1 && TAKEN.includes(file.type)) return file;
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [Math.round(image.width * by), Math.round(image.height * by)];
    const on = canvas.getContext('2d')!;
    // A JPEG has nothing to see through.
    on.fillStyle = '#fff';
    on.fillRect(0, 0, canvas.width, canvas.height);
    on.drawImage(image, 0, 0, canvas.width, canvas.height);
    const made = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    return made ? new File([made], `${file.name.replace(/\.\w+$/, '')}.jpg`, { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}
