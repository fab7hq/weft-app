// The team's coach: its conversation, where the person asks it for any change
// to the team; beside it on a desktop, under it on a phone, what went wrong
// since its last round, the change it proposes with Drop, Test and Save, and
// every change it made with Undo.
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { back, go } from '../nav';
import { agentOfPane, coachOf, titleOf } from '../weave';
import { fill, w } from '../words';
import { Conversation } from './Conversation';
import { Foot } from './Foot';
import { Sign } from './Icon';
import { viewOf } from './Weave';

export function CoachScreen({ machine, project, weave, wide }: { machine: Machine; project: string; weave: string; wide: boolean }) {
  const view = viewOf(project, weave);
  const c = view ? coachOf(view, (item) => view.items?.[item]?.title ?? null, Date.now()) : null;
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const doing = async (key: string, act: string, id: string) => {
    setBusy(key);
    setSaid(null);
    const why = await m.weaveAct(project, act, id);
    setBusy(null);
    if (why) setSaid(why);
  };
  const agent = c?.pane != null ? agentOfPane(m.agents.value, project, c.pane) : null;
  const title = titleOf(weave);
  const state = c?.state && <span class="team-standing good">{`● ${w(`team.${c.state}`)}`}</span>;
  const btn = (key: string, label: string, act: string, id: string, primary = false, off = false) => (
    <button type="button" class={`${primary ? 'team-btn team-btn--go' : 'team-btn'}${off ? ' team-btn--off' : ''}`} aria-busy={busy === key || undefined} onClick={() => !off && void doing(key, act, id)}>{label}</button>
  );
  const side = c && (
    <div class="coach-side">
      {said && <p class="team-said" role="alert">{said}</p>}
      <div class="team-sec">{c.since}</div>
      <div class="coach-box">
        {c.wrong.length === 0 && <div class="coach-ln"><span class="coach-text faint">{w('team.nothing_wrong')}</span></div>}
        {c.wrong.map((x, i) => (
          <button key={i} type="button" class={i === 0 && x.count !== null ? 'coach-ln coach-ln--big' : 'coach-ln'} onClick={() => x.item && go({ name: 'team_work', machine: machine.id, project, weave, item: x.item })}>
            <span class="coach-text">{x.title}<small>{x.about}</small></span>
            <span class="coach-n">{x.count ?? ''}</span>
          </button>
        ))}
      </div>
      {c.proposal && (
        <>
          <div class="team-sec">{w('team.proposed')}</div>
          <div class="coach-box coach-change">
            <span>{c.proposal.line}</span>
            {c.proposal.files.length > 0 && <span class="coach-files">{c.proposal.files.join(' · ')}</span>}
            <div class="coach-acts">
              <Sign icon="bin" label={w('team.drop')} aria-busy={busy === 'drop' || undefined} onClick={() => void doing('drop', 'drop_proposal', c.proposal!.id)} />
              {btn('test', w(c.proposal.testing ? 'team.testing_button' : 'team.test'), 'test_proposal', c.proposal.id, false, c.proposal.testing)}
              {btn('save', w('team.save'), 'accept', c.proposal.id, true)}
            </div>
          </div>
        </>
      )}
      {c.changes.length > 0 && (
        <>
          <div class="team-sec">{w('team.changes')}</div>
          <div class="coach-box">
            {c.changes.map((x) => (
              <div key={x.commit} class="coach-ln">
                <span class={x.undone ? 'coach-text dim' : 'coach-text'}>{x.line}<small>{x.about}</small></span>
                {!x.undone && <Sign icon="undo" label={w('team.undo')} aria-busy={busy === x.commit || undefined} onClick={() => void doing(x.commit, 'undo', x.commit)} />}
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
      <div class="coach">
        <p class="coach-about">{c?.about}</p>
        {pane}
        {side}
      </div>
    </div>
  );
}
