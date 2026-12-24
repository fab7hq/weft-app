// What an Eval of fix login found, its questions for the Seal, and what
// History lists, as the machine sends them.
import type { EvalPage, Past, Reads, Session } from './fake-machine';

/** An Eval's page as the machine answers it: its view, and how its work, its Eval and its Seal stand. */
const SCOPE = 'claude’s work to 11:24 · 3 files';
export const FOUND = '5 to look at, 1 not checked';
export const headOf = (more: Record<string, unknown> = {}) => ({ n: 1, scope: SCOPE, agent: 'finished 11:24', eval: FOUND, reading: false, seal: 'none yet', may_seal: true, may_undo: false, not_read: [], ...more });

/** One item of an Eval, as the machine sends it. */
export const item = (key: string, kind: 'before' | 'look' | 'unsettled' | 'unchecked' | 'settled', text: string, more: Record<string, unknown> = {}) => ({
  key, kind, text, count: 1, dots: [] as boolean[], again: false, head: '', big: text, why: [] as string[], sure: '', said: null as string | null, check: null as string | null,
  windows: [] as string[], reads: [] as { who: string; said: string }[], ...more,
});

/** The items of fix login's Eval: what to look at, what was not checked, then what is settled. */
export const ITEMS = [
  item('c|sel_1/d2', 'before', 'Asked before · remembers the last email', {
    head: 'Asked before · not sure at your Seal of 10 Nov', big: 'The sign-in page remembers the last email address typed on this device.',
    why: ['When you sealed this work on 10 Nov you weren’t sure you wanted this, so it comes back to you. The change still does it. Your Seal asks about it again.'],
    windows: ['w_form'],
  }),
  item('w|w_sess', 'look', 'Sessions end after 1 hour, not 24', {
    dots: [true, true], head: 'To look at', big: 'Signed-in sessions end after 1 hour instead of 24.',
    why: ['The agent didn’t mention it, and your messages don’t cover it.'], sure: 'read twice, both agree', windows: ['w_sess'],
    reads: [{ who: 'First read', said: 'Signed-in sessions end after 1 hour instead of 24.' }, { who: 'Second read', said: 'Sessions are cut to an hour.' }],
  }),
  item('r|ask_2/f0', 'look', 'Staying signed in is not in the change', {
    dots: [true], head: 'To look at', big: 'Staying signed in on this device is not in the change.',
    why: ['You asked for it in your second message.', 'What is missing: a remembered session'], sure: 'read once',
    reads: [{ who: 'First read', said: 'no unit keeps the session past the browser closing' }],
  }),
  item('w|w_log', 'look', 'The typed email goes into the server log', {
    dots: [true, true], head: 'To look at · against your decision of 3 Nov', big: 'A failed sign-in now writes the email address that was typed into the server log.',
    why: ['It goes against your decision of 3 Nov: when you sealed audit log, you said you didn’t want emails in the logs. Your messages don’t mention it either.'],
    sure: 'read twice, both agree', said: 'Failed sign-ins are now logged with the email so we can spot attacks.', windows: ['w_log'],
    reads: [{ who: 'First read', said: 'The email typed is logged on a failed sign-in.' }, { who: 'Second read', said: 'Emails go into the server log.' }],
  }),
  item('r|ask_1/f0', 'unsettled', '“Show an error” — the reads differ', {
    dots: [false, false, false], head: 'Could not settle', big: 'A wrong password shows an error.',
    why: ['The reads differ on what you meant by “show an error”: a short message under the password field, or a pop-up that has to be closed. Your Seal asks what you meant.'],
    sure: 'read three times, the reads differ', check: 'What would settle it: type a wrong password on the sign-in page and see what appears.', windows: ['w_form'],
    reads: [
      { who: 'First read', said: 'Can’t tell: a message appears under the field, but you may have meant a pop-up.' },
      { who: 'Second read', said: 'The change adds a short message under the password field, which is one way to show an error.' },
      { who: 'Third read', said: 'Can’t tell: nothing says which kind of error you wanted.' },
    ],
  }),
  item('n|signed_out', 'unchecked', 'What people see when signed out', {
    head: 'Not checked', why: ['No test covers that page, and no line of the change shows it.'],
  }),
  item('r|ask_1/f1', 'settled', 'Sign-in button off while it sends', {
    dots: [true], head: 'Settled', big: 'The sign-in button is off while it sends.', sure: 'read once',
    reads: [{ who: 'First read', said: 'disabled while sending' }],
  }),
  item('settled|explained', 'settled', '11 other changes your messages explain', {
    count: 11, head: 'Settled', why: ['Each was read as something you asked for, or as following from it.'],
  }),
];


