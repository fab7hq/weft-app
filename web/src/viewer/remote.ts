// The web app's link to a file: the machine is asked over the connection to
// open it, and answers with a private link on its own address that serves
// that one file for a few minutes.
import * as m from '../machine';
import type { FileOf } from '../nav';
import { linkOfAnswer, type Opened } from './link';

export type { Opened } from './link';

/** The machine opens only what that agent or session named, or a team's own files. */
export async function openLink(of: FileOf, path: string): Promise<Opened> {
  const asked = m.request({ type: 'read', what: 'file', ...of, path });
  return linkOfAnswer(asked ? await asked : null, m.reachedAt());
}
