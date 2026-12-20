// One agent: its conversation, and on a phone its name, where it is among the
// others, its menu and its own foot.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { back } from '../nav';
import { w } from '../words';
import { AgentMore } from './AgentMenu';
import { AgentList, AgentName, Dots, paneName, useSwipe } from './Agents';
import { Conversation } from './Conversation';
import { Foot, Letter } from './Foot';
import { MakingSide, MakingUnder, makingOfAgent } from './NewTeam';
import { HeaderPills } from './Status';
import { FailedLine, PaneOpening } from './Wait';

const Talk = ({ agent, wide }: { agent: string; wide: boolean }) => (
  <div class="pane-wrap">
    <PaneOpening agent={[...m.agents.value, ...m.judges.value].find((x) => x.agent === agent)} />
    <Conversation key={agent} agent={agent} wide={wide} />
  </div>
);

/** In a desktop's pane, under `head`, its tab bar; a press in it calls `onPick`. */
export function AgentPane({ machine, agent, onPick, head }: { machine: Machine; agent: string; onPick: () => void; head: ComponentChildren }) {
  // A pane that makes or changes a team has the team beside it.
  const making = makingOfAgent(agent);
  return (
    <div class="app agent agent--wide" style={{ height: '100%' }} onPointerDownCapture={onPick}>
      {head}
      {making ? (
        <div class="making">
          <div class="making-pane"><Talk agent={agent} wide /></div>
          <MakingSide machine={machine.id} project={making.project} making={making.making} />
        </div>
      ) : <Talk agent={agent} wide />}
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
          {m.link.value !== 'connected' && <HeaderPills machine={machine} />}
          <AgentMore machine={machine.id} agent={agent} />
        </div>
        <Dots open={agent} />
      </div>
      {list && <AgentList machine={machine.id} open={agent} onClose={() => setList(false)} />}
      <Talk agent={agent} wide={false} />
      {making && <MakingUnder machine={machine.id} project={making.project} making={making.making} />}
      <Foot key={agent} agent={agent} wide={false} />
    </div>
  );
}

/** A phone's inbox of an agent's session. */
export function InboxPage({ agent }: { agent: string }) {
  const a = m.agents.value.find((x) => x.agent === agent);
  const s = m.sessions.value[agent]?.session;
  return (
    <div class="app">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${a ? paneName(a) : ''}`}</button>
        <h1>{w('inbox.title')}</h1>
      </div>
      <div class="mails mails--page">{s?.inbox.map((x) => <Letter key={x.id} agent={agent} s={s} mail={x} />)}</div>
      <FailedLine />
    </div>
  );
}