/** fix login's Eval view, closed: its items and the lines they point at. */
export const VIEW = {
  eval_id: 'evl_1', title: 'fix login', closed: true, headline: '5 things to look at · 12 settled', waiting: false, items: ITEMS, progress: null,
  lines: {
    w_sess: { path: 'src/auth/session.ts', lines: [
      { n: 10, text: ' export const SESSION = {', lit: false },
      { n: 11, text: '   cookie: "sid",', lit: false },
      { n: 12, text: '-  maxAgeHours: 24,', lit: false },
      { n: 12, text: '+  maxAgeHours: 1,', lit: true },
      { n: 13, text: '+  rolling: false,', lit: true },
      { n: 14, text: ' };', lit: false },
      { n: 15, text: ' ', lit: false },
      { n: 16, text: ' export function newSession(user) {', lit: false },
    ] },
    w_log: { path: 'src/auth/login.ts', lines: [
      { n: 41, text: '   if (!ok) {', lit: false },
      { n: 42, text: '+    log.warn("failed sign-in", { email });', lit: true },
      { n: 43, text: '     return fail();', lit: false },
      { n: 44, text: '   }', lit: false },
    ] },
    w_form: { path: 'src/ui/SignIn.tsx', lines: [
      { n: 18, text: '   <input name="email" defaultValue={last} />', lit: true },
      { n: 19, text: '   <input name="password" type="password" />', lit: false },
      { n: 20, text: '+  {error && <p class="error">{error}</p>}', lit: true },
    ] },
  },
};

/** An Eval of fix login that ended with nothing read. */
export const FAILED_VIEW = {
  ...VIEW, headline: '', items: [], lines: {},
  failed: { reader: 'Claude Code', refused: true, lines: 10_412, said: ['Claude Code answered, but its answers did not match the files.', 'It had 10,412 lines to read.'] },
};

/** An Eval of a change that took two checks out of a test. */
export const REMOVED_VIEW = {
  ...VIEW, headline: '1 thing to look at · 1 settled',
  items: [
    item('gone|uptime.test.js', 'look', '2 checks removed from uptime.test.js', { gone: ['expect(rows).toHaveLength(3)', "expect(rows[0].day).toBe('2026-12-01')"], head: 'To look at · seen in the change', big: '2 checks were removed from uptime.test.js.' }),
    item('r|1', 'settled', 'Export the uptime as CSV'),
  ],
};

/** fix login's Eval with a change against a rule of the project, and one a rule
 * settled at an earlier Eval that has changed since, shown alone among the settled. */
export const RULED = {
  ...VIEW, headline: '4 things to look at · 13 settled',
  items: [
    ITEMS[1], ITEMS[2],
    item('w|w_log', 'look', 'Against a rule · the typed email is logged', {
      dots: [true, true], head: 'Against a rule of this project', big: 'The email typed at sign-in is written to the server log.',
      why: ['Nothing you asked for says to, and a rule of this project says not to. Your Seal asks about it.'],
      sure: 'read twice, both agree', windows: ['w_log'],
      rule: { label: 'AGENTS.md', quote: 'Never write a person’s email or password to a log.' },
    }),
    ITEMS[4], ITEMS[5], ITEMS[6],
    item('ruled|evl_1|src/auth/retention.ts', 'settled', 'Failed sign-ins kept 90 days · its rule has changed', {
      dots: [true, true], head: 'Settled · by a rule that has changed since', big: 'Failed sign-ins are kept for 90 days.',
      why: ['At your Eval of 10 Nov a rule of this project explained it. That rule has changed since, so it may not explain it now.'],
      sure: 'read twice, both agree', windows: ['w_keep'],
      rule: { label: 'docs/security.md, as it was on 10 Nov', quote: 'Keep failed sign-ins for 90 days.' },
    }),
    ITEMS[7],
  ],
  lines: {
    ...VIEW.lines,
    w_keep: { path: 'src/auth/retention.ts', lines: [
      { n: 7, text: ' export const RETENTION = {', lit: false },
      { n: 8, text: '+  failedSignInsDays: 90,', lit: true },
      { n: 9, text: ' };', lit: false },
    ] },
  },
};

