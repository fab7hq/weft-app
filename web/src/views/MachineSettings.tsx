// The parts of a machine's settings that Settings' sections share (its name, a
// setting's control, a reader's row, how long finished sessions stay). Each
// setting is the machine's, changed there at once; every device is told.
import { useEffect, useRef, useState } from 'preact/hooks';
import { current, link } from '../machine';
import { askSettings, setSetting } from '../saved';
import * as m from '../said';
import { type Choices, ENTRIES, type Entry, KEEP_CHOICES, KEEP_DAYS, KEEP_FOREVER, type Kept, type RunsOn, at, digitsOnly, effortChoices, judgesIn, keepChoice, keepDays, keepValue, machineName, modelChoices } from '../settings';
import { fill, w } from '../words';
import type { Supported } from '../apps';
import { useSupported } from './Apps';
import { Unsaved } from './Unsaved';

/** The machine's settings, asked again each time it is reached. */
export function useSettings() {
  const reached = link.value === 'connected' ? current.value?.id : undefined;
  useEffect(() => {
    if (reached) void askSettings();
  }, [reached]);
  return m.settings.value;
}

/** A setting's choices, by value; the first is nothing set, by what applies
 * then, and what is set is one of them, offered now or not. */
function choicesOf(e: Entry, on: RunsOn, value: string | undefined, supported: Supported[] | null): [string, string][] {
  const { starts, all }: Choices =
    e.kind === 'effort' ? effortChoices(on, at(m.settings.value?.machine, [...e.key.slice(0, 3), 'model']))
    : e.kind === 'model' ? modelChoices(on)
    : { all: (supported ?? []).map((h) => ({ id: h.harness, name: h.title })) };
  const none = starts?.name ?? w(e.kind === 'debate' ? 'desktop.settings.where_eval_runs' : 'desktop.settings.default');
  const known = !value || all.some((x) => x.id === value);
  const other = all.filter((x) => x.id !== starts?.id);
  return [['', none], ...other.map((x): [string, string] => [x.id, x.name]), ...(known ? [] : [[value, value] as [string, string]])];
}

/** A setting's control: a choice of harnesses, efforts or models, or a model typed and kept on Enter or leaving. A
 * judge's efforts and models are what it can run on (`on`). */
function Control({ e, value, on = {} }: { e: Entry; value: string | undefined; on?: RunsOn }) {
  const supported = useSupported();
  const set = (v: string | null) => void setSetting(e.key, v === '' ? null : v);
  const [typed, setTyped] = useState(value ?? '');
  useEffect(() => setTyped(value ?? ''), [value]);
  const id = `machine-${e.key.join('-')}`;
  if (e.kind === 'model' && modelChoices(on).typed) {
    const keep = () => typed.trim() !== (value ?? '') && set(typed.trim());
    return (
      <input id={id} class="settings-input" value={typed} placeholder={w('desktop.settings.default')}
        onInput={(ev) => setTyped((ev.target as HTMLInputElement).value)} onBlur={keep}
        onKeyDown={(ev) => ev.key === 'Enter' && (ev.target as HTMLInputElement).blur()} />
    );
  }
  const options = choicesOf(e, on, value, supported);
  if (e.kind === 'model' && options.length === 1) return <span class="settings-sub settings-session">{w('desktop.settings.default')}</span>;
  // What applies with nothing set is the first, also when it was set by its name.
  const shown = options.some(([v]) => v === value) ? value : '';
  return (
    <span class="settings-pick">
      <select id={id} class="settings-select" value={shown} onChange={(ev) => set((ev.target as HTMLSelectElement).value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </span>
  );
}

/** A change to `e` the connection dropped under, in its choices' words. */
function ChoiceUnsaved({ e, value, on = {} }: { e: Entry; value: string | undefined; on?: RunsOn }) {
  const options = choicesOf(e, on, value, useSupported());
  const said = (v: unknown) => (options.find(([x]) => x === (v ?? '')) ?? (v === value ? options[0] : undefined))?.[1] ?? String(v ?? '');
  return <Unsaved of={e.key} asked={said} was={said(value)} />;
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
      return name === named ? undefined : setSetting(['name'], name === '' ? null : name);
    },
  );
  return (
    <div class="settings-row settings-row--setting settings-machine-name">
      <label class="settings-text" for="machine-name">
        <span>{w('desktop.settings.name')}</span>
        <span class="settings-sub">{w('settings.name_what')}</span>
        <Unsaved of={['name']} asked={(v) => String(v ?? listed)} was={machineName(m.settings.value, listed)} />
      </label>
      <input id="machine-name" class="settings-input" autocomplete="off" {...field} />
    </div>
  );
}

