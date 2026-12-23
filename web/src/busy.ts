// A button that waits for Weft's answer. For its first half second it looks as
// it did, so a quick answer never flickers; after that it shows that it waits.
// While it waits it takes no second press. A failure says why beside it until
// the next press.

/** How long a button looks as before once pressed. */
export const QUIET_MS = 500;

/** What one act answers: null once done, else why not. */
export type Act = () => Promise<string | null | undefined | void>;

export class Busy {
  /** The buttons pressed whose answer has not come, and of those the ones that show it. */
  private waiting = new Set<string>();
  private showing = new Set<string>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private failed: { key: string; why: string } | null = null;
  private gone = false;

  /** `changed` is told each time what a button shows changes. */
  constructor(private changed: () => void) {}

  /** It waits, and shows it. */
  shows(key: string): boolean {
    return this.showing.has(key);
  }

  /** It waits, shown or not yet. */
  waits(key: string): boolean {
    return this.waiting.has(key);
  }

  /** Why its last press failed, until the next press. */
  why(key: string): string | null {
    return this.failed?.key === key ? this.failed.why : null;
  }

  /** Press `key`: its act runs unless it already waits. Its answer: null once done, else why not; undefined for a
   * press it did not take. */
  async press(key: string, act: Act): Promise<string | null | undefined> {
    if (this.waiting.has(key)) return undefined;
    this.waiting.add(key);
    const had = this.failed !== null;
    this.failed = null;
    this.timers.set(key, setTimeout(() => {
      this.timers.delete(key);
      if (!this.waiting.has(key)) return;
      this.showing.add(key);
      this.tell();
    }, QUIET_MS));
    if (had) this.tell();
    let why: string | null = null;
    try {
      why = (await act()) || null;
    } catch (e) {
      why = e instanceof Error ? e.message : String(e);
    }
    this.end(key);
    if (why) this.failed = { key, why };
    this.tell();
    return why;
  }

  /** Its view is gone: nothing more is shown. */
  drop(): void {
    this.gone = true;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    this.waiting.clear();
    this.showing.clear();
  }

  private tell(): void {
    if (!this.gone) this.changed();
  }

  private end(key: string): void {
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
    this.waiting.delete(key);
    this.showing.delete(key);
  }
}
