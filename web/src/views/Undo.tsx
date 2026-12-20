// Undo of a rejected Eval's work: one dialog, in the bar's place. It lists
// the project's commits from the one the work started on up to now, newest
// first, that one picked already; the person may pick a later one, and Undo
// has the work's agent put the code back to it.
import { signal } from '@preact/signals';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import * as m from '../machine';
import { commitCount, commitsRead, undoMessage, type Commit } from '../undo';
import { decidedAt } from '../seal';
import { w } from '../words';
import { Sign } from './Icon';
import { during, failed, why } from '../waits';

/** The work being undone, and its commits. */
export const undoing = signal<{ project: string; eval: string; commits: Commit[] } | null>(null);

/** Read the commits Undo offers, then open its dialog; why not stays said where Undo was pressed. */
export async function undo(project: string, eval_: string): Promise<void> {
  const answer = await m.request(commitsRead(project, eval_));
  if (answer?.type !== 'ok') return void (failed.value = answer ? why(answer) : w('web.why.not_connected'));
  const commits = (answer.commits as { commits: Commit[] }).commits;
  if (commits.some((c) => c.start)) undoing.value = { project, eval: eval_, commits };
  else failed.value = w('wait.no_start');
}

export function UndoDialog() {
  const on = undoing.value;
  const [picked, setPicked] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const chosen = on?.commits.find((c) => c.id === picked) ?? on?.commits.find((c) => c.start);
  const close = () => {
    undoing.value = null;
    setPicked(null);
  };
  // The list can be long: it opens on the commit picked, at its foot.
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' });
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [on?.eval]);
  if (!on || !chosen) return null;
  // Undoing… in the bar's place until the machine answers; why not, there, after.
  const go = async () => {
    close();
    await during({ words: w('wait.undoing'), about: `${chosen.short} ${chosen.subject}` }, () => m.request({ type: 'act', ...undoMessage(on.project, on.eval, chosen.id) }));
    decidedAt.value = Date.now();
  };
  return (
    <div class="pending-bar undo-bar" role="dialog" aria-label={w('dialog.undo.title')}>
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
        <button type="button" class="tree-act tree-act--warn" onClick={() => void go()}>{w('offer.undo')}</button>
      </div>
    </div>
  );
}
