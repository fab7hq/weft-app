// Undo of a rejected Eval's work: one dialog, in the bar's place. It lists
// the project's commits from the one the work started on up to now, newest
// first, that one picked already; the person may pick a later one, and Undo
// has the work's agent put the code back to it.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { takesFocus } from '../keys';
import { useLayer } from '../layers';
import { commitCount } from '../undo';
import { putBack, shut, undoing } from '../undoing';
import { w } from '../words';
import { Sign } from './Icon';

export function UndoDialog() {
  const on = undoing.value;
  const [picked, setPicked] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const chosen = on?.commits.find((c) => c.id === picked) ?? on?.commits.find((c) => c.start);
  const close = () => {
    shut();
    setPicked(null);
  };
  // The list can be long: it opens on the commit picked, at its foot.
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [on?.eval]);
  useLayer(!!on && !!chosen, 'dialog', close);
  if (!on || !chosen) return null;
  const go = () => {
    close();
    void putBack(on.project, on.eval, chosen);
  };
  return (
    <div ref={takesFocus} tabIndex={-1} class="pending-bar undo-bar" role="dialog" aria-label={w('dialog.undo.title')}>
      <div class="pending-head">
        <span class="pending-what">{w('dialog.undo.title')}</span>
        <span class="spacer" />
        <Sign icon="close" class="icon-act bare" label={w('act.close')} onClick={close} />
      </div>
      <div class="undo-put">
        <div class="undo-label">
          <span class="ask-eyebrow">{w('dialog.undo.put_back')}</span>
          <span class="undo-count">{commitCount(on.commits.length)}</span>
        </div>
        <div class="undo-commits" role="radiogroup" aria-label={w('dialog.undo.put_back')} ref={list}>
          {on.commits.map((c) => (
            <button key={c.id} type="button" class="undo-commit" role="radio" aria-checked={c.id === chosen.id} onClick={() => setPicked(c.id)}>
              <span class="undo-dot" />
              <span class="undo-short">{c.short}</span>
              <span class="undo-subject">{c.subject}</span>
              {c.start && <span class="undo-started">{w('dialog.undo.started')}</span>}
              <span class="undo-when">{c.when}</span>
            </button>
          ))}
        </div>
      </div>
      <div class="pending-acts">
        <span class="spacer" />
        <button type="button" class="tree-act tree-act--warn" onClick={go}>{w('offer.undo')}</button>
      </div>
    </div>
  );
}
