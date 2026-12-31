// Settings' Steps: the rules each step of the ring sends under a message, the
// command each agent app gets before it, and all of it as it goes.
import { useEffect, useRef, useState } from 'preact/hooks';
import { setSetting } from '../saved';
import * as m from '../said';
import { STEPS, type Step, type StepSet, sentBy, stepClass, stepName, withRule } from '../steps';
import { fill, w } from '../words';
import { useSupported } from './Apps';
import { useSettingField } from './MachineSettings';
import { Head } from './Never';
import { Switch } from './Switch';
import { Unsaved } from './Unsaved';

/** What is typed and not kept yet: a rule by its place, or the app's command. */
type Typing = { rule: number; text: string } | { command: string } | null;

function RuleField({ text, typed, keep }: { text: string; typed: (t: string) => void; keep: (t: string) => void }) {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  return (
    <input class="settings-input set-rule-field" aria-label={w('steps.rule')} autocomplete="off" ref={field} defaultValue={text}
      onInput={(e) => typed((e.target as HTMLInputElement).value)} onBlur={(e) => keep((e.target as HTMLInputElement).value.trim())} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
  );
}

/** The step's command in one app, kept on Enter or leaving; with none the step sends its rules alone. */
function CommandField({ set, app, typed }: { set: StepSet; app: string; typed: (t: string | null) => void }) {
  const now = () => m.settings.value?.steps?.find((s) => s.step === set.step)?.commands[app]?.command ?? '';
  const field = useSettingField(now, (text, was) => {
    typed(null);
    return text.trim() === was ? undefined : setSetting(['steps', set.step, 'commands', app], text.trim());
  });
  return <input id="step-command" class="set-command" aria-label={w('steps.command')} autocomplete="off" autocapitalize="off" spellcheck={false} {...field} onInput={(e) => (field.onInput(e), typed((e.target as HTMLInputElement).value))} />;
}

/** The step with what is being typed in it, for what the harness gets. */
function asTyped(set: StepSet, app: string, typing: Typing): StepSet {
  if (!typing) return set;
  if ('rule' in typing) return { ...set, rules: withRule(set.rules, typing.rule, { text: typing.text.trim() }) };
  const [its, command] = [set.commands[app], typing.command.trim()];
  // The rule that goes with the app's own command goes with no other.
  return { ...set, commands: { ...set.commands, [app]: its?.command === command ? its : { command } } };
}

function OneStep({ set }: { set: StepSet }) {
  const apps = useSupported() ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [typing, setTyping] = useState<Typing>(null);
  const app = apps.find((a) => a.harness === picked) ?? apps[0];
  const key = ['steps', set.step, 'rules'];
  const change = (at: number, to: { text?: string; on?: boolean }) => void setSetting(key, withRule(set.rules, at, to));
  const keep = (at: number, text: string) => {
    setEditing(null);
    setTyping(null);
    if (text !== (set.rules[at]?.text ?? '')) change(at, { text });
  };
  const edited = (at: number) => <RuleField text={set.rules[at]?.text ?? ''} typed={(text) => setTyping({ rule: at, text })} keep={(text) => keep(at, text)} />;
  const only = app ? set.commands[app.harness]?.only ?? [] : [];
  const sent = app && sentBy(asTyped(set, app.harness, typing), app.harness);
  return (
    <>
      <Head label={w('steps.rules_head')} act={w('desktop.settings.add')} onAct={() => setEditing(set.rules.length)} />
      <Unsaved of={key} />
      {set.rules.map((r, i) => (
        <div key={i} class="set-row set-rule">
          <Switch id={`rule-${i}`} on={r.on} label={r.text} toggle={() => change(i, { on: !r.on })} />
          {editing === i ? edited(i) : (
            <>
              <span class={r.on ? 'set-label' : 'set-label set-label--off'}>{r.text}</span>
              <button class="rf-link" type="button" onClick={() => setEditing(i)}>{w('team.edit')}</button>
            </>
          )}
        </div>
      ))}
      {editing === set.rules.length && <div class="set-row set-rule">{edited(editing)}</div>}
      {app && sent && (
        <>
          <Head label={w('steps.command')} />
          <Unsaved of={['steps', set.step, 'commands', app.harness]} />
          <div class="set-row set-rule">
            <span class="settings-pick settings-pick--boxed">
              <select class="settings-select" aria-label={w('settings.apps')} value={app.harness} onChange={(e) => (setTyping(null), setPicked((e.target as HTMLSelectElement).value))}>
                {apps.map((a) => <option key={a.harness} value={a.harness}>{a.title}</option>)}
              </select>
            </span>
            <CommandField key={app.harness} set={set} app={app.harness} typed={(t) => setTyping(t === null ? null : { command: t })} />
          </div>
          {only.length > 0 && <p class="set-only">{fill('steps.only', { harness: app.title, commands: only.join(', ') })}</p>}
          <Head label={w('steps.gets')} />
          <pre class="set-gets">{sent.command && <><b>{sent.command}</b>{' '}</>}<i>{w('steps.message')}</i>{sent.rules.length > 0 && `\n\n${sent.rules.join('\n')}`}</pre>
        </>
      )}
      {set.changed && <div class="set-reset"><button class="rf-link" type="button" onClick={() => void setSetting(['steps', set.step], null)}>{w('steps.reset')}</button></div>}
    </>
  );
}

export function StepsSection() {
  const [shown, setShown] = useState<Step>('plan');
  const set = m.settings.value?.steps?.find((s) => s.step === shown);
  return (
    <div class={`rf set-section set-steps ${stepClass(shown)}`}>
      <div class="set-tabs" role="tablist" aria-label={w('settings.steps')}>
        {STEPS.map((s) => <button key={s} type="button" role="tab" aria-selected={s === shown} onClick={() => setShown(s)}>{stepName(s)}</button>)}
      </div>
      {set && <OneStep key={shown} set={set} />}
    </div>
  );
}
