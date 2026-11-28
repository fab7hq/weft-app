// New team (cards 20.4–20.6): ① what it should do, or where it starts from;
// ② the team, its trial round, and a change said to the person's own agent;
// ③ ready, how the person decides, then Start. Picking a template or how
// you decide changes nothing: Next and Start are the acts.
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { Machine } from '../api';
import * as m from '../machine';
import { back, swap } from '../nav';
import {
  type NewTeam, checked, trialStaged, needText, newName, newTeamOn, newVerb, problemLine, sayPrompt, startVerb, teamOf, templatesOf,
  templateWords, titleOf, trialMarked, trialRows, writerHarness,
} from '../weave';
import { fill, w } from '../words';
import { Picture, YouDecide, viewOf } from './Weave';

/** Where New team is, while it is open. */
const nt = signal<NewTeam>(newTeamOn(undefined));
/** The team New team is writing: the tree leaves it out of TEAMS until it starts. */
export const making = signal<string | null>(null);

const put = (change: Partial<NewTeam>) => (nt.value = { ...nt.value, ...change });

/** Each step checks the folder again; a clean check starts the trial round once. */
async function check(project: string): Promise<void> {
  const name = nt.value.name;
  if (!name) return;
  const r = await m.weaveVerb(project, { verb: 'check', name });
  if (nt.value.name !== name) return;
  if ('why' in r) return void put({ failed: r.why });
  const { next, trial } = checked(nt.value, r.answer);
  nt.value = next;
  if (trial) await runTrial(project);
}

/** The trial round: each agent gets a read-only step, sent as the person's Send, so its reply shows here. */
async function runTrial(project: string): Promise<void> {
  const name = nt.value.name;
  if (!name) return;
  put({ trial: { ok: true, answer: null }, failed: null });
  const r = await m.weaveVerb(project, { verb: 'test', name });
  if (nt.value.name !== name) return;
  if ('why' in r) return void put({ trial: { ok: false, why: r.why } });
  put({ trial: { ok: true, answer: r.answer } });
  for (const id of trialStaged(r.answer, viewOf(project, name))) {
    const why = await m.weaveAct(project, 'send', id);
    if (why) put({ failed: why });
  }
}

function toStep(project: string, step: 1 | 2 | 3): void {
  put({ step, problems: null, failed: null });
  if (step > 1) void check(project);
}

async function next(machine: string, project: string, words: string): Promise<void> {
  const n = nt.value;
  if (n.step === 1 && n.name) return toStep(project, 2);
  if (n.step === 1) {
    if (!words.trim() && n.template === null) return;
    const taken = (m.weaves.value[project] ?? []).map((x) => String(x.weave));
    const name = newName(words, n.template, taken);
    put({ name, failed: null });
    making.value = name;
    const r = await m.weaveVerb(project, newVerb(name, n.template));
    if ('why' in r) return void put({ name: null, failed: r.why });
    // The person's words are the team's need: its body.
    const need = needText(viewOf(project, name), words);
    if (need) await m.weaveVerb(project, { verb: 'save', name, file: need.read.file, text: need.text, base: need.read.base });
    return toStep(project, 2);
  }
  if (n.step === 2) return toStep(project, 3);
  const name = n.name;
  const verb = startVerb(n, viewOf(project, name ?? ''));
  if (!name || !verb) return;
  // How the person decides is written first, then the team starts.
  if (verb.verb === 'save') {
    const saved = await m.weaveVerb(project, verb);
    if ('why' in saved) return void put({ failed: saved.why });
    if (saved.answer.saved !== true) return void put({ failed: String(saved.answer.why ?? '') });
  }
  const started = await m.weaveVerb(project, { verb: 'start', name });
  if ('why' in started) return void put({ failed: started.why });
  making.value = null;
  swap({ name: 'team', machine, project, weave: name });
}

