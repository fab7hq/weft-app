// A team's coach, as its screen shows it: what went wrong, the change it
// proposes, and every change it made.
import { dayOf, dayTime } from './bar';
import { type View, coachState, firstLine, list, num, s, withEffort } from './teamread';
import type { Edit } from './teamview';
import type { Said } from './teamwork';
import { fill, w } from './words';

/** What went wrong of one kind, or one of Weft's own defects the coach named (no kind, no count). */
export interface Wrong {
  title: string;
  about: string;
  count: number | null;
  kind: string | null;
  /** Each time it happened, newest first. */
  cases: Case[];
}

/** One time something went wrong: whom, when and what was said, and the work it was on. */
export interface Case extends Said {
  item: string | null;
  title: string;
}

/** One of the coach's changes: what it did since, and Undo while it is not undone. */
export interface Change {
  commit: string;
  line: string;
  about: string;
  when: string;
  edits: Edit[];
  undone: boolean;
}

/** The coach's screen: its pane, what went wrong since its last round, the change it proposes, and every change. */
export interface CoachScreen {
  name: string;
  /** `coach · Claude Code · learns from what went wrong and your decisions`. */
  about: string;
  pane: number | null;
  state: 'proposing' | 'coaching' | null;
  /** The eyebrow over what went wrong, with since when; and that day. */
  since: string;
  sinceDay: string;
  wrong: Wrong[];
  /** The change waiting for Save, `testing` while a test round of it runs. */
  proposal: { id: string; line: string; when: string; edits: Edit[]; testing: boolean } | null;
  /** Newest first. */
  changes: Change[];
}

/** A team's coach, as its screen shows it. */
export function coachOf(view: View, title: (item: string) => string | null, now: number,
  offset: number = -new Date(now).getTimezoneOffset() * 60_000): CoachScreen {
  const c = view.coach ?? {};
  const row = list(view.rows?.rows).find((r) => r.kind === 'coach') ?? {};
  const name = s(row.agent) || s(list(view.agents).find((a) => a.role === 'coach')?.name) || 'coach';
  const day = (at: unknown) => (num(at) ? dayOf(num(at)!, now, offset) : '');
  const time = (at: unknown) => (num(at) ? dayTime(num(at)!, now, offset) : '');
  const newest = (a: { at?: number | null }, b: { at?: number | null }) => (num(b.at) ?? 0) - (num(a.at) ?? 0);
  const sinceDay = day(num(c.round === true ? c.reads_from : c.at));
  const wrong: Wrong[] = list(view.went_wrong).map((g) => {
    const sorted = [...list(g.cases)].sort(newest);
    const cases = sorted.map((x): Case => {
      const item = typeof x.item === 'string' ? x.item : null;
      const on = item ? (title(item) ?? item) : '';
      return { by: s(x.agent), when: time(x.at), text: firstLine(x.text) ?? on, item, title: on };
    });
    // Work sent back is its critic's, not the one it went back to.
    const who = s(sorted[0]?.by) || s(sorted[0]?.agent);
    return { title: fill(`team.kind_${s(g.kind)}`, { agent: who }), about: cases[0]?.text ?? '', count: cases.length, kind: s(g.kind), cases };
  });
  const issues: Wrong[] = list(c.issues).map((x) => ({ title: fill('team.weft_issue', { text: s(x.text) }), about: time(x.at), count: null, kind: null, cases: [] }));
  const card = list(view.cards).find((x) => x?.kind === 'proposal');
  const changes: Change[] = [...list(c.changes)].sort(newest).map((x) => {
    const before: Record<string, number> = x.before ?? {};
    // What it did since, for the kind it aimed at: the one that went wrong most before it.
    const kind = Object.keys(before).sort((a, b) => before[b] - before[a])[0];
    const about = x.undone === true ? fill('team.change_undone', { when: day(x.at), undone: day(x.undone_at) })
      : kind ? fill('team.change_since', { when: day(x.at), kind: w(`team.count_${kind}`), before: String(before[kind]), after: String(x.after?.[kind] ?? 0) })
      : day(x.at);
    return { commit: s(x.commit), line: s(x.line), about, when: time(x.at), edits: [...list(x.edits)], undone: x.undone === true };
  });
  return {
    name,
    about: [name, withEffort(view, name, s(row.app)), w('team.coach_about')].filter(Boolean).join(' · '),
    pane: num(c.pane) ?? num(row.pane),
    state: coachState(view),
    since: sinceDay ? fill('team.went_wrong_since', { when: sinceDay.toUpperCase() }) : w('team.went_wrong'),
    sinceDay,
    wrong: [...wrong, ...issues],
    proposal: card ? { id: s(card.id), line: s(card.line), when: time(card.at), edits: [...list(card.edits)], testing: card.testing === true } : null,
    changes,
  };
}
