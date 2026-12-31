// One agent: its conversation, and on a phone its name, where it is among the
// others, its menu and its own foot.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import { link } from '../machine';
import * as m from '../said';
import { back } from '../nav';
import { w } from '../words';
import { AgentMore } from './AgentMenu';
import { AgentList, AgentName, Dots, paneName, useSwipe } from './Agents';
import { Conversation } from './Conversation';
import { Foot, drops } from './Foot';
import { makingOfAgent } from '../teams';
import { MakingSide, MakingUnder } from './NewTeam';
import { ChildHead, Side, SideKey, reading } from './Side';
import { HeaderPills } from './Status';
import { FailedLine } from './Wait';
import { NotKnown } from './Note';

/** Its conversation, or that of a subagent opened in its place, and what it has running beside it. `pane`: the one it is in, none on a phone. */
function Talk({ agent, pane }: { agent: string; pane: number | null }) {
  const child = reading(agent, pane);
  return (
    <>
      {child && <ChildHead agent={agent} pane={pane} child={child} />}
      <div class="pane-wrap" {...(child ? {} : drops(agent))}>
        <Conversation key={child ? `${agent} ${child.id}` : agent} agent={agent} wide={pane !== null} child={child ?? undefined} />
        <Side agent={agent} pane={pane} />
      </div>
    </>
  );
}

/** In a desktop's pane, under `head`, its tab bar; a press in it calls `onPick`. */
export function AgentPane({ machine, agent, pane, onPick, head }: { machine: Machine; agent: string; pane: number; onPick: () => void; head: ComponentChildren }) {
  // A pane that makes or changes a team has the team beside it.
  const making = makingOfAgent(agent);
  return (
    <div class="app agent agent--wide" style={{ height: '100%' }} onPointerDownCapture={onPick}>
      {head}
      {making ? (
        <div class="making">
          <div class="making-pane"><Talk agent={agent} pane={pane} /></div>
          <MakingSide machine={machine.id} project={making.project} making={making.making} />
        </div>
      ) : <Talk agent={agent} pane={pane} />}
    </div>
  );
}

/** A phone's page of an agent. */
export function Agent({ machine, agent }: { machine: Machine; agent: string }) {
  const a = [...m.agents.value, ...m.judges.value].find((x) => x.agent === agent);
  const [list, setList] = useState(false);
  const swipe = useSwipe(machine.id, agent);
  const making = makingOfAgent(agent);
  return (
    <div class="app agent">
      {/* A swipe on the header or the dots moves to the next agent or the previous one. */}
      <div class="agent-head" {...swipe}>
        <div class="appbar">
          <button class="back" type="button" onClick={back}>{w('web.back.tree')}</button>
          <span class="agent-name-at"><AgentName agent={a} onOpen={() => setList(true)} /></span>
          {link.value !== 'connected' && <HeaderPills machine={machine} />}
          <SideKey agent={agent} pane={null} />
          <AgentMore machine={machine.id} agent={agent} />
        </div>
        <Dots open={agent} />
      </div>
      <NotKnown />
      {list && <AgentList machine={machine.id} open={agent} onClose={() => setList(false)} />}
      <Talk agent={agent} pane={null} />
      {making && <MakingUnder machine={machine.id} project={making.project} making={making.making} />}
      {/* A subagent takes no words: its agent does. */}
      {!reading(agent, null) && <Foot key={agent} agent={agent} wide={false} />}
    </div>
  );
}
