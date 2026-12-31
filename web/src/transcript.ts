// An agent's conversation as this device reads it while it is shown: its
// newest page, older ones, and what its app's file adds. And the
// conversations this device follows.
import { signal } from '@preact/signals';
import { Held, type Item } from './conversation';
import { hear, request, send } from './machine';
import { readOf } from './waits';

/** The conversations this device shows, one to each of its panes, each from the cursor its page gave: an agent's, or one of its subagents'. */
const following = new Map<string, { agent: string; child?: string; after: string }>();
const followed = (agent: string, child?: string) => (child === undefined ? agent : `${agent} ${child}`);

/** Follow a conversation from a cursor, beside those the other panes follow. */
function follow(agent: string, after: string, child?: string): void {
  following.set(followed(agent, child), { agent, after, ...(child !== undefined && { child }) });
  sendFollow();
}

/** Follow this conversation no more; the other panes' stay followed. */
function unfollow(agent: string, child?: string): void {
  if (following.delete(followed(agent, child))) sendFollow();
}

function sendFollow(): void {
  const [first, ...also] = [...following.values()];
  send(first ? { type: 'follow', ...first, ...(also.length > 0 && { also }) } : { type: 'follow', agent: null });
}

/** One conversation: an agent's, that of its subagent `child`, or an ended session's of the project `past`, whose
 * `harness/id` is then its `agent`. */
export function transcript(agent: string, child?: string, past?: string) {
  const held = new Held();
  const items = signal<Item[]>([]);
  const readable = signal<boolean | null>(null);
  /** Why the first page, or an older one, could not be read; Try again reads it again. */
  const failed = signal<{ why: string; older: boolean } | null>(null);
  /** Counts what reads the first page again. */
  const tries = signal(0);
  /** An older page is being read. */
  const paging = signal(false);
  /** Where the page before the oldest one held ends; null when there is none. */
  let before: string | null = null;
  const read = (more: Record<string, unknown> = {}) => request({ type: 'read', what: 'conversation', ...(past ? { project: past, session: agent } : { agent, child }), ...more });
  const cursor = (at: unknown) => (typeof at === 'string' ? at : null);

  /** Read its newest page and hear what is added, until the returned function is called; `shows` is called before a page is drawn. */
  const open = (shows: () => void): (() => void) => {
    let gone = false;
    const newest = async () => {
      const answer = await read();
      if (gone) return;
      // A read that failed is not a conversation that cannot be shown: it says why.
      const r = readOf<Record<string, unknown>>(answer, 'conversation');
      if (r.failed) return void (failed.value = { why: r.failed, older: false });
      if (!r.got) return;
      const page = r.got;
      if (page.readable !== true) {
        readable.value = false;
        unfollow(agent, child);
        return;
      }
      held.clear();
      held.after((page.items as Item[]) ?? []);
      before = cursor(page.before);
      shows();
      items.value = held.all();
      readable.value = true;
      failed.value = null;
      if (!past && typeof page.after === 'string') follow(agent, page.after, child);
    };
    const stop = hear((msg) => {
      if (msg.agent !== agent || msg.child !== child) return;
      if (msg.reset === true) return void newest();
      if (msg.readable === false) return void (readable.value = false);
      held.after((msg.items as Item[]) ?? []);
      items.value = held.all();
    });
    void newest();
    return () => {
      gone = true;
      stop();
      unfollow(agent, child);
    };
  };

  /** Read the page before the oldest one held; `shows` is called before it is drawn. A page that failed is read again
   * only on Try again (`retry`). */
  const older = async (shows: () => void, retry = false): Promise<void> => {
    if (paging.value || !before || (failed.value && !retry)) return;
    paging.value = true;
    const answer = await read({ before });
    paging.value = false;
    const r = readOf<Record<string, unknown>>(answer, 'conversation');
    if (r.failed) return void (failed.value = { why: r.failed, older: true });
    const page = r.got;
    if (!page || page.readable !== true) return;
    shows();
    held.before((page.items as Item[]) ?? []);
    before = cursor(page.before);
    items.value = held.all();
  };

  const retry = () => void (tries.value += 1);
  return {
    items, readable, failed, tries, paging, open, older, retry,
    before: () => before,
    /** Try again, on the page that failed. */
    again: (shows: () => void): void => {
      const was = failed.value;
      failed.value = null;
      if (was?.older) void older(shows, true);
      else retry();
    },
  };
}
