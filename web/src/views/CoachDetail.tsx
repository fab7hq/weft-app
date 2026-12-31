// What opens from a coach's page: each time one kind of thing went wrong, and
// what one of its changes does to the team's files.
import type { Machine } from '../api';
import { back, go } from '../nav';
import { failed } from '../waits';
import type { Edit } from '../teamview';
import { coachOf } from '../coach';
import { titleOf } from '../teamread';
import { fill, w } from '../words';
import { CoachScreen } from './Coach';
import { useBusy } from './Busy';
import { Sign } from './Icon';
import { Page, Row } from './Page';
import { ProposalActs } from './ProposalActs';
import { saidBy } from './TeamWork';
import { teamOn, viewOf, weaveAct } from '../teams';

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
    const why = await b.press(`undo ${id}`, () => weaveAct(project, 'undo', id));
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
