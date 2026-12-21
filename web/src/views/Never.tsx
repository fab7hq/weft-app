// What judges never do while an Eval reads.
import { useEffect, useState } from 'preact/hooks';
import * as m from '../machine';
import { withDeny } from '../settings';
import { fill, w } from '../words';
import { Asking } from './Wait';

type Rules = { judges?: { deny: string[]; from: string }; refused?: string };

/** What judges must not do through the machine, asked again whenever its settings change. */
function useNever(): Rules | null {
  const [rules, setRules] = useState<Rules | null>(null);
  const said = m.settings.value;
  useEffect(() => {
    void m.readSettings('rules').then((r) => setRules(r as Rules | null));
  }, [said]);
  return rules;
}

/** Set what judges must not do. */
function setDeny(lines: string[]) {
  void m.setSetting(['ringframe', 'eval', 'deny'], lines);
}

/** A text kept on Enter or leaving: a line judges must not do. */
function Typed({ value, keep, placeholder }: { value: string; keep: (v: string) => void; placeholder?: string }) {
  const [typed, setTyped] = useState(value);
  useEffect(() => setTyped(value), [value]);
  return (
    <input class="settings-input" value={typed} placeholder={placeholder} onInput={(e) => setTyped((e.target as HTMLInputElement).value)}
      onBlur={() => typed.trim() !== value && keep(typed.trim())} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
  );
}

/** A section's label, marked when only Advanced settings shows it, with its one act on the right. */
export function Head({ label, act, onAct, more = false }: { label: string; act?: string; onAct?: () => void; more?: boolean }) {
  return (
    <div class="rf-head">
      <span class="fab7-group">{label}{more && <span class="set-adv">{w('settings.advanced_mark')}</span>}</span>
      {act && <button class="rf-link" type="button" onClick={onAct}>{act}</button>}
    </div>
  );
}

/** While reading, Eval never: RingFrame's own lines until changed, each with Remove; + Add types one. */
export function EvalNever() {
  const rules = useNever();
  const [adding, setAdding] = useState(false);
  const layer = (m.settings.value?.machine.ringframe ?? {}) as { eval?: { deny?: string[] } };
  const deny = layer.eval?.deny;
  // Nothing set: RingFrame's own list, each line changed from there, once it is known.
  const listed = deny ?? rules?.judges?.deny;
  return (
    <div class="rf">
      <Head label={w('settings.eval.never')} act={listed && w('desktop.settings.add')} onAct={() => setAdding(!adding)} />
      {adding && listed && (
        <div class="set-add">
          <Typed value="" placeholder={w('settings.eval.never_new')} keep={(v) => (setAdding(false), v && setDeny(withDeny(listed, '+', v)))} />
        </div>
      )}
      {!listed && <p class="settings-sub">{rules?.refused ? <span class="ask-hint">{fill('desktop.settings.refused', { why: rules.refused })}</span> : <Asking words={w('desktop.settings.asking')} />}</p>}
      {listed?.map((line, i) => (
        <div key={i} class="set-row rf-deny">
          <span class="set-label"><span>{line}</span>{deny === undefined && <span class="set-tag set-tag--under">{w('settings.eval.built_in')}</span>}</span>
          {deny === undefined && <span class="set-tag set-tag--beside">{w('settings.eval.built_in')}</span>}
          <button class="rf-link" type="button" onClick={() => setDeny(withDeny(listed, i, null))}>{w('desktop.settings.remove')}</button>
        </div>
      ))}
    </div>
  );
}
