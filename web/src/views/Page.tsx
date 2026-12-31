// A page about one thing: its title and how it stands, what it is about, its
// facts, then what it holds and what may be done. On a phone its title stands
// beside the way back, and its acts under it.
import type { ComponentChildren } from 'preact';
import { back } from '../nav';
import type { Reading } from '../reading';
import { fill, w } from '../words';
import { Sign } from './Icon';
import { Coming, FailedLine, ReadFailed } from './Wait';
import { NotKnown } from './Note';

/** A page before its read answers: lines breathing where it will be, or why
 * it failed, in amber, and Try again. */
export function Still({ r }: { r: Reading<unknown> }) {
  if (r.failed) return <ReadFailed text={fill('wait.could_not_read', { why: r.failed })} again={r.again} />;
  return (
    <>
      <Coming />
      <Coming lines={[70, 45]} />
    </>
  );
}

/** A piece of work's three facts, kept apart: what was done, what its Eval found, what the person decided. */
export function Facts({ rows }: { rows: [string, ComponentChildren][] }) {
  return <div class="facts3">{rows.map(([name, said]) => <span key={name}><i>{w(name)}</i>{said}</span>)}</div>;
}

/** One of a page's numbered rows: its small label, its words, what is said under them, and where it leads. */
export function Step({ n, kind, tone = '', text, shown, asides = [], go, children }: { n: number; kind: string; tone?: string; text: string; /** Its text as it is drawn, when an agent wrote it. */ shown?: ComponentChildren; asides?: string[]; go?: (() => void) | null; children?: ComponentChildren }) {
  const body = (
    <>
      <span class="step-n">{n}</span>
      <span class="step-body">
        <span class="step-kind">{kind}</span>
        <span class={`step-text ${tone}`}>{shown ?? text}</span>
        {asides.map((a) => <span key={a} class="step-aside">{a}</span>)}
      </span>
    </>
  );
  if (!go) return <div class="step" role="group" aria-label={`${kind}: ${text}`}>{body}</div>;
  return (
    <button class="step step--link" type="button" aria-label={`${kind}: ${text}`} onClick={go}>
      {body}
      {children ?? <span class="step-view" aria-hidden="true">›</span>}
    </button>
  );
}

/** A row of words with its small label, and where it leads. */
export function Row({ kind, aside, go, children }: { kind: string; aside?: string; go?: (() => void) | null; children: ComponentChildren }) {
  const body = (
    <span class="step-body">
      <span class="step-kind">{kind}</span>
      <span class="step-text">{children}</span>
      {aside && <span class="step-aside">{aside}</span>}
    </span>
  );
  if (!go) return <div class="step">{body}</div>;
  return <button class="step step--link" type="button" onClick={go}>{body}<span class="step-view" aria-hidden="true">›</span></button>;
}

export function Page({ title, bar, status, tone = 'faint', aside, facts, from, wide, acts, close = false, plain = false, children }: {
  title: string;
  /** What a phone's bar says in its place, a title too long for it under the bar. */
  bar?: string;
  status?: string;
  tone?: string;
  aside?: string;
  facts?: ComponentChildren;
  /** The page a phone goes back to, by name. */
  from: string;
  wide: boolean;
  acts?: ComponentChildren;
  /** On a desktop, ✕ back to the page it was opened from. */
  close?: boolean;
  /** What it holds lays itself out. */
  plain?: boolean;
  children: ComponentChildren;
}) {
  const stands = status && <span class={`work-status ${tone}`}>{status}</span>;
  const head = (
    <div class="unit-head">
      {wide && <div class="unit-title-row"><span class="unit-title">{title}</span>{stands}{close && <Sign icon="close" class="icon-act bare" label={w('team.close')} onClick={back} />}</div>}
      {!wide && bar && <span class="unit-title">{title}</span>}
      {aside && <span class="unit-aside">{aside}</span>}
      {facts}
    </div>
  );
  const body = (
    <div class="detail-pane" role="region" aria-label={title}>
      {(wide || aside || facts) && head}
      {plain ? children : <div class="detail unit-body">{children}</div>}
      <FailedLine />
      {acts && <div class={wide ? 'detail-acts detail-acts--wide' : 'detail-acts'}><span class="spacer" />{acts}</div>}
    </div>
  );
  if (wide) return body;
  return (
    <div class="app">
      <div class="appbar">
        <button class="back" type="button" onClick={back}>{`‹ ${from}`}</button>
        <h1>{bar ?? title}</h1>
        <span class="spacer" />
        {stands}
      </div>
      <NotKnown />
      {body}
    </div>
  );
}
