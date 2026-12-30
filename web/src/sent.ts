// The files that went with the person's messages, as the conversation shows
// them: their names, and what is shown of a picture, kept in memory by where
// the machine has it.
import { signal } from '@preact/signals';
import type { Message } from './session';
import type { FileOf } from './nav';
import { nameOf, type SentFile } from './viewer/kinds';
import { openLink } from './viewer/remote';
import { w } from './words';

/** What is shown of each picture; null while it is read, or when it cannot be. */
const pictures = signal<Record<string, string | null>>({});
export const pictureOf = (path: string): string | null => pictures.value[path] ?? null;
export const sentPicture = (path: string, shown: string | null): void => void (pictures.value = { ...pictures.peek(), [path]: shown });

/** The most a picture has to be shown before it is opened, in bytes: the apps take none larger than a few. */
const MOST = 8 * 1024 * 1024;
/** Three times as fine as it is drawn. */
const [WIDE, HIGH] = [132, 90];

/** Read a picture from the machine, once. */
export async function readPicture(of: FileOf, path: string): Promise<void> {
  if (path in pictures.peek()) return;
  sentPicture(path, null);
  try {
    const opened = await openLink(of, path);
    if (!('file' in opened) || opened.file.size > MOST) return;
    const got = await fetch(opened.file.url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    const image = got.ok ? await createImageBitmap(await got.blob()) : null;
    if (!image) return;
    const by = Math.max(WIDE / image.width, HIGH / image.height);
    const canvas = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH });
    const [width, height] = [image.width * by, image.height * by];
    canvas.getContext('2d')!.drawImage(image, (WIDE - width) / 2, (HIGH - height) / 2, width, height);
    image.close();
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done));
    if (small) sentPicture(path, URL.createObjectURL(small));
  } catch {
    // Its box stands with a file's sign.
  }
}

/** A sent file's name: a picture that was copied has none of its own. */
export const sentName = (path: string): string => (/^screenshot\.\w+$/.test(nameOf(path)) ? w('composer.screenshot') : nameOf(path));

const PICTURE = /\.(png|jpe?g|webp|gif|bmp|svg)$/i;
/** The files of a message its conversation does not have yet. */
export const goingFiles = (x: Message): SentFile[] =>
  (x.files ?? []).map((path) => ({ path, now: { path, kind: PICTURE.test(path) ? 'image' : 'other', size: 0, modified: 0 } }));

/** The person's own words of a message: none when it is its files alone. */
export const theirsOf = (x: Message): string => (x.files?.length && x.text === x.files.map((f) => `[${nameOf(f)}]`).join(' ') ? '' : x.text);
