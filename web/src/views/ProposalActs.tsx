// Drop, Test and Save of a change a team's coach proposes.
import { useState } from 'preact/hooks';
import { weaveAct } from '../teams';
import { w } from '../words';
import { useBusy } from './Busy';
import { Confirm } from './Confirm';
import { Sign } from './Icon';

/** What the person may do with a change that waits: let it go, once they confirm it, try it in a test round, keep it.
 * `said` is told why one failed; `answered`, that it was let go or kept. */
export function ProposalActs({ project, proposal, said, answered }: { project: string; proposal: { id: string; testing: boolean }; said: (why: string | null) => void; answered?: () => void }) {
  // Test and Save wait for Weft's answer; Save says why it failed beside it.
  const b = useBusy(`${project} ${proposal.id}`);
  const [sure, setSure] = useState(false);
  // Its Proceed waits, and says why it was refused.
  const drop = async () => {
    const why = await weaveAct(project, 'drop_proposal', proposal.id);
    if (why) return why;
    setSure(false);
    said(null);
    answered?.();
    return null;
  };
  const test = async () => {
    const why = await b.press('test', () => weaveAct(project, 'test_proposal', proposal.id));
    if (why !== undefined) said(why);
  };
  const save = async () => {
    said(null);
    if ((await b.press('accept', () => weaveAct(project, 'accept', proposal.id))) === null) answered?.();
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
