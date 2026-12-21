// The parts of a machine's settings that Settings' sections share (its name, a
// setting's control, a reader's row, how long finished sessions stay), and what
// stands behind a project's row. Each setting is the machine's, changed there at
// once; every device is told.
import { useEffect, useRef, useState } from 'preact/hooks';
import * as m from '../machine';
import { back } from '../nav';
import { ENTRIES, type Entry, type JudgeEval, KEEP_CHOICES, KEEP_FOREVER, KEEP_KEY, at, digitsOnly, effortChoices, keepChoice, keepDays, keepValue, machineName, modelChoices } from '../settings';
import { fill, w } from '../words';
import { useSupported } from './Apps';
import { Mark } from './Tree';
import { Saving } from './Wait';
import { DecisionsSection } from './Decisions';
import { SkipSection } from './Skip';

/** The machine's settings, asked again each time it is reached. */
export function useSettings() {
  const reached = m.link.value === 'connected' ? m.current.value?.id : undefined;
  useEffect(() => {
    if (reached) void m.askSettings();
  }, [reached]);
  return m.settings.value;
}

/** The page's bar: on a desktop the mark and Back, on a phone Back and the title. */
function Bar({ wide, title, backTo }: { wide: boolean; title: string; backTo: string }) {
  return wide ? (
    <div class="appbar">
      <Mark />
      <span class="spacer" />
      <button class="back" type="button" onClick={back}>{`‹ ${w('web.settings.back')}`}</button>
    </div>
  ) : (
    <div class="appbar">
      <button class="back" type="button" onClick={back}>{`‹ ${backTo}`}</button>
      <h1>{title}</h1>
    </div>
  );
}

/** What nothing set reads as for a judge's effort: its default by its value. */
function effortNone(judge: JudgeEval | undefined, role: string): string {
  const [key, effort] = effortChoices(judge, role).none;
  return effort ? fill(key, { effort }) : w(key);
}

/** A setting's control: a choice of harnesses, efforts or models, or a model typed and kept on Enter or leaving. A
 * judge's efforts and models are its harness's (`judge`). */
function Control({ e, value, judge }: { e: Entry; value: string | undefined; judge?: JudgeEval }) {
  const supported = useSupported();
  const set = (v: string | null) => void m.setSetting(e.key, v === '' ? null : v);
  const [typed, setTyped] = useState(value ?? '');
  useEffect(() => setTyped(value ?? ''), [value]);
  const id = `machine-${e.key.join('-')}`;
  const role = e.key[2] ?? '';
  const models = modelChoices(judge);
  if (e.kind === 'model' && models.typed) {
    const keep = () => typed.trim() !== (value ?? '') && set(typed.trim());
    return (
      <input id={id} class="settings-input" value={typed} placeholder={w('desktop.settings.own_model')}
        onInput={(ev) => setTyped((ev.target as HTMLInputElement).value)} onBlur={keep}
        onKeyDown={(ev) => ev.key === 'Enter' && (ev.target as HTMLInputElement).blur()} />
    );
  }
  if (e.kind === 'model' && models.models.length === 0) return <span class="settings-sub settings-session">{w('desktop.settings.own_model')}</span>;
  const none = e.kind === 'effort' ? effortNone(judge, role) : w(e.kind === 'model' ? 'desktop.settings.own_model' : 'desktop.settings.where_eval_runs');
  const options: [string, string][] =
    e.kind === 'effort' ? effortChoices(judge, role).efforts.map((x) => [x, x])
    : e.kind === 'model' ? models.models.map((x) => [x, x])
    : (supported ?? []).map((h) => [h.harness, h.title]);
  return (
    <span class="settings-pick">
      <select id={id} class="settings-select" value={value ?? ''} onChange={(ev) => set((ev.target as HTMLSelectElement).value)}>
        <option value="">{none}</option>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </span>
  );
}

/** A setting field that keeps what is typed: it says what applies on the machine, except while it is
 * typed in, when a change told by the machine waits until it is left. Left, or on Enter, `keep` gets what
 * the field holds then (a quick edit may not be drawn yet) and what applies, and sends it, or sends nothing
 * and the field says what applies again. Once a send is answered, the field says what applies, unless it
 * was typed in since. `only` keeps what may be typed in it. */
export function useSettingField(applies: () => string, keep: (text: string, applies: string) => Promise<unknown> | undefined, only: (text: string) => string = (t) => t) {
  const said = applies();
  const [typed, setTyped] = useState(said);
  const editing = useRef(false);
  useEffect(() => void (editing.current || setTyped(said)), [said]);
  return {
    value: typed,
    onInput: (ev: Event) => {
      const input = ev.target as HTMLInputElement;
      const text = only(input.value);
      if (text !== input.value) input.value = text;
      setTyped(text);
    },
    onFocus: () => void (editing.current = true),
    onBlur: (ev: Event) => {
      editing.current = false;
      const text = (ev.target as HTMLInputElement).value;
      const sent = keep(text, applies());
      if (!sent) return setTyped(applies());
      void sent.then(() => setTyped((now) => (now === text ? applies() : now)));
    },
    onKeyDown: (ev: KeyboardEvent) => void (ev.key === 'Enter' && (ev.target as HTMLInputElement).blur()),
  };
}

