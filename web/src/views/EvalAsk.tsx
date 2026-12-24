// Eval's dialog, at the foot of the window: what would be read, against what,
// and what can't be checked; who reads it, on which model. Proceed starts it,
// and nothing else does.
import { signal } from '@preact/signals';
import { Fragment } from 'preact';
import { byOn } from '../jobs';
import { useLayer } from '../layers';
import { type Picked, type Reader, type Reviewed, openMessage, readerOf, rowsOf, scopeOf } from '../evalask';
import * as m from '../machine';
import { type View, forget, go, here, put, swap } from '../nav';
import { type Read, failed, readOf } from '../waits';
import { w } from '../words';
import type { Supported } from '../apps';
import { SkipRows } from './Skip';
import { Coming, FailedLine } from './Wait';

interface Asked {
  project: string;
  unit: string;
  /** Whose work it is, where that is known before it is read. */
  own: string | null;
  /** Names this one request: asked twice, it opens one Eval. */
  request: string;
  read: Read<Reviewed>;
  picked: Picked;
  menu: 'reader' | 'model' | 'effort' | null;
  /** The page it was asked on, which its Eval's page goes back to. */
  from: string;
}

const asked = signal<Asked | null>(null);
/** Whose Eval was asked for here and is not answered yet: the machine may say its job only later. */
const proceeding = signal<readonly string[]>([]);
const unitKey = (project: string, unit: string) => `${project}\n${unit}`;

/** An Eval of this unit is being opened, here or anywhere: its button takes no press. */
export const evalOpens = (project: string, unit: string): boolean =>
  proceeding.value.includes(unitKey(project, unit)) || byOn(project, { work: unit }, ['eval_open']) !== null;

/** How each agent app stands, as the machine last said: one that is not ready cannot read. */
const standing = signal<Supported[]>([]);
const change = (to: Partial<Asked>) => asked.value && (asked.value = { ...asked.value, ...to });

/** Open the dialog on a unit: nothing starts until Proceed. */
export function askEval(project: string, unit: string, own: string | null, from: string): void {
  failed.value = null;
  asked.value = { project, unit, own, from, request: crypto.randomUUID(), read: { got: null, failed: null }, picked: { harness: null, model: null, effort: null }, menu: null };
  void m.askSettings();
  void m.readSettings('harnesses').then((r) => Array.isArray(r) && (standing.value = r as Supported[]));
  void readAgain();
}

/** What it would read, read now. */
async function readAgain(): Promise<void> {
  const { project, unit, request } = asked.value!;
  const r = await m.request({ type: 'read', what: 'review', project, unit });
  if (r && asked.value?.request === request) change({ read: readOf(r, 'review') });
}

function ReadBy({ a, own, r }: { a: Asked; own: string; r: Reader }) {
  const starts = m.harnesses.value.filter((h) => h.project === a.project);
  const title = (h: string) => starts.find((s) => s.harness === h)?.title ?? h;
  const open = (menu: Asked['menu']) => change({ menu: a.menu === menu ? null : menu });
  const rows = a.menu === 'reader'
    ? starts.map((s) => {
      const off = standing.value.find((x) => x.harness === s.harness)?.not_ready;
      return { id: s.harness, name: s.title, note: off ? w('dialog.eval.not_ready') : s.harness === own ? w('dialog.eval.own') : '', on: s.harness === r.harness, off: !!off };
    })
    : (a.menu === 'model' ? r.models : a.menu === 'effort' ? r.efforts : []).map((x) => ({ id: x.id, name: x.name, note: '', on: x.id === (a.menu === 'model' ? r.model : r.effort)?.id, off: false }));
  const pick = (id: string) => change({
    menu: null,
    // A model is its app's, and an effort its model's.
    picked: a.menu === 'reader' ? { harness: id, model: null, effort: null } : a.menu === 'model' ? { ...a.picked, harness: r.harness, model: id, effort: null } : { ...a.picked, harness: r.harness, model: r.model?.id ?? null, effort: id },
  });
  return (
    <div class="pending-read">
      <span class="pending-read-label">{w('dialog.eval.read_by')}</span>
      <span class="reader">
        {a.menu && (
          <ul class="ask-to ask-to--open msg-menu" role="listbox" aria-label={w('dialog.eval.read_by')}>
            {rows.map((x) => (
              <li key={x.id} role="option" tabIndex={x.off ? -1 : 0} aria-selected={x.on} aria-disabled={x.off || undefined} class={x.on ? 'ask-to-option ask-to-option--active' : 'ask-to-option'}
                onClick={() => x.off || pick(x.id)} onKeyDown={(e) => e.key === 'Enter' && !x.off && pick(x.id)}>
                <span class="ask-to-name">{x.name}</span>{x.note && <small>{x.note}</small>}
              </li>
            ))}
          </ul>
        )}
        <button class={a.menu === 'reader' ? 'small-act is-open' : 'small-act'} type="button" aria-haspopup="listbox" aria-expanded={a.menu === 'reader'} onClick={() => open('reader')}>{title(r.harness)} <i aria-hidden="true">{a.menu === 'reader' ? '▴' : '▾'}</i></button>
      </span>
      {r.model && <button class="msg-pick" type="button" aria-label={w('composer.model')} aria-expanded={a.menu === 'model'} disabled={r.models.length === 0} onClick={() => open('model')}>{r.model.name}</button>}
      {r.efforts.length > 0 && <button class="msg-pick msg-pick--effort" type="button" aria-label={w('composer.effort')} aria-expanded={a.menu === 'effort'} onClick={() => open('effort')}>{r.effort?.name ?? w('desktop.settings.default')}</button>}
    </div>
  );
}

