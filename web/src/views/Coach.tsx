// The team's coach: its conversation, where the person asks it for any change
// to the team; beside it on a desktop, under it on a phone, what went wrong
// since its last round, the change it proposes with Drop, Test and Save, and
// every change it made with Undo; each opens on its own.
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../said';
import { back, go } from '../nav';
import { coachOf } from '../coach';
import { agentOfPane } from '../teampanes';
import { titleOf } from '../teamread';
import { fill, w } from '../words';
import { useBusy } from './Busy';
import { ProposalActs } from './ProposalActs';
import { Conversation } from './Conversation';
import { Foot } from './Foot';
import { Sign } from './Icon';
import { teamOn, viewOf, weaveAct } from '../teams';
import { opens } from './TeamRows';
import { NotKnown } from './Note';
import { saidHere } from '../refused';

export function CoachScreen({ machine, project, weave, wide }: { machine: Machine; project: string; weave: string; wide: boolean }) {
  const view = viewOf(project, weave);
  const c = view ? coachOf(view, (item) => view.items?.[item]?.title ?? null, Date.now()) : null;
  const [said, setSaid] = useState<string | null>(null);
  const b = useBusy(teamOn(project, weave));
  const undo = async (commit: string) => {
    const why = await b.press(`undo ${commit}`, () => weaveAct(project, 'undo', commit));
    if (why !== undefined) setSaid(saidHere(why));
  };
  const agent = c?.pane != null ? agentOfPane(m.agents.value, project, c.pane) : null;
  const title = titleOf(weave);
  const state = c?.state && <span class="team-standing good">{`● ${w(`team.${c.state}`)}`}</span>;
  const change = (id: string) => opens(() => go({ name: 'coach_change', machine: machine.id, project, weave, id }));
  const side = c && (
    <div class="coach-side">
      {said && <p class="team-said" role="alert">{said}</p>}
      <div class="team-sec">{c.since}</div>
      <div class="coach-box">
        {c.wrong.length === 0 && <div class="coach-ln"><span class="coach-text faint">{w('team.nothing_wrong')}</span></div>}
        {c.wrong.map((x, i) => {
          const said = <><span class="coach-text">{x.title}<small>{x.about}</small></span><span class="coach-n">{x.count ?? ''}</span></>;
          const kind = x.kind;
          return kind === null ? <div key={i} class="coach-ln">{said}</div>
            : <button key={i} type="button" class={i === 0 ? 'coach-ln coach-ln--big' : 'coach-ln'} onClick={() => go({ name: 'coach_wrong', machine: machine.id, project, weave, kind })}>{said}</button>;
        })}
      </div>
      {c.proposal && (
        <>
          <div class="team-sec">{w('team.proposed')}</div>
          <div class="coach-box coach-change" aria-label={c.proposal.line} {...change(c.proposal.id)}>
            <span>{c.proposal.line}</span>
            {c.proposal.edits.length > 0 && <span class="coach-files">{c.proposal.edits.map((e) => e.file).join(' · ')}</span>}
            <div class="coach-acts" onClick={(e) => e.stopPropagation()}><ProposalActs project={project} proposal={c.proposal} said={setSaid} /></div>
          </div>
        </>
      )}
      {c.changes.length > 0 && (
        <>
          <div class="team-sec">{w('team.changes')}</div>
          <div class="coach-box">
            {c.changes.map((x) => (
              <div key={x.commit} class="coach-ln" aria-label={x.line} {...change(x.commit)}>
                <span class={x.undone ? 'coach-text dim' : 'coach-text'}>{x.line}<small>{x.about}</small></span>
                {!x.undone && <Sign icon="undo" class="team-btn is-icon" label={w('team.undo')} aria-busy={b.shows(`undo ${x.commit}`) || undefined} onClick={(e) => (e.stopPropagation(), void undo(x.commit))} />}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
  const pane = (
    <div class="coach-pane">
      {agent && <div class="making-talk"><Conversation key={agent} agent={agent} wide={wide} name={w('team.coach_name')} /><Foot key={`${agent} foot`} agent={agent} wide={wide} coachOf={weave} /></div>}
    </div>
  );
  // On a desktop, a page beside the tree, its ✕ back to the team's.
  if (wide) {
    return (
      <div class="team-sheet">
        <div class="coach coach--wide">
          <div class="team-head">
            <div class="team-head-text">
              <h2>{fill('team.coach_title', { team: title })}</h2>
              <span class="team-sub coach-about">{c?.about}</span>
            </div>
            {state}
            <Sign icon="close" class="icon-act bare" label={w('team.close')} onClick={back} />
          </div>
          <div class="coach-cols">
            {pane}
            {side}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div class="app">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${title}`}</button>
        <h1 class="team-title">{w('team.coach')}</h1>
        {state}
      </div>
      <NotKnown />
      <div class="coach">
        <p class="coach-about">{c?.about}</p>
        {pane}
        {side}
      </div>
    </div>
  );
}
