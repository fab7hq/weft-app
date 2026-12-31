// One of a team's agents: how it stands, and its file, read only. It is
// changed with Change, by the person's agent.
import { titleOf } from '../teamread';
import { stateOfAgent } from '../teamstands';
import { memberOf } from '../weave';
import { w } from '../words';
import { Markdown } from './Markdown';
import { Page } from './Page';
import { teamNow, viewOf } from '../teams';
import { toneClass } from './TeamRows';

export function TeamAgent({ project, weave, agent, wide }: { project: string; weave: string; agent: string; wide: boolean }) {
  const team = teamNow(project, weave);
  const view = viewOf(project, weave);
  const a = view && memberOf(view, agent);
  const from = titleOf(weave);
  // Taken out of the team since.
  if (!a) return <Page title={agent} status={w('team.file_gone')} from={from} wide={wide} close>{null}</Page>;
  const state = team && stateOfAgent(team, agent);
  return (
    <Page title={a.name} status={state?.said} tone={toneClass(state?.tone ?? 'plain')} aside={[wide ? from : '', a.app].filter(Boolean).join(' · ')} from={from} wide={wide} close>
      <span class="detail-label unit-label">{a.file}</span>
      <div class="convo-text convo-md agent-file"><Markdown text={a.body} /></div>
    </Page>
  );
}
