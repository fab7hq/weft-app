// An Eval read for its page: again as its session moves on or the person
// decides, and again while it runs, as its reads come back.
import { signal } from '@preact/signals';
import type { Head, Payload } from './evalview';
import { readOnce } from './reading';

/** How long after a read of an Eval that runs the next one comes. */
const NEXT = 2000;

/** One Eval's page. What was read stays until it is read again; why it could not be read, until Try again. */
export function evalPage(project: string, id: string) {
  /** The Eval, its three facts, and the agent whose work it read. */
  const read = signal<{ v: Payload; head: Head | null; agent: string | null } | null>(null);
  const failed = signal<string | null>(null);
  /** Counts what reads it again. */
  const tries = signal(0);
  const retry = () => void (tries.value += 1);
  return {
    read, failed, tries,
    /** Read it, until the returned function is called. */
    open: () => readOnce<Payload>({ project, eval: id }, 'eval_view', (r, a) => {
      if (r.got) {
        read.value = { v: r.got, head: (a.head as Head | undefined) ?? null, agent: (a.agent as string | null | undefined) ?? null };
        failed.value = null;
      } else if (r.failed) failed.value = r.failed;
    }),
    /** While the Eval runs, read it again soon, unless the returned function is called first. */
    follow: (): (() => void) | undefined => {
      if (!read.value || read.value.v.closed || failed.value) return undefined;
      const t = setTimeout(retry, NEXT);
      return () => clearTimeout(t);
    },
    again: (): void => {
      failed.value = null;
      retry();
    },
  };
}
