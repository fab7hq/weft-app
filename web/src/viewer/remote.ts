// The web app's link to a file: the machine is asked over the connection to
// open it, and answers with a private link on its own address that serves
// that one file for a few minutes.
import * as m from '../machine';
import { linkOfAnswer, type Opened } from './link';

export type { Opened } from './link';

/** A file an agent named, or one of a team's files, read with no agent. */
export async function openLink(agent: string | null, path: string): Promise<Opened> {
  const asked = m.request({ type: 'read', what: 'file', ...(agent ? { agent } : {}), path });
  return linkOfAnswer(asked ? await asked : null, m.reachedAt());
}
