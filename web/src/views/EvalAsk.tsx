// Eval's dialog, at the foot of the window: what would be read, against what,
// and what can't be checked; who reads it, on which model. Proceed starts it,
// and nothing else does.
import { Fragment } from 'preact';
import { takesFocus } from '../keys';
import { useLayer } from '../layers';
import { type Reader, readerOf, rowsOf, scopeOf } from '../evalask';
import { type Asked, asked, openMenu, pick, proceed, readAgain, shut, standing } from '../evalasking';
import { link } from '../machine';
import * as m from '../said';
import { w } from '../words';
import { SkipRows } from './Skip';
import { Coming, FailedLine } from './Wait';

function ReadBy({ a, own, r }: { a: Asked; own: string; r: Reader }) {
  const starts = m.harnesses.value.filter((h) => h.project === a.project);
  const title = (h: string) => starts.find((s) => s.harness === h)?.title ?? h;
  const rows = a.menu === 'reader'
    ? starts.map((s) => {
      const off = standing.value.find((x) => x.harness === s.harness)?.not_ready;
      return { id: s.harness, name: s.title, note: off ? w('dialog.eval.not_ready') : s.harness === own ? w('dialog.eval.own') : '', on: s.harness === r.harness, off: !!off };
    })
    : (a.menu === 'model' ? r.models : a.menu === 'effort' ? r.efforts : []).map((x) => ({ id: x.id, name: x.name, note: '', on: x.id === (a.menu === 'model' ? r.model : r.effort)?.id, off: false }));
  return (
    <div class="pending-read">
      <span class="pending-read-label">{w('dialog.eval.read_by')}</span>
      <span class="reader">
        {a.menu && (
          <ul class="ask-to ask-to--open msg-menu" role="listbox" aria-label={w('dialog.eval.read_by')}>
            {rows.map((x) => (
              <li key={x.id} role="option" tabIndex={x.off ? -1 : 0} aria-selected={x.on} aria-disabled={x.off || undefined} class={x.on ? 'ask-to-option ask-to-option--active' : 'ask-to-option'}
                onClick={() => x.off || pick(x.id, r)}>
                <span class="ask-to-name">{x.name}</span>{x.note && <small>{x.note}</small>}
              </li>
            ))}
          </ul>
        )}
        <button class={a.menu === 'reader' ? 'small-act is-open' : 'small-act'} type="button" aria-haspopup="listbox" aria-expanded={a.menu === 'reader'} onClick={() => openMenu('reader')}>{title(r.harness)} <i aria-hidden="true">{a.menu === 'reader' ? '▴' : '▾'}</i></button>
      </span>
      {r.model && <button class="msg-pick" type="button" aria-label={w('composer.model')} aria-expanded={a.menu === 'model'} disabled={r.models.length === 0} onClick={() => openMenu('model')}>{r.model.name}</button>}
      {r.efforts.length > 0 && <button class="msg-pick msg-pick--effort" type="button" aria-label={w('composer.effort')} aria-expanded={a.menu === 'effort'} onClick={() => openMenu('effort')}>{r.effort?.name ?? w('desktop.settings.default')}</button>}
    </div>
  );
}

export function EvalAsk({ wide }: { wide: boolean }) {
  const a = asked.value;
  useLayer(!!a, 'dialog', shut);
  useLayer(!!a?.menu, 'menu', () => openMenu(null), '.pending-read');
  if (!a) return null;
  const settings = m.settings.value?.effective;
  const session = Object.values(m.sessions.value).map((t) => t.session).find((s) => s.unit === a.unit);
  const review = a.read.got?.review ?? null;
  const own = a.own ?? a.read.got?.agent ?? '';
  const r = readerOf(settings, own, a.picked, m.settings.value?.models, session);
  const now = Date.now();
  const rows = review && rowsOf(review, a.unit, a.project.split('/').pop()!, now, -new Date(now).getTimezoneOffset() * 60_000);
  const ready = link.value === 'connected' && (review?.to_read.files ?? 0) > 0;
  return (
    <div ref={takesFocus} tabIndex={-1} class="eval-ask pending-bar" role="dialog" aria-label={w(a.unit.startsWith('item:') ? 'dialog.eval.title' : 'dialog.eval.title_session')}>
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
        <button class="tree-act tree-act--go" type="button" disabled={!ready} onClick={() => void proceed(a, r)}>{w('request.proceed')}</button>
      </div>
    </div>
  );
}
