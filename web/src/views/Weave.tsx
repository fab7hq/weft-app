// A team: its head with Coach, Settings, Remove, Edit, and Start or Stop, its
// rows, its files and its work, what asks the person a leaf of its work; a draft:
// its head with Remove and Continue, its rows and its files; and its Settings.
// Every act is the machine's: the row's own button is the one confirmation,
// but for Delete and Drop, which ask first.
import { useEffect, useState } from 'preact/hooks';
import type { Machine } from '../api';
import { link } from '../machine';
import * as m from '../said';
import { back, forget, go, ofTeam, still } from '../nav';
import { openAgent, openerOf, openFile, resumeOf, startMaking, teamNow, teamOn, viewOf, weaveAct, weaveVerb } from '../teams';
import { failed } from '../waits';
import { titleOf, type Tone } from '../teamread';
import { headOf, teamRow } from '../teamstands';
import { endedOf, type Seg, type Work } from '../teamwork';
import { earlierOf, type Need, type TeamFile, teamOf } from '../weave';
import { fill, w } from '../words';
import { AgentList, NameButton } from './Agents';
import { type Busied, useBusy } from './Busy';
import { type Asks, Confirm } from './Confirm';
import { Sign } from './Icon';
import { usePick } from './Start';
import { NotKnown } from './Note';
import { TeamRows, opens, toneClass } from './TeamRows';
import { saidHere } from '../refused';

/** FILES of a team's page: each of its files, each opened in the viewer. */
function TeamFiles({ machine, project, files }: { machine: string; project: string; files: TeamFile[] }) {
  return (
    <div class="making-files team-files">
      {files.map((f) => (
        <button key={f.file} type="button" class="making-file" onClick={() => openFile(machine, { project }, f.path)}>
          <span>{f.file}</span>
          <span class="making-file-said dim" aria-hidden="true">›</span>
        </button>
      ))}
    </div>
  );
}

/** An eyebrow over a section, and what sits at its right. */
function Sec({ label, children }: { label: string; children?: preact.ComponentChildren }) {
  return (
    <div class="team-sec">
      <span class="team-sec-label">{label}</span>
      {children}
    </div>
  );
}

/** A word button; one that waits for Weft's answer says so from half a second on (`wait`). */
function Btn({ label, go: primary = false, wait, onClick }: { label: string; go?: boolean; wait?: { b: Busied; key: string }; onClick: () => void }) {
  const own = primary ? 'team-btn team-btn--go' : 'team-btn';
  const at = wait ? wait.b.on(wait.key, own) : { class: own };
  return (
    <button type="button" {...at} onClick={(e) => (e.stopPropagation(), onClick())}>
      {label}
    </button>
  );
}

/** A work's status, amber with its square while it needs the person. */
const statusOf = (x: { status: string; tone: Tone }) => (x.tone === 'amber' && !x.status.startsWith('■') ? `■ ${x.status}` : x.status);

/** What a click on a row of its own opens: what Proceed does is then said by the row. */
const leads = (n: Need) => n.act === 'send' || n.act === 'open' || n.act === 'coach';

/** A run's stage: its steps in the order sent, `›` between them, `·` between those side by side. */
function Stage({ stage }: { stage: Seg[][] }) {
  return (
    <span class="team-wk-stage">
      {stage.map((g, i) => (
        <span key={i}>
          {i > 0 && <b> › </b>}
          {g.map((e, k) => <span key={k}>{k > 0 && <b> · </b>}<span class={toneClass(e.tone)}>{e.text}</span></span>)}
        </span>
      ))}
    </span>
  );
}

/** At a work's end: what was decided on its result, what its Eval found, and when it started. */
function Ended({ x }: { x: Work }) {
  const parts = endedOf(x);
  return parts.length === 0 ? null : <span class="team-when">{parts.map((e, i) => <span key={i} class={e.tone === 'amber' ? 'needs' : ''}>{i > 0 && <span class="faint"> · </span>}{e.text}</span>)}</span>;
}

