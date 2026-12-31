// The project's files the `@` word at the caret of a message names, as the
// machine finds them, and the one the keys are on.
import { signal } from '@preact/signals';
import { request } from './machine';

/** The files of one message field. */
export function mentioning() {
  /** `moved`: the one the keys went to since the last letter, the first until then. */
  const files = signal<{ found: string[]; moved: string | null } | null>(null);
  /** The word last asked for: the answer to another changes nothing. */
  let sought = '';
  const shut = (): void => {
    sought = '';
    files.value = null;
  };
  /** The one the keys are on, by its place. */
  const chosen = () => Math.max(0, files.value?.found.indexOf(files.value.moved ?? '') ?? 0);
  return {
    files,
    chosen,
    shut,
    /** Find the files of the word at the caret; no such word, none show. */
    look: (agent: string, at: { sought: string } | null): void => {
      if (!at) return shut();
      const asked = (sought = `@${at.sought}`);
      files.value = files.value && { ...files.value, moved: null };
      void request({ type: 'read', what: 'files', agent, q: at.sought })?.then((r) => {
        if (sought !== asked) return;
        const found = r.type === 'ok' ? (r.files as string[]) : [];
        files.value = found.length ? { found, moved: files.value?.moved ?? null } : null;
      });
    },
    /** The keys move, round at either end. */
    move: (by: number): void => {
      const now = files.value;
      if (now) files.value = { ...now, moved: now.found[(chosen() + by + now.found.length) % now.found.length] };
    },
  };
}