/** The steps of a running Eval, each done, under way or still to come. */
const steps = (lights: ('done' | 'now' | 'next')[], names: string[]) => names.map((name, i) => ({ name, light: lights[i] }));

/** fix login's Eval before its first read is in: only the question carried from an earlier Seal. */
export const RUNNING = {
  ...VIEW, closed: false, headline: '', waiting: true, items: ITEMS.slice(0, 1), lines: {},
  progress: {
    arcs: ['now', 'next', 'next'], label: '1st read', note: 'reading',
    steps: steps(['done', 'now', 'next', 'next'], ['What you asked', 'Reading the change, all of it at once', 'Reading again where unsure, if needed', 'Questions for your Seal, if needed']),
    tests: ['npm test is running'],
  },
};

/** Its first read in, the second under way: two items are read again. */
export const STILL = {
  ...RUNNING, waiting: false,
  items: [
    ITEMS[0],
    { ...ITEMS[1], dots: [], again: true },
    ITEMS[2],
    { ...ITEMS[3], dots: [true] },
    { ...ITEMS[4], text: '“Show an error” — the first read can’t tell', dots: [], again: true },
    ITEMS[5], ITEMS[6], ITEMS[7],
  ],
  progress: {
    ...RUNNING.progress, arcs: ['done', 'now', 'next'], label: '2nd read',
    steps: steps(['done', 'done', 'now', 'next'], ['What you asked', 'Read the change', 'Reading again where unsure', 'Questions for your Seal, if needed']),
  },
};

/** The Seal's five questions. */
export const SEAL_QUESTIONS = [
  { id: 'q1', ask: 'did_you_want', behaviour: 'A failed sign-in now writes the typed email address into the server log.',
    why: 'You said no to this before, and this change brings it back.', against: { decision: 'sel_0/d1', seal: 'sel_0', date: '2026-11-03' } },
  { id: 'q2', ask: 'did_you_want', behaviour: 'The sign-in page remembers the last email address typed on this device.',
    why: 'You weren’t sure last time, so it’s asked again.', asked_before: { decision: 'sel_1/d1', seal: 'sel_1', date: '2026-11-10' } },
  { id: 'q3', ask: 'did_you_want', behaviour: 'Signed-in sessions now end after 1 hour instead of 24 hours.', why: 'No request asked for it.' },
  { id: 'q4', ask: 'still_want', behaviour: 'Staying signed in on this device after the browser closes.', why: 'You asked for it; the change does not do it yet.' },
  { id: 'q5', ask: 'what_did_you_mean', behaviour: 'What you meant by “show an error”.', why: 'It can be read two ways.' },
];
/** The same five, the third against a rule of the project and the fourth a decision asked again since its file changed. */
export const RULED_QUESTIONS = [
  SEAL_QUESTIONS[0], SEAL_QUESTIONS[1],
  { id: 'q3', ask: 'did_you_want', behaviour: 'The email typed at sign-in is written to the server log.', why: 'Nothing you asked for says to.',
    rules: [{ source: './AGENTS.md@3f2a9c1', quote: 'Never write a person’s email or password to a log.' }] },
  { id: 'q4', ask: 'did_you_want', behaviour: 'A session ends after 1 hour without activity.', why: 'You decided this before.',
    asked_before: { decision: 'sel_1/d2', seal: 'sel_1', date: '2026-11-03', answer: 'wanted', stale: true, changed: ['src/session.rs'] } },
  SEAL_QUESTIONS[4],
];
/** The same five, the fifth with the two ways it can be read. */
export const MEANT_QUESTIONS = [
  ...SEAL_QUESTIONS.slice(0, 4),
  { ...SEAL_QUESTIONS[4], readings: ['A short message under the field, in red.', 'A banner across the top of the page.'] },
];
/** claude, whose work it is. */
const AGENT = '3f9a1c07b2de-0';
export const EVAL: EvalPage = { view: VIEW, head: headOf(), agent: AGENT };
export const RUNNING_EVAL: EvalPage = { view: RUNNING, head: headOf({ eval: 'reading', reading: true, may_seal: false }), agent: AGENT };
export const STILL_EVAL: EvalPage = { ...RUNNING_EVAL, view: STILL };
export const RULED_EVAL: EvalPage = { ...EVAL, view: RULED };

