// Every wait says so where the person acted, and a failure keeps its reason
// until the person acts again.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { use } from '../src/words';
import * as J from '../src/jobs';
import * as W from '../src/waits';

const words: Record<string, string> = JSON.parse(readFileSync('web/public/words.json', 'utf8'));

/** A machine's answer the test gives when it likes. */
function later() {
  let give!: (a: W.Answer) => void;
  const answer = new Promise<W.Answer>((done) => (give = done));
  return { answer, give };
}

beforeEach(() => {
  use(words);
  W.works.value = [];
  W.failed.value = null;
  J.jobs.value = {};
});

/** An Eval opening on a work, as the machine says it moves. */
const opening = (job: Partial<J.Job> & { req?: number } = {}) => {
  const { req, ...rest } = job;
  return { type: 'progress', project: 'weft', ...(req !== undefined && { req }), job: { id: 'job_1', kind: 'eval_open', on: { work: 'u1' }, steps: [{ key: 'step.reading_change', state: 'now' }], age_ms: 500, ...rest } };
};
const failedWith = (why: string) => ({ end: { ok: false, why } });

describe('the time a wait has taken', () => {
  it('reads m:ss, and shows only past a few seconds', () => {
    expect(W.elapsed(0)).toBe('0:00');
    expect(W.elapsed(4_200)).toBe('0:04');
    expect(W.elapsed(78_000)).toBe('1:18');
    expect(W.isLong(1_000, 1_000 + W.LONG_AFTER - 1)).toBe(false);
    expect(W.isLong(1_000, 1_000 + W.LONG_AFTER)).toBe(true);
  });
});