/** Words for the person's own agent that writes the team: typed into it, started first when it is not running. */
async function say(project: string, words: string): Promise<boolean> {
  const n = nt.value;
  if (!n.name || !words.trim()) return false;
  const text = sayPrompt(n.name, words.trim());
  let agent = n.writer && m.agents.value.some((a) => a.agent === n.writer && a.running) ? n.writer : null;
  if (!agent) {
    const starts = m.harnesses.value.filter((h) => h.project === project).map((h) => h.harness);
    const harness = writerHarness(viewOf(project, n.name), starts);
    if (!harness) return false;
    const r = await m.request({ type: 'start', project, harness });
    if (!r || r.type !== 'ok' || typeof r.agent !== 'string') {
      put({ failed: r ? String(r.message ?? r.code ?? '') : w('web.why.not_connected') });
      return false;
    }
    agent = r.agent;
    put({ writer: agent });
  }
  const typed = await m.request({ type: 'text', agent, text });
  if (!typed || typed.type !== 'ok') {
    put({ failed: typed ? String(typed.message ?? typed.code ?? '') : w('web.why.not_connected') });
    return false;
  }
  return true;
}

function Foot({ left, right, onLeft, onRight, busy }: { left: string; right: string; onLeft: () => void; onRight: () => void; busy: boolean }) {
  return (
    <div class="team-foot">
      <button type="button" class="team-btn team-btn--foot" onClick={onLeft}>{left}</button>
      <button type="button" class="team-btn team-btn--foot team-btn--go" aria-busy={busy || undefined} onClick={onRight}>{right}</button>
    </div>
  );
}

/** One of READY's rows: ✓ and what holds, ■ and what does not, or what is still being done. */
function ReadyRow({ mark, title, under }: { mark: boolean | null; title: string; under?: string }) {
  return (
    <div class="team-row team-ready">
      <span class={mark === true ? 'team-mark good' : mark === false ? 'team-mark needs' : 'team-mark'}>{mark === true ? '✓' : mark === false ? '■' : ''}</span>
      <div class="team-lab"><b>{title}</b>{under && <span>{under}</span>}</div>
    </div>
  );
}

