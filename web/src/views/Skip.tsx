// Files an Eval may not need to read, in its dialog, and what an Eval did not
// read, under its findings. Each finding shows its path, what it holds, the
// exact line that keeps it out and one button; nothing is written until it is
// pressed.
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import * as m from '../machine';
import { files } from '../evalask';
import { findingWhat, fixLabel, lineWords, notRead, type Finding, type Fix, type NotRead } from '../skip';
import { failed } from '../waits';
import { w } from '../words';
import { Dot } from './Wait';

/** A finding's line, as it is written into its file: on a phone it wraps only at its spaces. */
function Line({ fix }: { fix: Fix }) {
  return (
    <div class="skip-line">
      <span class="skip-file">{fix.file}</span>
      <code class="skip-code">{lineWords(fix.line).map((word, i) => <Fragment key={i}>{i > 0 && ' '}<span class="skip-word">{word}</span></Fragment>)}</code>
    </div>
  );
}

/** One finding: what it is, the line that keeps it out, and the button that takes it. */
function Row({ f, take, busy }: { f: Finding; take: (fix: Fix) => void; busy: boolean }) {
  return (
    <div class="skip-row">
      <span class="skip-mark" aria-hidden="true">■</span>
      <div class="skip-body">
        <div class="skip-what"><span class="skip-path">{f.path}</span> <span class="skip-about">{findingWhat(f)}</span></div>
        {f.fix && <Line fix={f.fix} />}
      </div>
      {f.fix && (
        <button class="small-act" type="button" aria-busy={busy || undefined} onClick={() => take(f.fix!)}>{busy && <Dot />}{fixLabel(f.fix)}</button>
      )}
    </div>
  );
}

/** What the Eval may not need to read: how many files, and each finding with
 * its line. A line added, it is counted again (`again`). */
export function SkipRows({ project, findings: found, again }: { project: string; findings: Finding[]; again: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const findings = found.filter((f) => f.fix);
  if (findings.length === 0) return null;
  const take = async (fix: Fix) => {
    if (busy) return;
    failed.value = null;
    setBusy(fix.line);
    failed.value = await m.addSkip(project, fix);
    if (!failed.value) await again();
    setBusy(null);
  };
  return (
    <>
      <div class="pending-reads">
        <span class="pending-reads-label">{w('dialog.eval.skip')}</span>
        <span class="pending-reads-what">{files(findings.reduce((n, f) => n + f.files, 0))} <span class="pending-reads-since">{w('dialog.eval.skip_what')}</span></span>
      </div>
      <div class="skips">
        {findings.map((f) => <Row key={`${f.kind}:${f.path}`} f={f} take={(fix) => void take(fix)} busy={busy !== null && busy === f.fix?.line} />)}
      </div>
    </>
  );
}

/** What an Eval counted and did not read, by kind and folder. */
export function NotReadSection({ rows }: { rows: NotRead[] }) {
  const said = notRead(rows);
  if (!said) return null;
  return (
    <section class="nr" aria-label={w('not_read.title')}>
      <div class="nr-head">
        <span class="nr-title">{w('not_read.title')}</span>
        <span class="nr-total">{`· ${said.total}`}</span>
      </div>
      {said.rows.map((r) => (
        <div key={r.kind} class="nr-row">
          <span class="nr-count">{r.count}</span>
          <span class="nr-where">
            {r.where.map((f, i) => <span key={f}>{i > 0 && ' · '}<span class="nr-path">{f}</span></span>)}
            {r.more && ` ${r.more}`}
          </span>
        </div>
      ))}
    </section>
  );
}
