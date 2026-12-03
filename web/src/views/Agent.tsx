import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Machine } from '../api';
import * as m from '../machine';
import { back, swap } from '../nav';
import { openKeys, said as actSaid } from './Bar';
import { asking } from './Ask';
import { KeyBar } from './Keys';
import { notSetUp } from './Tabs';
import { AgentList, AgentName, Dots, useSwipe } from './Agents';
import { Screen } from './Screen';
import { HeaderPills } from './Status';
import { MessageRow, b64, notLive, refusal } from './Message';
import { fill, w } from '../words';
import { failed } from '../waits';
import { PaneOpening } from './Wait';
import { Conversation, ViewSwitch, view } from './Conversation';
import { MakingSide, MakingUnder, makingOfAgent } from './NewTeam';

/**
 * One agent. On a desktop, `embedded` beside the tree under `head`, its
 * pane's tab bar; of several panes (`side`), `current` is the pane you are
 * in, and a press in another calls `onPick`.
 */
export function Agent({ machine, agent, embedded = false, current = true, onPick, head, side = false }: { machine: Machine; agent: string; embedded?: boolean; current?: boolean; onPick?: (e: PointerEvent) => void; head?: ComponentChildren; side?: boolean }) {
  // A judge opens here too, to be watched.
  const a = [...m.agents.value, ...m.judges.value].find((x) => x.agent === agent);
  // Nothing goes to an agent that has ended.
  const live = m.link.value === 'connected' && Boolean(a?.running);
  const box = useRef<HTMLDivElement>(null);
  const [history, setHistory] = useState<string | null>(null);
  // At the top of the history, with nothing older to read (M3.6).
  const [top, setTop] = useState(false);
  // The key the agent's harness reads its own history with, as the machine names it.
  const [transcript, setTranscript] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  // On a phone, the list of agents over the view.
  const [list, setList] = useState(false);
  const swipe = useSwipe(machine.id, agent);

  // Why nothing went, as the desktop app says it (M10.2); the next press clears it.
  const [mine, setSaid] = useState<string | null>(null);
  // An act's why, on a phone, where no tree bar is drawn to say it.
  const said = mine ?? (embedded ? null : actSaid.value ?? failed.value);
  // A key, from the key bar, the answer strip or the screen: its refusal is said here.
  /** Send keys; the promise settles once the machine has answered. */
  const key = (bytes: number[]) => {
    setSaid(null);
    if (!live) return setSaid(notLive(a));
    return m.request({ type: 'keys', agent, bytes: b64(bytes) })?.then((r) => setSaid(refusal(r)));
  };
  const showHistory = async () => {
    const answer = await m.request({ type: 'read', agent, what: 'history' });
    // Why it could not be read is said where a key's why is.
    if (answer?.type === 'error' && answer.lost !== true) return setSaid(fill('wait.could_not_read', { why: String(answer.message ?? answer.code) }));
    if (answer?.type !== 'ok') return;
    setTranscript(typeof answer.transcript === 'string' && answer.transcript ? answer.transcript : null);
    setHistory(String(answer.text ?? ''));
  };

  // On a desktop the bar's Keys send here.
  useEffect(() => {
    if (!embedded || !current) return;
    openKeys.value = key;
    return () => {
      // Of two side by side, the other may have taken them already.
      if (openKeys.value === key) openKeys.value = null;
    };
  });

  const wide = embedded;
  const talk = view.value === 'conversation';
  // The key bar is only under Terminal (M12.1).
  const keys = typing || (!wide && !talk && Boolean(a?.running));
  const unset = a?.running && notSetUp(a);
  // A pane that makes or changes a team: the team beside it on a desktop, under it on a phone (20.5, 20.6).
  const making = a?.running ? makingOfAgent(agent) : null;
  const content = talk ? (
    // Conversation, of a running agent or one that has ended alike.
    <div class="pane-wrap">
      {!wide && <ViewSwitch wide={false} />}
      <PaneOpening agent={a} />
      <Conversation key={agent} agent={agent} wide={wide} />
    </div>
  ) : a?.running ? (
    <div class="pane-wrap">
      {!wide && <ViewSwitch wide={false} />}
      <PaneOpening agent={a} />
      <Screen agent={agent} current={current} bars={!embedded} history={history} onHistory={() => void showHistory()} onTop={() => setTop(true)} onLive={() => (setHistory(null), setTop(false))} onKey={key} box={box} />
      {history !== null && top && (
        // The top of what Weft holds: whose history it is, as the desktop app says it (M3.6).
        <p class="pane-said" role="status">
          {transcript ? fill('web.agent.own_history', { harness: a.harness, key: transcript }) : fill('web.agent.nothing_scrolled', { harness: a.harness })}
        </p>
      )}
      {unset && (
        // The agent runs; nothing it does is recorded (M3.8).
        <p class="pane-said">{`${fill('why.not_set_up', { harness: a.harness })} ${fill('web.why.set_up_on', { machine: machine.name })}`}</p>
      )}
    </div>
  ) : (
    // Its pane closed, as the desktop app's does; its work stays on the tree,
    // which a desktop has beside it (D3.7). Its Conversation is a switch away (M3.7).
    <>
      {!wide && <div class="ended-switch"><ViewSwitch wide={false} /></div>}
      <div class="ended">
        {a && <p class="ended-said">{fill('agent.ended', { harness: a.harness })}</p>}
        {!wide && <button class="tree-act" type="button" onClick={() => swap({ name: 'tree', machine: machine.id })}>{w('web.agent.back')}</button>}
      </div>
    </>
  );
  return (
    <div class={wide ? 'app agent agent--wide' : 'app agent'} style={embedded ? { height: '100%' } : undefined} onPointerDownCapture={onPick}>
      {!embedded && (
        // The header and the dots: a swipe on them moves to the next agent or the previous one.
        <div class="agent-head" {...swipe}>
          <div class="appbar">
            <button class="back" type="button" onClick={back}>{w('web.back.tree')}</button>
            <span class="agent-name-at">
              <AgentName agent={a} onOpen={() => setList(true)} />
            </span>
            {m.link.value !== 'connected' && <HeaderPills machine={machine} />}
            {/* Ask into this agent (M3.11). */}
            <button class="tree-act appbar-ask" type="button" onClick={() => (asking.value = { agent, project: a?.project })}>
              {w('act.ask')}
            </button>
          </div>
          <Dots open={agent} />
        </div>
      )}
      {!embedded && list && <AgentList machine={machine.id} open={agent} onClose={() => setList(false)} />}
      {embedded && head}
      {making && wide ? (
        <div class="making">
          <div class="making-pane">{content}</div>
          <MakingSide machine={machine.id} project={making.project} making={making.making} />
        </div>
      ) : content}
      {making && !wide && <MakingUnder machine={machine.id} project={making.project} making={making.making} />}
      {/* On a phone the agent's own message row; on a desktop one under the panes (D15.1), and here only a key's why. */}
      {!wide ? (
        <MessageRow agent={agent} wide={false} said={said} clear={() => setSaid(null)} onTyping={setTyping} keys={keys} />
      ) : (
        said && (
          <div class="message-foot message-foot--said">
            <p class="tree-said message-said" role="status">{said}</p>
          </div>
        )
      )}
      {keys && (
        // On a phone, always under the message row (M3.11); on a tablet, on
        // top of the on-screen keyboard while the message box has focus (§6).
        // A tap on it must not take the focus, or the keyboard would close.
        <div class={typing ? 'keys-on-keyboard' : 'keys-on-keyboard keys-at-rest'} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
          <KeyBar send={key} />
        </div>
      )}
    </div>
  );
}
