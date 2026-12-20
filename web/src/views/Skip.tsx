// Files an Eval should skip, in a project's settings, and what an Eval did
// not read, under its findings. Each finding shows its path, what it holds, the exact line
// that keeps it out and one button; nothing is written until it is pressed.
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import * as m from '../machine';
import { findingWhat, fixLabel, inSettings, lineWords, notRead, type Finding, type Fix, type NotRead } from '../skip';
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
        <div class="skip-what"><span class="skip-path">{f.path}</span>{' '}<span class="skip-about">{`— ${findingWhat(f)}`}</span></div>
        {f.fix && <Line fix={f.fix} />}
      </div>
      {f.fix && (
        <button class="skip-take" type="button" aria-busy={busy || undefined} onClick={() => take(f.fix!)}>{busy && <Dot />}{fixLabel(f.fix)}</button>
      )}
    </div>
  );
}

/** Take a finding's line: one at a time; what the machine would not do stays said until the next press. */
function useTake(project: string): [take: (fix: Fix) => void, busy: string | null, refused: string | null] {
  const [busy, setBusy] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const take = (fix: Fix) => {
    if (busy) return;
    setBusy(fix.line);
    setRefused(null);
    void m.addSkip(project, fix).then((why) => {
      setBusy(null);
      setRefused(why);
    });
  };
  return [take, busy, refused];
}

/** A project's settings section: every finding with its line and button, and Check again; none, a quiet ✓. */
export function SkipSection({ project }: { project: string }) {
  const [take, busy, refused] = useTake(project);
  const [checking, setChecking] = useState(false);
  const [unchecked, setUnchecked] = useState<string | null>(null);
  const said = m.skips.value[project];
  const findings = said ? inSettings(said) : null;
  const again = () => {
    if (checking) return;
    setChecking(true);
    setUnchecked(null);
    void m.checkSkip(project).then((why) => {
      setChecking(false);
      setUnchecked(why);
    });
  };
  return (
    <section class="skip-section" aria-label={w('skip.title')}>
      <div class="skip-head">
        <span class="skip-head-title">{w('skip.title')}</span>
        <button class="skip-again" type="button" aria-busy={checking || undefined} onClick={again}>{checking && <Dot />}{w('skip.check_again')}</button>
      </div>
      {findings && findings.length === 0 && (
        <div class="skip-none" role="status">
          <span class="skip-mark" aria-hidden="true">✓</span>
          <span>{w('skip.none')}</span>
        </div>
      )}
      {findings && findings.length > 0 && (
        <div class="skip-list skip-list--settings">
          {findings.map((f) => <Row key={`${f.kind}:${f.path}`} f={f} take={take} busy={busy !== null && busy === f.fix?.line} />)}
        </div>
      )}
      {(refused || unchecked) && <p class="settings-sub ask-hint skip-refused" role="alert">{refused ?? unchecked}</p>}
    </section>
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