/** How long, in the choices' words, else as a number of days. */
function keepSaid(days: number): string {
  if (days === KEEP_FOREVER) return w('settings.keep.forever');
  const [, word] = KEEP_CHOICES.find(([d]) => d === days) ?? [];
  return word ? w(word) : `${days} ${w('settings.days')}`;
}

/** How long something is kept: 3 days, a week, a month, Custom or Keep forever, each a number of days.
 * Custom shows a field of digits, kept on Enter or leaving; emptied, the machine's default applies again. */
export function Keep({ of }: { of: Kept }) {
  const id = `machine-keep-${of.key[0]}`;
  const days = keepDays(m.settings.value, of);
  // Custom, once shown, stays: a preset value typed or told keeps the field where it was.
  const [custom, setCustom] = useState(false);
  useEffect(() => void (keepChoice(days) === 'custom' && setCustom(true)), [days]);
  const field = useSettingField(
    () => String(keepDays(m.settings.value, of)),
    (text, said) => {
      const value = keepValue(text);
      return value === undefined || String(value) === said ? undefined : setSetting(of.key, value);
    },
    digitsOnly,
  );
  const choice = custom ? 'custom' : keepChoice(days);
  const pick = (v: string) => {
    if (v === 'custom') return setCustom(true);
    setCustom(false);
    if (Number(v) !== days) void setSetting(of.key, Number(v));
  };
  return (
    <div class="settings-row settings-row--setting settings-keep">
      <label class="settings-text" for={id}>
        <span>{w(of.word)}</span>
        <span class="settings-sub">{w(`${of.word}_what`)}</span>
        <Unsaved of={of.key} asked={(v) => keepSaid(Number(v ?? KEEP_DAYS))} was={keepSaid(days)} />
      </label>
      <span class="settings-days">
        <span class="settings-pick settings-pick--boxed">
          <select id={id} class="settings-select" value={String(choice)} onChange={(ev) => pick((ev.target as HTMLSelectElement).value)}>
            {KEEP_CHOICES.map(([d, word]) => <option key={d} value={String(d)}>{w(word)}</option>)}
            <option value="custom">{w('settings.keep.custom')}</option>
            <option value={String(KEEP_FOREVER)}>{w('settings.keep.forever')}</option>
          </select>
        </span>
        {choice === 'custom' && (
          <>
            <input id={`${id}-days`} class="settings-input" type="text" inputMode="numeric" pattern="[0-9]*" autocomplete="off" aria-label={w('settings.days')} {...field} />
            <span class="settings-unit">{w('settings.days')}</span>
          </>
        )}
      </span>
    </div>
  );
}

/** A reader on one row: its model and its effort. */
export function RoleRow({ role, word, s, on }: { role: string; word: string; s: Record<string, unknown> | undefined; on: RunsOn }) {
  const own = ['model', 'effort'].map((f) => ENTRIES.find((e) => e.key.join('.') === `eval.debate.${role}.${f}`) as Entry);
  return (
    <div class="settings-row settings-row--setting settings-readers">
      <span class="settings-text">
        <span>{w(word)}</span>
        <span class="settings-sub">{w(`${word}_what`)}</span>
        {own.map((e) => <ChoiceUnsaved key={e.name} e={e} value={at(s, e.key)} on={on} />)}
      </span>
      <span class="settings-readers-own">{own.map((e) => <Control key={e.name} e={e} value={at(s, e.key)} on={on} />)}</span>
    </div>
  );
}

/** One setting's row: its name and what it does, and its control. */
export function Row({ e, s, named: [label, what] }: { e: Entry; s: Record<string, unknown> | undefined; named: [label: string, what: string] }) {
  const value = e.kind === 'debate' ? judgesIn(s) : at(s, e.key);
  return (
    <div class="settings-row settings-row--setting">
      <label class="settings-text" for={`machine-${e.key.join('-')}`}>
        <span>{w(label)}</span>
        <span class="settings-sub">{w(what)}</span>
        <ChoiceUnsaved e={e} value={value} />
      </label>
      <Control e={e} value={value} />
    </div>
  );
}