describe('an act after a yes', () => {
  it('says its words in the bar while the machine has not answered, and none after', async () => {
    const m = later();
    const going = W.during({ of: 'one', words: words['wait.sealing'], about: 'health endpoint · accepted' }, () => m.answer);
    expect(W.working.value?.words).toBe('Sealing…');
    expect(W.working.value?.about).toBe('health endpoint · accepted');
    m.give({ type: 'ok' });
    await going;
    expect(W.working.value).toBeNull();
  });

  it('runs once: a second press while it works sends nothing', async () => {
    const m = later();
    const asked = vi.fn(() => m.answer);
    const first = W.during({ of: 'one', words: 'Starting codex…', about: 'weft' }, asked);
    expect(await W.during({ of: 'one', words: 'Starting codex…', about: 'weft' }, asked)).toBeNull();
    expect(asked).toHaveBeenCalledTimes(1);
    m.give({ type: 'ok' });
    await first;
  });

  it('leaves any other act free: both are sent, and the bar shows the newest that still works', async () => {
    const [a, b] = [later(), later()];
    const first = W.during({ of: 'start weft codex', words: 'Starting codex…', about: 'weft' }, () => a.answer);
    const second = W.during({ of: 'seal evl_1', words: 'Sealing…', about: '' }, () => b.answer);
    expect(W.working.value?.words).toBe('Sealing…');
    b.give({ type: 'ok' });
    expect(await second).toEqual({ type: 'ok' });
    expect(W.working.value?.words).toBe('Starting codex…');
    a.give({ type: 'ok' });
    await first;
    expect(W.working.value).toBeNull();
  });

  it('keeps why it failed after the bar goes, until the person acts again', async () => {
    vi.useFakeTimers();
    try {
      await W.during({ of: 'one', words: 'Undoing…', about: '' }, () => Promise.resolve({ type: 'error', code: 'refused', message: 'git exited 128' }));
      expect(W.working.value).toBeNull();
      vi.advanceTimersByTime(60_000);
      expect(W.failed.value).toBe('RingFrame said no');
      W.acted();
      expect(W.failed.value).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('says it could not be sent while not connected, rather than nothing', async () => {
    expect(await W.during({ of: 'one', words: 'Resuming…', about: '' }, () => null)).toBeNull();
    expect(W.failed.value).toBe(words['web.why.not_connected']);
    expect(W.working.value).toBeNull();
  });

  it('leaves to its caller a refusal it says elsewhere', async () => {
    await W.during({ of: 'one', words: 'Sending…', about: '' }, () => Promise.resolve({ type: 'error', code: 'not_running', message: 'not running' }), (a) => a.code === 'not_running');
    expect(W.failed.value).toBeNull();
  });
});

describe('a setting saved', () => {
  it('says only what the machine would not take', async () => {
    const m = later();
    const going = W.save(() => m.answer);
    expect(W.failed.value).toBeNull();
    m.give({ type: 'error', code: 'refused', message: 'RingFrame overrides it' });
    await going;
    expect(W.failed.value).toBe('RingFrame said no');
  });
});

describe('a read', () => {
  it('is still coming while not sent or lost with the connection, never empty or failed', () => {
    expect(W.readOf(null, 'work')).toEqual({ got: null, failed: null });
    expect(W.readOf({ type: 'error', code: 'unknown', lost: true, message: 'Not known: the connection closed.' }, 'work')).toEqual({ got: null, failed: null });
  });

  it('gives what it read, or why it failed', () => {
    expect(W.readOf({ type: 'ok', work: { unit: 'u1' } }, 'work')).toEqual({ got: { unit: 'u1' }, failed: null });
    expect(W.readOf({ type: 'error', code: 'refused', message: "seals/seal_01.json is missing" }, 'seal')).toEqual({ got: null, failed: 'RingFrame said no' });
  });
});

describe('an Eval opening', () => {
  it('that fails says why on every device that saw it running, once, until the person acts', () => {
    W.heardProgress(opening());
    W.heardProgress(opening(failedWith('git exited 128')));
    expect(W.failed.value).toBe('RingFrame could not open the Eval: git exited 128');
    W.acted();
    J.welcomed();
    W.heardJobs({ type: 'jobs', project: 'weft', jobs: [opening(failedWith('git exited 128')).job] });
    expect(W.failed.value).toBeNull();
  });

  it('does not say a failure of a job this device never saw running', () => {
    W.heardJobs({ type: 'jobs', project: 'weft', jobs: [opening({ id: 'never-seen', ...failedWith('no') }).job] });
    expect(W.failed.value).toBeNull();
  });
});

describe('an act a job reports', () => {
  it('names the request it sent, so the bar shows that job\'s steps', async () => {
    const m = later();
    const going = W.during({ of: 'one', words: 'Sealing…', about: '' }, () => Object.assign(m.answer, { req: 12 }));
    expect(W.working.value?.req).toBe(12);
    W.heardProgress({ type: 'progress', project: 'weft', req: 12, job: { id: 'job_9', kind: 'seal', on: { work: 'u1' }, steps: [], age_ms: 400 } });
    expect(J.byReq(W.working.value?.req)?.id).toBe('job_9');
    m.give({ type: 'ok' });
    await going;
  });

  it('says why a job this device began failed, once, until the person acts', () => {
    W.heardProgress({ type: 'progress', project: 'weft', req: 3, job: { id: 'job_3', kind: 'send', on: { pane: 2 }, steps: [], age_ms: 4_000, end: { ok: false, why: 'codex never said it got it' } } });
    expect(W.failed.value).toBe('codex never said it got it');
    W.acted();
    W.heardJobs({ type: 'jobs', project: 'weft', jobs: [{ id: 'job_3', kind: 'send', on: { pane: 2 }, steps: [], age_ms: 5_000, end: { ok: false, why: 'codex never said it got it' } }] });
    expect(W.failed.value).toBeNull();
  });

  it('does not say the failure of another device\'s act', () => {
    W.heardProgress({ type: 'progress', project: 'weft', job: { id: 'job_4', kind: 'send', on: { pane: 2 }, steps: [], age_ms: 400 } });
    W.heardProgress({ type: 'progress', project: 'weft', job: { id: 'job_4', kind: 'send', on: { pane: 2 }, steps: [], age_ms: 4_000, end: { ok: false, why: 'no' } } });
    expect(W.failed.value).toBeNull();
  });
});

describe('a folder Weft prepares', () => {
  const prepare = (job: Partial<J.Job> = {}) => ({
    type: 'progress', project: 'studio',
    job: { id: 'job_p', kind: 'prepare', on: {}, steps: [{ key: 'step.prep_checking', state: 'now' }], age_ms: 300, ...job },
  });

  it('says why it failed in amber on every device that saw it running, once, until the person acts', () => {
    W.heardProgress(prepare());
    W.heardProgress(prepare(failedWith('why.git_identity')));
    expect(W.failed.value).toBe(words['wait.could_not_prepare'].replace('{why}', words['why.git_identity']));
    expect(J.preparing('studio')).toBeNull();
    W.acted();
    J.welcomed();
    W.heardJobs({ type: 'jobs', project: 'studio', jobs: [prepare(failedWith('why.git_identity')).job] });
    expect(W.failed.value).toBeNull();
  });

  it('says nothing when it ends well', () => {
    W.heardProgress(prepare());
    W.heardProgress(prepare({ end: { ok: true } }));
    expect(W.failed.value).toBeNull();
    expect(J.preparing()).toBeNull();
  });
});