export function NewTeamScreen({ machine, project, weave, wide }: { machine: Machine; project: string; weave?: string; wide: boolean }) {
  const [words, setWords] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  // Opened afresh each time: ① for a new team, ② on a team changed with the person's agent.
  useEffect(() => {
    nt.value = newTeamOn(weave);
    making.value = null;
    if (weave) void check(project);
    return () => void (making.value = null);
  }, [project, weave]);
  const n = nt.value;
  const view = n.name ? viewOf(project, n.name) : undefined;
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    await f();
    setBusy(false);
  };
  const step = fill('team.step_of', { n: String(n.step) });
  const failed = n.failed && <p class="team-said" role="alert">{n.failed}</p>;
  let body: preact.ComponentChildren;
  let foot: preact.ComponentChildren;
  if (n.step === 1) {
    body = (
      <>
        <div class="team-sec">{w('team.what_should')}</div>
        <textarea class="team-field team-field--describe" value={words} rows={4} onInput={(e) => setWords((e.target as HTMLTextAreaElement).value)} />
        <div class="team-sec">{w('team.or_start')}</div>
        <div class="team-templates" role="radiogroup" aria-label={w('team.or_start')}>
          {templatesOf(m.templates.value[project]).map((t) => {
            const [title, what] = templateWords(t);
            const on = n.template === t;
            return (
              <button key={t} type="button" role="radio" aria-checked={on} class={on ? 'team-template team-template--on' : 'team-template'} onClick={() => put({ template: on ? null : t })}>
                <b>{title}</b>
                {what && <span>{what}</span>}
              </button>
            );
          })}
        </div>
        {failed}
      </>
    );
    foot = <Foot left={w('act.cancel')} right={w('team.next')} onLeft={back} onRight={() => void run(() => next(machine.id, project, words))} busy={busy} />;
  } else if (n.step === 2) {
    const rows = trialRows(view);
    const team = view ? trialMarked(teamOf(view, () => null, Date.now()), n.problems ?? [], rows) : null;
    body = (
      <>
        <div class="team-sec">{w('team.your_team')}</div>
        {team && <Picture team={team} wide={wide} apart />}
        <div class="team-sec">{w('team.trial_label')}</div>
        <div class="team-box team-trial">
          {rows.map((r) => (
            <div key={r.agent} class="team-tl">
              <span class={r.tone === 'teal' ? 'good' : r.tone === 'amber' ? 'needs' : 'dim'}>{r.mark}</span>
              <div class="team-lab"><b>{r.agent}</b><span>{r.said}</span></div>
            </div>
          ))}
          {rows.length === 0 && n.trial?.ok === true && n.trial.answer === null && <div class="team-tl"><span class="dim">{w('team.trial_starting')}</span></div>}
          {n.trial?.ok === false && <div class="team-tl"><span class="needs">■</span><div class="team-lab"><span>{n.trial.why}</span></div></div>}
          <div class="team-tl team-tl--again">
            <button type="button" class="team-btn" onClick={() => void run(() => runTrial(project))}>{w('team.run_again')}</button>
          </div>
        </div>
        <div class="team-say">
          <input class="team-field" value={said} placeholder={w('team.say_placeholder')} onInput={(e) => setSaid((e.target as HTMLInputElement).value)} />
          <button type="button" class="team-btn" onClick={() => void run(async () => (await say(project, said)) && setSaid(''))}>{w('team.say_it')}</button>
        </div>
        {failed}
      </>
    );
    foot = <Foot left={w('team.back')} right={w('team.next')} onLeft={() => toStep(project, 1)} onRight={() => void run(() => next(machine.id, project, words))} busy={busy} />;
  } else {
    const p = n.problems;
    const trial = n.trial;
    body = (
      <>
        <div class="team-sec">{w('team.ready_label')}</div>
        <div class="team-rows">
          {p === null ? <ReadyRow mark={null} title={w('team.checking')} />
            : p.length === 0 ? <ReadyRow mark title={w('team.in_place')} under={w('team.in_place_what')} />
            : <ReadyRow mark={false} title={String(p[0].why ?? '')} under={problemLine(p[0])} />}
          {trial && (trial.ok === false ? <ReadyRow mark={false} title={trial.why} />
            : trial.answer === null ? <ReadyRow mark={null} title={w('team.trial_starting')} />
            : <ReadyRow mark title={w('team.trial_worked')} under={w('team.trial_what')} />)}
        </div>
        <div class="team-sec">{w('team.you_decide')}</div>
        <YouDecide each={n.eachStep} set={(eachStep) => put({ eachStep })} />
        {failed}
      </>
    );
    foot = <Foot left={w('team.back')} right={w('act.start')} onLeft={() => toStep(project, 2)} onRight={() => void run(() => next(machine.id, project, words))} busy={busy} />;
  }
  const title = n.step > 1 && n.name ? titleOf(n.name) : w('team.new_title');
  if (wide) {
    return (
      <div class="team-page team-page--wide team-page--new">
        <div class="team-head">
          <h2>{w('team.new_title')}{n.step > 1 && n.name && <span class="dim">{` · ${titleOf(n.name)}`}</span>}</h2>
          <span class="spacer" />
          <span class="team-step">{step}</span>
        </div>
        <div class={n.step === 2 ? 'team-new-body' : 'team-col'}>
          {body}
          {foot}
        </div>
      </div>
    );
  }
  return (
    <div class="app">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${project}`}</button>
        <h1>{title}</h1>
        <span class="spacer" />
        <span class="team-step">{step}</span>
      </div>
      <div class="team-page team-page--form">{body}</div>
      {foot}
    </div>
  );
}