/** The team's screen, scrolled to the notice `at` names when one does. */
export function TeamScreen({ machine, project, weave, at, wide }: { machine: Machine; project: string; weave: string; at?: string; wide: boolean }) {
  const team = teamNow(project, weave);
  const shown = team !== null;
  useEffect(() => {
    if (!at || !shown) return;
    const it = [...document.querySelectorAll<HTMLElement>('[data-notice]')].find((e) => e.dataset.notice === at);
    it?.scrollIntoView?.({ block: 'center' });
  }, [at, shown]);
  // The staged step opened by a click on its row, with its words as the person changed them.
  const [open, setOpen] = useState<{ id: string; text: string } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  // Start, Continue and each Proceed wait for Weft's answer, and say why one failed beside it.
  const b = useBusy(teamOn(project, weave));
  // What asks first, over the page: Remove, or Drop of a staged step. Its Proceed waits, and says why it failed.
  const [sure, setSure] = useState<{ act: Asks; about?: Record<string, string>; proceed: () => Promise<string | null> } | null>(null);
  // The older work, folded away until the person opens it.
  const [earlier, setEarlier] = useState(false);
  // A phone's list of what is at work, opened from the team's name.
  const [list, setList] = useState(false);
  const folded = team && !earlier ? earlierOf(team) : new Set<string>();
  const change = () => go({ name: 'new_team', machine: machine.id, project, weave });
  // Continue goes on with a draft in the session that made it, where the machine can; else a new one in the app its
  // lead runs. With no app that can start, the person picks one, as Edit.
  const view = viewOf(project, weave);
  const draft = team?.draft === true;
  const lead = (view?.agents ?? []).find((a) => a.role === 'lead') ?? view?.agents?.[0];
  const of = usePick(project, lead?.execution?.harness ?? undefined);
  // Why it could not start is said beside Continue, not again in the page's line.
  const goOn = () => (of.pick ? void b.press('continue', async () => {
    const why = await startMaking(machine.id, project, of.pick!.harness, weave, true);
    if (why) failed.value = null;
    return why;
  }) : change());
  const coach = () => go({ name: 'coach', machine: machine.id, project, weave });
  const settings = () => go({ name: 'team_settings', machine: machine.id, project, weave });
  const doing = async (key: string, run: () => Promise<string | null>) => {
    setSaid(null);
    const why = await b.press(key, run);
    if (why) setSaid(saidHere(why));
    return why;
  };
  // Coach starts the coach's round, then opens its screen; a card about the coach only opens it.
  const coachRound = async () => {
    const here = still();
    if ((await doing('coach', () => weaveAct(project, 'coach', weave))) === null && here()) coach();
  };
  const said_ = async (v: string) => {
    const r = await weaveVerb(project, { verb: v, name: weave });
    return 'why' in r ? r.why : null;
  };
  const verb = (v: 'start' | 'stop') => doing(v, () => said_(v));
  // Start makes a new work at once, a team that is off switched on first.
  const start = () => void b.press('run', () => said_('run'));
  // Removed, a draft or a saved team: its view goes, and its page with it.
  const remove = () => setSure({
    act: draft ? 'delete_draft' : 'delete_team',
    about: { team: team?.title ?? titleOf(weave), folder: String(view?.folder || `.fab7/weaves/${weave}`) },
    proceed: async () => {
      const why = await said_('delete');
      if (why) return why;
      setSure(null);
      forget(ofTeam(project, weave));
      return null;
    },
  });
  // A staged step dropped is never sent.
  const drop = (n: Need) => setSure({
    act: 'drop_step',
    proceed: async () => {
      const why = await weaveAct(project, 'drop', n.id);
      if (!why) setSure(null);
      return why;
    },
  });
  const card = (n: Need, name: string) => doing(`${n.id} ${name}`, () => weaveAct(project, name, n.id));
  const openWork = (item: string) => go({ name: 'team_work', machine: machine.id, project, weave, item });
  // The step goes with the person's words, changed or not: one Send.
  const send = async (n: Need) => {
    const words = open?.id === n.id ? open.text.trim() : '';
    if (open?.id === n.id && !words) return;
    const why = await b.press(`${n.id} proceed`, async () => (words && words !== n.text.trim() ? (await weaveAct(project, 'edit', n.id, words)) : null) ?? weaveAct(project, 'send', n.id));
    if (why === null) setOpen(null);
  };
  const act = (n: Need) => {
    switch (n.act) {
      case 'send': return void send(n);
      case 'restart': return void b.press(`${n.id} proceed`, () => said_('start'));
      case 'resume': return void b.press(`${n.id} proceed`, () => weaveAct(project, 'resume', weave));
      case 'open': return openAgent(machine.id, project, n.pane, wide);
      case 'coach': return coach();
    }
  };
  // A click on a row opens what it is about: a staged step in place, else the coach or the agent's pane.
  const click = (n: Need) => {
    if (n.kind === 'staged') setOpen(open?.id === n.id ? null : { id: n.id, text: n.text });
    else if (leads(n)) act(n);
  };
  // What needs the person, a leaf of the work it is about: what it is, then when and about; ✕ puts it away, and
  // Proceed does what comes next. A staged step opens under it. Once put away, it has no amber edge and no ✕.
  const item = (n: Need) => {
    const opened = open?.id === n.id ? open : null;
    return (
      <div key={n.id} class={n.read ? 'team-it team-it--read' : 'team-it'} data-notice={n.id}>
        <div class="team-it-first" onClick={() => click(n)}>
          <div class="team-lab">
            <b>{`${n.kind === 'staged' && !wide ? w('team.staged_title_short') : n.title}${leads(n) ? ' ›' : ''}`}</b>
            <span>{wide && n.when && <span class="team-when">{n.when}</span>}{n.kind === 'staged' && !wide && !n.lost ? fill('team.staged_about_phone', { step: n.step }) : n.about}</span>
          </div>
          {!wide && <span class="team-when">{n.when}</span>}
          {n.dismiss ? <Sign icon="close" class="team-btn is-icon" label={w('act.close')} aria-busy={b.shows(`${n.id} dismiss`) || undefined} onClick={(e) => (e.stopPropagation(), void card(n, 'dismiss'))} /> : <span />}
          {n.act ? <Btn label={w('request.proceed')} go wait={{ b, key: `${n.id} proceed` }} onClick={() => act(n)} /> : <span />}
        </div>
        {b.why(`${n.id} proceed`)}
        {opened && n.kind === 'staged' && (
          <>
            <textarea class="team-field team-field--open" value={opened.text} rows={3} autoFocus onInput={(e) => setOpen({ ...opened, text: (e.target as HTMLTextAreaElement).value })} />
            <div class="team-acts">
              <Sign icon="bin" label={w('team.drop')} onClick={() => drop(n)} />
            </div>
          </>
        )}
      </div>
    );
  };
  // The leaves of work `i`; null: those of no work, at the top of WORK.
  const leaves = (i: number | null) => {
    const its = (team?.asks ?? []).filter((n) => n.under === i);
    return its.length > 0 && <div key={`${i} leaves`} class="team-under"><div class="team-under-items">{its.map(item)}</div></div>;
  };
  // What it waits for is in the bell and in WORK, not in its head.
  const head = team && headOf(team, Date.now());
  const standingSaid = head?.said ? <span class={`team-standing ${toneClass(head.tone)}${draft ? ' team-standing--draft' : ''}`}>{head.said}</span> : null;
  // Start makes a new work; while one goes on, Stop takes its place, and leaves it for its Resume.
  const stopRun = head?.act === 'stop'
    ? <Sign icon="stop" class="icon-act team-stop" label={w('team.stop')} aria-busy={b.shows('stop') || undefined} onClick={() => void verb('stop')} />
    : head?.act === 'run' ? <><Btn label={w('act.start')} go wait={{ b, key: 'run' }} onClick={start} />{b.why('run')}</> : null;
  // Coach, there when it has a coach, opens its coach; Edit changes the team.
  const editBtn = <Sign icon="edit" label={w('team.edit')} onClick={change} />;
  const coachBtn = !draft && team?.rows.some((r) => r.kind === 'coach') && <Btn label={w('team.coach')} wait={{ b, key: 'coach' }} onClick={() => void coachRound()} />;
  const settingsBtn = <Sign icon="set" label={w('team.settings')} onClick={settings} />;
  const removeBtn = <Sign icon="bin" label={w('act.remove')} onClick={remove} />;
  // Deleted elsewhere while its page is open: the page says so.
  const gone = !view && project in m.weaves.value ? <span class="team-standing faint">{w('team.file_gone')}</span> : null;
  const confirm = sure && <Confirm act={sure.act} about={sure.about} onProceed={sure.proceed} onClose={() => setSure(null)} />;
  const continueBtn = <><Btn label={w('team.continue')} go wait={{ b, key: 'continue' }} onClick={goOn} />{b.why('continue')}</>;
  const acts = draft ? <>{removeBtn}{continueBtn}</> : <>{coachBtn}{settingsBtn}{removeBtn}{editBtn}{stopRun}</>;
  // A stopped work's Resume, and the Stop of a test round, which leaves the team's own work alone.
  const workAct = (x: Work) => {
    if (x.resumes) return <><Btn label={w('team.resume')} wait={{ b, key: resumeOf(x.item) }} onClick={() => void b.press(resumeOf(x.item), () => weaveAct(project, 'resume', x.item))} />{b.why(resumeOf(x.item))}</>;
    if (!x.test || x.over) return null;
    return <><Sign icon="stop" class="team-btn is-icon" label={w('team.stop')} aria-busy={b.shows('stop_test') || undefined} onClick={(e) => (e.stopPropagation(), void b.press('stop_test', () => said_('stop_test')))} />{b.why('stop_test')}</>;
  };
  const body = team && (
    <>
      {said && <p class="team-said" role="alert">{said}</p>}
      <Sec label={w('team.team_label')} />
      <TeamRows team={team} layout={wide ? 'page' : 'phone'} opener={openerOf(machine.id, project, wide)} onAgent={(agent) => go({ name: 'team_agent', machine: machine.id, project, weave, agent })} />
      {team.files.length > 0 && (
        <>
          <Sec label={w('team.files_label')} />
          <TeamFiles machine={machine.id} project={project} files={team.files} />
        </>
      )}
      {!draft && (team.work.length > 0 || team.asks.some((n) => n.under === null)) && (
        <>
          <Sec label={w('team.work_label')} />
          <div class="team-box team-work">
            {leaves(null)}
            {team.work.map((x, i) => (folded.has(x.item) ? null : [
              <div key={x.item} aria-label={x.title} class="team-wk" {...opens(() => openWork(x.item))}>
                <div class="team-wk-main">
                  <span class="team-wk-title">{x.title}</span>
                  {!wide && <span class={`team-wk-status ${toneClass(x.tone)}`}>{statusOf(x)}</span>}
                </div>
                <Stage stage={wide ? x.stage : x.phone} />
                {!wide && <div class="team-wk-foot"><Ended x={x} />{workAct(x)}</div>}
                {wide && (
                  <span class="team-wk-end">
                    <span class="team-wk-stands">
                      <span class={`team-wk-status ${toneClass(x.tone)}`}>{statusOf(x)}</span>
                      <Ended x={x} />
                    </span>
                    {workAct(x)}
                  </span>
                )}
              </div>,
              leaves(i),
            ]))}
            {folded.size > 0 && (
              <div class="team-wk" {...opens(() => setEarlier(true))}>
                <div class="team-wk-main"><span class="team-row-go">{fill('team.n_earlier', { n: String(folded.size) })}</span></div>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
  if (wide) {
    return (
      <div class="team-page team-page--wide">
        {gone && <div class="team-head"><div class="team-head-text"><h2>{titleOf(weave)}</h2></div>{gone}</div>}
        {team && (
          <div class="team-head">
            <div class="team-head-text">
              <h2>{team.title}</h2>
              <span class="team-sub">{team.does}</span>
            </div>
            {standingSaid}
            {acts}
          </div>
        )}
        {body}
        {confirm}
      </div>
    );
  }
  // A phone's name of the team opens the list, as an agent's does.
  const named = view ? teamRow(view, link.value !== 'connected') : null;
  return (
    <div class="app">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${project}`}</button>
        <span class="agent-name-at"><NameButton name={team?.title ?? titleOf(weave)} stands={named && { ...named, tone: toneClass(named.tone) }} onOpen={() => setList(true)} /></span>
        <span class="appbar-even" aria-hidden="true" />
      </div>
      {list && <AgentList machine={machine.id} open={null} onClose={() => setList(false)} />}
      <NotKnown />
      <div class="team-page">
        {gone && <div class="team-top">{gone}</div>}
        {team && (
          <>
            <p class="team-sub team-sub--phone">{team.does}</p>
            <div class="team-top">
              {standingSaid ?? <span class="team-standing" />}
              {acts}
            </div>
          </>
        )}
        {body}
        {confirm}
      </div>
    </div>
  );
}

/** A team's Settings: whether the Eval of work done starts on its own, and whether its coach proposes on its own.
 * A switch sends that one setting; the view the machine says next is the switches' state. */
export function TeamSettings({ project, weave, wide }: { project: string; weave: string; wide: boolean }) {
  const view = viewOf(project, weave);
  const t = view ? teamOf(view, () => null, Date.now()) : null;
  const [said, setSaid] = useState<string | null>(null);
  const title = titleOf(weave);
  const flip = async (key: 'auto_eval' | 'auto_coach') => {
    if (!t) return;
    setSaid(null);
    const r = await weaveVerb(project, { verb: 'settings', name: weave, [key]: !t.settings[key] });
    if ('why' in r) setSaid(saidHere(r.why));
    else if (r.answer.saved !== true) setSaid(String(r.answer.why ?? r.answer.refused ?? ''));
  };
  // The coach on its own says its words as `learn`, which it replaced.
  const row = (key: 'auto_eval' | 'auto_coach', words: string) => (
    <label for={`team-${key}`} class="settings-row">
      <span class="settings-text">
        <span>{w(`team.${words}`)}</span>
        <span class="settings-sub">{w(`team.${words}_about`)}</span>
      </span>
      <span class="switch">
        <input id={`team-${key}`} type="checkbox" checked={t?.settings[key] ?? false} onChange={() => void flip(key)} class="switch-input" />
        <span class="switch-track" aria-hidden="true"><span class="switch-knob" /></span>
      </span>
    </label>
  );
  const rows = (
    <div class="settings team-settings">
      <p class="settings-sub">{w('team.settings_about')}</p>
      {said && <p class="team-said" role="alert">{said}</p>}
      <div class="fab7-group settings-group">{w('team.when_done')}</div>
      {row('auto_eval', 'auto_eval')}
      <div class="fab7-group settings-group">{w('team.when_wrong')}</div>
      {row('auto_coach', 'learn')}
    </div>
  );
  // On a desktop, a sheet beside the tree: its title, its rows, and ✕ back to the team's page.
  if (wide) {
    return (
      <div class="team-sheet">
        <div class="team-settings-head">
          <h1>{fill('team.settings_title', { team: title })}</h1>
          <Sign icon="close" class="icon-act bare" label={w('team.close')} onClick={back} />
        </div>
        {rows}
      </div>
    );
  }
  return (
    <div class="app">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${title}`}</button>
        <h1>{w('team.settings')}</h1>
      </div>
      <NotKnown />
      {rows}
    </div>
  );
}