export function EvalAsk({ wide }: { wide: boolean }) {
  const a = asked.value;
  const shut = () => (asked.value = null);
  useLayer(!!a, 'dialog', shut);
  useLayer(!!a?.menu, 'menu', () => change({ menu: null }), '.pending-read');
  if (!a) return null;
  const settings = m.settings.value?.effective;
  const session = Object.values(m.sessions.value).map((t) => t.session).find((s) => s.unit === a.unit);
  const review = a.read.got?.review ?? null;
  const own = a.own ?? a.read.got?.agent ?? '';
  const r = readerOf(settings, own, a.picked, m.settings.value?.models, session);
  const now = Date.now();
  const rows = review && rowsOf(review, a.unit, a.project.split('/').pop()!, now, -new Date(now).getTimezoneOffset() * 60_000);
  const ready = m.link.value === 'connected' && (review?.to_read.files ?? 0) > 0;
  const proceed = async () => {
    const asks = m.request(openMessage(a.project, a.unit, a.request, r));
    shut();
    // Its page opens at once, its steps under way, until it has an id.
    const machine = m.current.value?.id ?? '';
    const opening: View = { name: 'eval_opening', machine, project: a.project, unit: a.unit, from: a.from };
    const key = unitKey(a.project, a.unit);
    if (asks) {
      proceeding.value = [...proceeding.value, key];
      go(opening);
    }
    const said = await asks;
    proceeding.value = proceeding.value.filter((k) => k !== key);
    const answer = m.answered(said);
    const eval_ = 'answer' in answer ? answer.answer.eval : undefined;
    if (typeof eval_ === 'string') return put(opening, { name: 'eval', machine, project: a.project, eval: eval_ });
    // What stops with projects' own settings is read there first, in its place.
    if (said?.code === 'settings_review' && here() === opening) return swap({ name: 'settings', machine: m.current.value?.id, section: 'eval' });
    forget((v) => v === opening);
    if ('why' in answer) failed.value = answer.why;
  };
  return (
    <div class="eval-ask pending-bar" role="dialog" aria-label={w(a.unit.startsWith('item:') ? 'dialog.eval.title' : 'dialog.eval.title_session')}>
      <div class="pending-head">
        <span class="pending-what">{w(a.unit.startsWith('item:') ? 'dialog.eval.title' : 'dialog.eval.title_session')}</span>
        {review && own && <span class="pending-into">{scopeOf(review, own, now, -new Date(now).getTimezoneOffset() * 60_000, wide)}</span>}
      </div>
      {own && <ReadBy a={a} own={own} r={r} />}
      {!review && !a.read.failed && <Coming lines={[60, 40]} />}
      {a.read.failed && <p class="pending-why ask-hint" role="alert">{a.read.failed}</p>}
      {rows?.map((row, i) => (
        <Fragment key={i}>
          <div class="pending-reads">
            <span class="pending-reads-label">{row.name}</span>
            <span class="pending-reads-what">{i === 0 ? <span class="mono">{row.strong}</span> : row.strong}{row.rest && <> <span class="pending-reads-since">{row.rest}</span></>}</span>
          </div>
          {i === 0 && <SkipRows project={a.project} findings={review!.skip} again={readAgain} />}
        </Fragment>
      ))}
      <FailedLine />
      <div class="pending-acts">
        <span class="spacer" />
        <button class="tree-act" type="button" onClick={shut}>{w('act.close')}</button>
        <button class="tree-act tree-act--go" type="button" disabled={!ready} onClick={() => void proceed()}>{w('request.proceed')}</button>
      </div>
    </div>
  );
}
