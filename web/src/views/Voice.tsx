// Settings' Voice: the languages the machine reads speech in.
import { useEffect, useRef, useState } from 'preact/hooks';
import * as m from '../said';
import { does } from '../speech';
import { type Pack, type View, find, megabytes } from '../voice';
import { fill, w } from '../words';
import { Sign } from './Icon';
import { Head } from './Never';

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

export function VoiceSection() {
  const v = m.voice.value;
  if (!v) return null;
  return (
    <div class="rf set-section">
      <Languages v={v} />
    </div>
  );
}
