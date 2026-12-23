// The pages that stand in the agents' place on a desktop, and fill a phone.
import type { Machine } from '../api';
import type { View } from '../nav';
import { CoachScreen } from './Coach';
import { CoachChange, CoachWrong } from './CoachDetail';
import { EvalOpening, EvalView } from './EvalView';
import { PastAsk, PastSeal, PastSession, PastWork } from './History';
import { NewTeamScreen } from './NewTeam';
import { StartPage } from './Start';
import { TeamAgent } from './TeamAgent';
import { TeamWork } from './TeamWork';
import { TeamScreen, TeamSettings } from './Weave';

/** The page a view is, or null for the list and an agent's own. */
export function pageOf(view: View, machine: Machine, wide: boolean) {
  const at = { machine, wide };
  switch (view.name) {
    case 'eval_opening': return <EvalOpening key={view.unit} wide={wide} project={view.project} unit={view.unit} from={view.from} />;
    case 'eval': return <EvalView key={view.eval} {...at} project={view.project} eval={view.eval} at={view.at} />;
    case 'past_session': return <PastSession key={view.session} {...at} project={view.project} session={view.session} />;
    case 'work': return <PastWork key={view.unit} {...at} project={view.project} unit={view.unit} />;
    case 'detail': return <PastAsk key={view.unit} {...at} project={view.project} unit={view.unit} />;
    case 'seal': return <PastSeal key={view.seal} {...at} project={view.project} seal={view.seal} />;
    case 'team': return <TeamScreen key={`${view.project} ${view.weave}`} {...at} project={view.project} weave={view.weave} at={view.at} />;
    case 'team_work': return <TeamWork key={`${view.project} ${view.weave} ${view.item}`} {...at} project={view.project} weave={view.weave} item={view.item} />;
    case 'team_settings': return <TeamSettings key={`${view.project} ${view.weave}`} wide={at.wide} project={view.project} weave={view.weave} />;
    case 'coach': return <CoachScreen key={`${view.project} ${view.weave}`} {...at} project={view.project} weave={view.weave} />;
    case 'coach_wrong': return <CoachWrong key={`${view.project} ${view.weave} ${view.kind}`} {...at} project={view.project} weave={view.weave} kind={view.kind} />;
    case 'coach_change': return <CoachChange key={`${view.project} ${view.weave} ${view.id}`} {...at} project={view.project} weave={view.weave} id={view.id} />;
    case 'team_agent': return <TeamAgent key={`${view.project} ${view.weave} ${view.agent}`} wide={at.wide} project={view.project} weave={view.weave} agent={view.agent} />;
    case 'new_team': return <NewTeamScreen key={`${view.project} ${view.weave ?? ''}`} {...at} project={view.project} weave={view.weave} />;
    case 'start': return <StartPage key={view.project} {...at} from={view.from} harness={view.harness} project={view.project} />;
    default: return null;
  }
}