/** Each Eval with how it came out, and one an earlier Weft made read whole. */
export function pastReads(at: (h: number, m: number, back: number) => number): Reads {
  const row = (id: string, title: string, by: string, when: number, decided: string, found: number | null): Past => ({ id, earlier: id.startsWith('ask_'), title, by, at: when, decided, found: found === null ? null : found ? `${found} found` : 'nothing found', clean: found === 0 });
  const ask = { unit: 'ask_3', title: 'Add a health endpoint that reports the build number', harness: 'codex' };
  const session: Session = { session: '0199c1d4-2b3c-7d4e-9f50-61a2b3c4d5e6', harness: 'codex', state: 'ended', turn: null, title: 'health endpoint', started: at(10, 50, 36), at: at(11, 32, 36), resumable: true, asks: 2, agent: null };
  return {
    units: {
      ask_3: {
        unit: 'ask_3', title: 'health endpoint', harness: 'codex', status: { state: 'sealed', decision: 'rejected' }, aside: 'codex · Oct 25',
        steps: [
          { step: 'ask', ...ask, follow_up: false, aside: 'codex · sent 10:52' },
          { step: 'ask', unit: 'ask_5', title: 'Return 503 while the database is down', follow_up: true, aside: 'codex · sent 11:04' },
          { step: 'eval', eval: 'evl_0', n: 2, report: { faults: 1, cannot_settle: 0, declared: 0, against_decisions: 0 }, aside: 'read 11:20 · 1 thing to look at · 4 settled' },
          { step: 'seal', seal: 'sel_1', n: 1, decision: 'rejected', reason: 'broke something', aside: '11:32 · by you' },
        ],
      },
    },
    details: {
      ask_3: { ...ask, ask: { state: 'DONE', aside: 'asked 2026-10-25 10:52 · sent', lines: ['You asked:', 'Add a health endpoint that reports the build number', 'The prompt codex composed:', 'Implement /health: read BUILD_NUMBER …', 'How it was sent:', 'sent · word for word'] }, session },
    },
    evals: {}, earlier: {}, reviews: {}, questions: { evl_1: SEAL_QUESTIONS },
    seals: {
      sel_1: { seal: 'sel_1', n: 1, decision: 'rejected', at: at(11, 32, 36), eval: { eval: 'evl_0', n: 2, report: { faults: 1, cannot_settle: 0, declared: 0, against_decisions: 0 } }, receipt: 'sel_1', holds: true, broken: [], asks: [ask] },
    },
    past: {
      weft: {
        evals: [row('evl_9', 'login redirect', 'claude', at(8, 40, 0), 'accepted', 0), row('evl_8', 'Round · Nov 28', 'game research', at(9, 0, 1), 'accepted', 1), row('evl_7', 'retry the upload', 'codex', at(15, 0, 3), 'no decision', 2), row('evl_6', 'sort the settings', 'codex', at(9, 0, 4), 'stopped', null), row('ask_3', 'health endpoint', 'codex', at(10, 52, 36), 'rejected · broke something', 1), row('ask_6', 'build number', 'codex', at(9, 0, 36), 'accepted', 0), row('ask_7', 'telemetry opt-out', 'claude', at(9, 0, 38), 'accepted', 0), row('ask_8', 'dark mode tokens', 'claude', at(9, 0, 40), 'rejected · wrong approach', 1)],
      },
    },
  };
}