/** The machine's name: what Weft and the person's devices call it, typed and kept on Enter or
 * leaving. Emptied, or the system's own again, it is the system's: the machine forgets it. */
export function MachineName({ listed }: { listed: string }) {
  const field = useSettingField(
    () => machineName(m.settings.value, listed),
    (text, named) => {
      const name = text.trim();
      return name === named ? undefined : m.setSetting(['name'], name === '' ? null : name);
    },
  );
  return (
    <div class="settings-row settings-row--setting settings-machine-name">
      <label class="settings-text" for="machine-name">
        <span>{w('desktop.settings.name')}</span>
        <span class="settings-sub">{w('settings.name_what')}</span>
      </label>
      <input id="machine-name" class="settings-input" autocomplete="off" {...field} />
    </div>
  );
}

/** Keep finished sessions: 3 days, a week, a month, Custom or Keep forever, each a number of days.
 * Custom shows a field of digits, kept on Enter or leaving; emptied, the machine's default applies again. */
export function KeepSessions() {
  const days = keepDays(m.settings.value);
  // Custom, once shown, stays: a preset value typed or told keeps the field where it was.
  const [custom, setCustom] = useState(false);
  useEffect(() => void (keepChoice(days) === 'custom' && setCustom(true)), [days]);
  const field = useSettingField(
    () => String(keepDays(m.settings.value)),
    (text, said) => {
      const value = keepValue(text);
      return value === undefined || String(value) === said ? undefined : m.setSetting(KEEP_KEY, value);
    },
    digitsOnly,
  );
  const choice = custom ? 'custom' : keepChoice(days);
  const pick = (v: string) => {
    if (v === 'custom') return setCustom(true);
    setCustom(false);
    if (Number(v) !== days) void m.setSetting(KEEP_KEY, Number(v));
  };
  return (
    <div class="settings-row settings-row--setting settings-keep">
      <label class="settings-text" for="machine-keep">
        <span>{w('settings.keep')}</span>
        <span class="settings-sub">{w('settings.keep_what')}</span>
      </label>
      <span class="settings-days">
        <span class="settings-pick settings-pick--boxed">
          <select id="machine-keep" class="settings-select" value={String(choice)} onChange={(ev) => pick((ev.target as HTMLSelectElement).value)}>
            {KEEP_CHOICES.map(([d, word]) => <option key={d} value={String(d)}>{w(word)}</option>)}
            <option value="custom">{w('settings.keep.custom')}</option>
            <option value={String(KEEP_FOREVER)}>{w('settings.keep.forever')}</option>
          </select>
        </span>
        {choice === 'custom' && (
          <>
            <input id="machine-keep-days" class="settings-input" type="text" inputMode="numeric" pattern="[0-9]*" autocomplete="off" aria-label={w('settings.days')} {...field} />
            <span class="settings-unit">{w('settings.days')}</span>
          </>
        )}
      </span>
    </div>
  );
}

/** A judge on one row: its model and its effort. On a phone the row says its
 * model under its name and its effort beside it, and opens both. */
export function RoleRow({ role, word, s, judge }: { role: string; word: string; s: Record<string, unknown> | undefined; judge?: JudgeEval }) {
  const [open, setOpen] = useState(false);
  const [model, effort] = ['model', 'effort'].map((f) => ENTRIES.find((e) => e.key.join('.') === `eval.debate.${role}.${f}`) as Entry);
  const chosen = at(s, effort.key);
  return (
    <div class={`settings-row settings-row--setting settings-role${open ? ' settings-role--open' : ''}`}>
      <button class="settings-text settings-role-name" type="button" onClick={() => setOpen(!open)}>
        <span>{w(word)}</span>
        <span class="settings-sub settings-role-what">{w(`${word}_what`)}</span>
        <span class="settings-sub settings-role-model">{at(s, model.key) ?? w('desktop.settings.own_model')}</span>
      </button>
      <span class="settings-role-said">{chosen ?? effortNone(judge, role)}</span>
      <span class="settings-role-controls">
        <Control e={model} value={at(s, model.key)} judge={judge} />
        <Control e={effort} value={chosen} judge={judge} />
      </span>
    </div>
  );
}

/** One setting's row: its name and what it does, and its control. */
export function Row({ e, s, named: [label, what] }: { e: Entry; s: Record<string, unknown> | undefined; named: [label: string, what: string] }) {
  return (
    <div class="settings-row settings-row--setting">
      <label class="settings-text" for={`machine-${e.key.join('-')}`}>
        <span>{w(label)}</span>
        <span class="settings-sub">{w(what)}</span>
      </label>
      <Control e={e} value={at(s, e.key)} />
    </div>
  );
}

/** What of a project stands behind its row's ⋯: the person's decisions in it, and the files an Eval should skip. */
export function ProjectSettings({ project, wide }: { project: string; wide: boolean }) {
  const title = fill('desktop.project.title', { project });
  return (
    <div class="app">
      <Bar wide={wide} title={title} backTo={project} />
      <div class="settings settings--machine settings--project">
        {wide && <h1 class="settings-title">{title}</h1>}
        <Saving />
        <DecisionsSection project={project} />
        <SkipSection project={project} />
      </div>
    </div>
  );
}
