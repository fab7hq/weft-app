// Settings' Voice: what reads the person's speech, the languages the machine
// reads, and the service that reads it in their place.
import { useEffect, useRef, useState } from 'preact/hooks';
import { setSetting } from '../saved';
import * as m from '../said';
import { does } from '../speech';
import { type Pack, type View, faultWord, find, megabytes } from '../voice';
import { failed } from '../waits';
import { fill, w } from '../words';
import { Sign } from './Icon';
import { useSettingField } from './MachineSettings';
import { Head } from './Never';
import { Unsaved } from './Unsaved';

const by = (what: View['by']) => void setSetting(['voice', 'by'], what);

/** What reads it, and where the person's voice goes with that. */
function ReadBy({ v, machine }: { v: View; machine: string }) {
  const choices: [View['by'], string][] = [['computer', machine], ['service', w('voice.a_service')]];
  return (
    <div class="set-row voice-by">
      <span class="set-label">
        <span>{w('voice.read_by')}</span>
        {v.by === 'computer' ? <span class="set-what">{w('voice.stays')}</span> : <span class="set-what voice-sent">{fill('voice.sent_to', { host: v.service.host })}</span>}
        <Unsaved of={['voice', 'by']} />
      </span>
      <span class="set-theme" role="radiogroup" aria-label={w('voice.read_by')}>
        {choices.map(([what, name]) => (
          <button key={what} type="button" role="radio" aria-checked={v.by === what} class="set-theme-opt" onClick={() => by(what)}>{name}</button>
        ))}
      </span>
    </div>
  );
}

const size = (p: Pack) => <span class="set-version">{fill('voice.size', { n: megabytes(p.size) })}</span>;

/** A language: there, on its way, or not downloaded. */
function Language({ p }: { p: Pack }) {
  const remove = () => void does({ act: 'remove', pack: p.id });
  const bin = <Sign icon="bin" label={fill('voice.remove', { name: p.name })} class="icon-act bare" onClick={remove} />;
  if (p.state === 'coming') {
    return (
      <div class="set-row">
        <span class="set-label"><span>{p.name}</span><span class="voice-came"><i style={{ width: `${Math.min(100, (p.got / Math.max(1, p.size)) * 100)}%` }} /></span></span>
        <span class="set-version">{fill('voice.coming', { got: megabytes(p.got), n: megabytes(p.size) })}</span>
        <Sign icon="close" label={w('voice.stop_download')} class="icon-act bare" onClick={remove} />
      </div>
    );
  }
  return (
    <div class="set-row">
      <span class="set-label">
        <span>{p.name}</span>
        {p.state === 'failed' && <span class="set-what voice-sent">{w('voice.not_downloaded')}</span>}
      </span>
      {p.state === 'failed' ? <button class="small-act" type="button" onClick={() => void does({ act: 'add', pack: p.id })}>{w('voice.again')}</button> : size(p)}
      {bin}
    </div>
  );
}

/** The languages to add that match what is typed. */
function Finder({ packs, close }: { packs: Pack[]; close: () => void }) {
  const [typed, setTyped] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  const found = find(packs, typed);
  const add = (p: Pack) => (close(), void does({ act: 'add', pack: p.id }));
  return (
    <div class="voice-find">
      <div>
        <input class="set-command" ref={field} aria-label={w('voice.find')} placeholder={w('voice.find')} autocomplete="off" autocapitalize="off" spellcheck={false} value={typed}
          onInput={(e) => setTyped(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), close())} />
        <Sign icon="close" label={w('act.close')} class="icon-act bare" onClick={close} />
      </div>
      <div class="voice-found">
        {found.map((p) => <button key={p.id} class="start-option" type="button" onClick={() => add(p)}><span class="start-name">{p.name}</span>{size(p)}</button>)}
        {found.length === 0 && <p class="settings-sub">{w('voice.no_match')}</p>}
      </div>
    </div>
  );
}

function Languages({ v }: { v: View }) {
  const [finds, setFinds] = useState(false);
  return (
    <>
      <Head label={w('voice.languages')} {...(!finds && { act: w('voice.add'), onAct: () => setFinds(true) })} />
      {v.packs.filter((p) => p.state !== 'none').map((p) => <Language key={p.id} p={p} />)}
      {finds && <Finder packs={v.packs} close={() => setFinds(false)} />}
    </>
  );
}

/** The service's address or its model, kept on Enter or leaving; with nothing typed, the one Weft starts with. */
function Field({ of }: { of: 'address' | 'model' }) {
  const field = useSettingField(() => m.voice.value?.service[of] ?? '', async (text, was) => {
    if (text.trim() === was) return;
    const no = await setSetting(['voice', of], text.trim() || null);
    // One it cannot send to safely, or that is no address.
    if (no && of === 'address' && failed.value) failed.value = w('voice.fault.not_found');
  });
  return (
    <div class="set-row voice-set">
      <span class="set-label">{w(`voice.${of}`)}</span>
      <input class="set-command" aria-label={w(`voice.${of}`)} inputMode={of === 'address' ? 'url' : undefined} autocomplete="off" autocapitalize="off" spellcheck={false} {...field} />
      <Unsaved of={['voice', of]} />
    </div>
  );
}

/** Its key: typed unseen, sent to the machine, and never shown again. */
function Key({ has, machine }: { has: boolean; machine: string }) {
  const [types, setTypes] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => void (types && field.current?.focus()), [types]);
  const keep = () => {
    const key = field.current?.value.trim();
    setTypes(false);
    if (key) void does({ act: 'key', key });
  };
  const type = (word: string) => <button class="rf-link" type="button" onClick={() => setTypes(true)}>{w(word)}</button>;
  return (
    <div class="set-row voice-set">
      <span class="set-label">{w('voice.key')}</span>
      {types ? (
        <input class="set-command" type="password" ref={field} aria-label={w('voice.key')} autocomplete="off" onBlur={keep}
          onKeyDown={(e) => (e.key === 'Enter' ? e.currentTarget.blur() : e.key === 'Escape' && (e.stopPropagation(), (e.currentTarget.value = ''), setTypes(false)))} />
      ) : (
        <>
          <span class="set-label set-label--off">{has && fill('web.voice.key_saved', { machine })}</span>
          {type(has ? 'voice.key_replace' : 'voice.key_add')}
          {has && <Sign icon="bin" label={w('voice.key_remove')} class="icon-act bare" onClick={() => void does({ act: 'key', key: null })} />}
        </>
      )}
    </div>
  );
}

function Service({ v, machine }: { v: View; machine: string }) {
  const { test } = v.service;
  const [said, tone] = test === null ? ['', ''] : test === 'testing' ? [w('voice.testing'), 'set-label--off'] : test === 'works' ? [w('voice.works'), 'voice-works'] : [faultWord(test), 'voice-sent'];
  return (
    <>
      <Head label={w('voice.service')} />
      <Field of="address" />
      <Field of="model" />
      <Key has={v.service.key} machine={machine} />
      <div class="set-row voice-test">
        <span class={`set-label ${tone}`} role="status">{said}</span>
        <button class="small-act" type="button" disabled={test === 'testing'} onClick={() => void does({ act: 'test' })}>{w('voice.test')}</button>
      </div>
    </>
  );
}

export function VoiceSection({ machine }: { machine: string }) {
  const v = m.voice.value;
  if (!v) return null;
  return (
    <div class="rf set-section">
      <ReadBy v={v} machine={machine} />
      {v.by === 'computer' ? <Languages v={v} /> : <Service v={v} machine={machine} />}
    </div>
  );
}
