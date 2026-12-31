// What a page reads of the machine: once as it opens, again when what it is of
// moves on, and again once connected.
import { useEffect, useState } from 'preact/hooks';
import { link, request } from './machine';
import { type Answer, type Read, readOf } from './waits';

/** A read as a view holds it: what it said, or why it failed; neither while
 * it is still coming. `again` reads it again, for Try again. */
export interface Reading<T> {
  got: T | null;
  failed: string | null;
  again: () => void;
}

/** Read once: `heard` has what it said, or why it failed. Nothing is heard after the returned function is called, nor
 * of a read lost with the connection. */
export function readOnce<T>(message: Record<string, unknown>, what: string, heard: (r: Read<T>, answer: Answer) => void): () => void {
  let gone = false;
  void request({ type: 'read', what, ...message })?.then((a) => {
    const r = readOf<T>(a, what);
    if (!gone && (r.got !== null || r.failed !== null)) heard(r, a);
  });
  return () => {
    gone = true;
  };
}

/** Read once, again when `again` changes, and again once connected. A read
 * again keeps what was read until it answers; its failure stays until Try again. */
export function useRead<T>(message: Record<string, unknown>, what: string, again: unknown[] = []): Reading<T> {
  const [read, setRead] = useState<Read<T>>({ got: null, failed: null });
  const [tries, setTries] = useState(0);
  const connected = link.value === 'connected';
  useEffect(() => (connected ? readOnce<T>(message, what, setRead) : undefined), [JSON.stringify(message), connected, tries, ...again]);
  return { got: read.got, failed: read.failed, again: () => (setRead({ got: null, failed: null }), setTries((n) => n + 1)) };
}
