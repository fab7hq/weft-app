// What opens from a coach's page: each time one kind of thing went wrong, and
// what one of its changes does to the team's files.
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { back, go } from '../nav';
import { failed } from '../waits';
import type { Edit } from '../teamview';
import { coachOf, titleOf } from '../weave';
import { fill, w } from '../words';
import { CoachScreen } from './Coach';
import { useBusy } from './Busy';
import { Confirm } from './Confirm';
import { Sign } from './Icon';
import { Page, Row } from './Page';
import { saidBy } from './TeamWork';
import { teamOn, viewOf } from './Weave';

type Props = { machine: Machine; project: string; weave: string; wide: boolean };

const useCoach = (project: string, weave: string) => {
  const view = viewOf(project, weave);
  return view ? coachOf(view, (item) => view.items?.[item]?.title ?? null, Date.now()) : null;
};

/** What a page of the coach's is of: its team, on a desktop its coach, and when. */
const asideOf = (weave: string, wide: boolean, at: string) => [titleOf(weave), wide ? w('team.coach') : '', at].filter(Boolean).join(' · ');

/** Each time one kind of thing went wrong since the coach's last round, newest first; none left once it read them. */
export function CoachWrong({ machine, project, weave, kind, wide }: Props & { kind: string }) {
  const c = useCoach(project, weave);
  const wrong = c?.wrong.find((x) => x.kind === kind);
  const n = wrong?.cases.length ?? 0;
  const times = n === 0 ? undefined : n === 1 ? w('team.once') : fill('team.times', { n: String(n) });
  const since = c?.sinceDay ? fill('team.since', { at: c.sinceDay }) : '';
  return (
    <Page title={wrong?.title ?? w('team.nothing_wrong')} status={times} tone="dim" aside={asideOf(weave, wide, since)} from={w('team.coach')} wide={wide} close>
      {wrong && (
        <div class="workflow">
          {wrong.cases.map((x, i) => (
            <Row key={i} kind={saidBy(x)} aside={x.title === x.text ? '' : x.title} go={x.item === null ? null : () => go({ name: 'team_work', machine: machine.id, project, weave, item: x.item! })}>{x.text}</Row>
          ))}
        </div>
      )}
    </Page>
  );
}

/** One of the coach's changes, `id` its card or its commit: each file's lines, and what the person may do with it. */
export function CoachChange({ machine, project, weave, id, wide }: Props & { id: string }) {
  const c = useCoach(project, weave);
  const b = useBusy(teamOn(project, weave));
  const proposal = c?.proposal?.id === id ? c.proposal : null;
  const made = c?.changes.find((x) => x.commit === id);
  const x = proposal ?? made;
  // Saved or let go since: the coach's page lists what became of it.
  if (!x) return <CoachScreen machine={machine} project={project} weave={weave} wide={wide} />;
  const [stands, tone] = proposal ? [`● ${w('team.change_proposed')}`, 'good'] : made!.undone ? [`○ ${w('team.change_was_undone')}`, 'faint'] : [`✓ ${w('team.change_saved')}`, 'good'];
  const undo = async () => {
    const why = await b.press(`undo ${id}`, () => m.weaveAct(project, 'undo', id));
    if (why !== undefined) failed.value = why;
  };
  const acts = proposal ? <ProposalActs project={project} proposal={proposal} said={(why) => (failed.value = why)} answered={back} />
    : made!.undone ? null
    : <Sign icon="undo" class="team-btn is-icon" label={w('team.undo')} aria-busy={b.shows(`undo ${id}`) || undefined} onClick={() => void undo()} />;
  return (
    <Page title={x.line} bar={w('team.change')} status={stands} tone={tone} aside={asideOf(weave, wide, x.when)} from={w('team.coach')} wide={wide} close acts={acts}>
      {x.edits.map((e) => <Lines key={e.file} edit={e} />)}
    </Page>
  );
}

const SIGNS: Record<string, string> = { '+': 'good', '-': 'bad' };

function Lines({ edit }: { edit: Edit }) {
  return (
    <>
      <span class="detail-label unit-label">{edit.file}</span>
      <div class="workflow edit-lines">
        {(edit.lines ?? []).map(([sign, text], i) => <div key={i} class={SIGNS[sign] ?? 'dim'}>{`${sign} ${text}`}</div>)}
      </div>
    </>
  );
}

/** What the person may do with a change that waits: let it go, once they confirm it, try it in a test round, keep it.
 * `said` is told why one failed; `answered`, that it was let go or kept. */
export function ProposalActs({ project, proposal, said, answered }: { project: string; proposal: { id: string; testing: boolean }; said: (why: string | null) => void; answered?: () => void }) {
  // Test and Save wait for Weft's answer; Save says why it failed beside it.
  const b = useBusy(`${project} ${proposal.id}`);
  const [sure, setSure] = useState(false);
  // Its Proceed waits, and says why it was refused.
  const drop = async () => {
    const why = await m.weaveAct(project, 'drop_proposal', proposal.id);
    if (why) return why;
    setSure(false);
    said(null);
    answered?.();
    return null;
  };
  const test = async () => {
    const why = await b.press('test', () => m.weaveAct(project, 'test_proposal', proposal.id));
    if (why !== undefined) said(why);
  };
  const save = async () => {
    said(null);
    if ((await b.press('accept', () => m.weaveAct(project, 'accept', proposal.id))) === null) answered?.();
  };
  const off = proposal.testing;
  return (
    <>
      <Sign icon="bin" class="team-btn is-icon" label={w('team.drop')} onClick={() => setSure(true)} />
      <button type="button" class={off ? 'team-btn team-btn--off' : 'team-btn'} aria-busy={b.shows('test') || undefined} onClick={() => !off && void test()}>{w(off ? 'team.testing_button' : 'team.test')}</button>
      <button type="button" {...b.on('accept', 'team-btn team-btn--go')} onClick={() => void save()}>{w('team.save')}</button>
      {b.why('accept')}
      {sure && <Confirm act="drop_change" onProceed={drop} onClose={() => setSure(false)} />}
    </>
  );
}
