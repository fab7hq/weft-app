// The decision on an Eval, in one dialog. When the Eval left questions, they
// come first, one at a time, each answered before the next, then a review of
// every answer with the decision and its optional reason, and only there
// Seal; they take the screen below the bar. With none, it stays in the bar's
// place: the decision (accepted unless another is picked) and, for the
// others, an optional reason. Picking sends nothing; Seal records it all at
// once, and nothing is sent to an agent.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { takesFocus } from '../keys';
import { useLayer } from '../layers';
import { current } from '../machine';
import * as A from '../answering';
import { DISPOSITIONS, type Disposition, type NoteOn, reasonsFor } from '../seal';
import { type SealDialog as Dialog, sealDialog, sealing } from '../sealing';
import { fill, w } from '../words';
import { Sign } from './Icon';
import { RuleBlock } from './Rule';
import { PhoneBar } from './Tree';
import { Dot } from './Wait';

/** A tone's colours, as CSS properties: its fill, its text on a tinted ground, and that ground. */
const TONES: Record<A.Tone, [string, string, string]> = {
  teal: ['--fab7-teal', '--fab7-teal', '--fab7-teal-bg'],
  blue: ['--fab7-accent', '--fab7-accent', '--fab7-selected'],
  amber: ['--fab7-amber', '--fab7-amber-text', '--fab7-amber-bg'],
  red: ['--fab7-danger', '--fab7-danger', '--fab7-danger-bg'],
  grey: ['--fab7-muted', '--fab7-muted', '--fab7-surface'],
};
export const tone = (t: A.Tone) => {
  const [c, t2, b] = TONES[t];
  return `--c: var(${c}); --t: var(${t2}); --b: var(${b})`;
};

/** A word as a button says it: its first letter capital. */
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function SealDialog({ wide }: { wide: boolean }) {
  const on = sealing.value;
  const d = useMemo(sealDialog, []);
  const [disposition, reason, questions, sent, why] = [d.disposition.value, d.reason.value, d.questions.value, d.sent.value, d.why.value];
  useLayer(!!on && !sent, 'dialog', d.close);
  // Its Eval's questions are read once, as it opens.
  useEffect(() => (on ? d.read(on) : undefined), [on, d.tries.value]);
  if (!on || sent) return null;
  const seal = () => void d.seal(on);
  const tick = d.note.value && <NoteTick on={d.note.value} ticked={d.noted.value} set={(x) => (d.noted.value = x)} />;
  const work = on.title;
  const agent = on.agent ?? w('dialog.seal.agent');
  const leave = <Sign icon="close" class="icon-act bare" label={w('act.close')} onClick={d.close} />;

  if (questions === 'reading') {
    return (
      <div ref={takesFocus} tabIndex={-1} class="pending-bar seal-bar" role="dialog" aria-label={w('dialog.seal.title')}>
        <div class="pending-head">
          <span class="pending-what">{w('dialog.seal.title')}</span>
          <span class="pending-into">{work}</span>
          <span class="spacer" />
          {leave}
        </div>
        <p class="pending-why wait-inline" aria-busy="true"><Dot />{w('seal.q.reading')}</p>
      </div>
    );
  }

  if (questions && 'failed' in questions) {
    return (
      <div ref={takesFocus} tabIndex={-1} class="pending-bar seal-bar" role="dialog" aria-label={w('dialog.seal.title')}>
        <div class="pending-head">
          <span class="pending-what">{w('dialog.seal.title')}</span>
          <span class="pending-into">{work}</span>
          <span class="spacer" />
          {leave}
        </div>
        <p class="pending-why ask-hint" role="alert">{questions.failed}</p>
        <div class="pending-acts">
          <span class="spacer" />
          <button type="button" class="tree-act tree-act--go" onClick={d.again}>{w('wait.try_again')}</button>
        </div>
      </div>
    );
  }

  if (questions) {
    const title = fill('seal.q.title', { title: on.title });
    const q = A.shown(questions);
    return (
      <div ref={takesFocus} tabIndex={-1} class="seal-asks" role="dialog" aria-label={title}>
        {!wide && current.value && <PhoneBar machine={current.value} />}
        <div class={`seal-col${q ? '' : ' seal-col--review'}`}>
          <div class="seal-top">
            <span class="seal-title">{title}{on.scope && <span class="seal-of">{` · ${on.scope}`}</span>}</span>
            <span class="spacer" />
            <span>{q ? A.counter(questions) : fill('seal.q.all_answered', { n: String(questions.questions.length) })}</span>
            {leave}
          </div>
          <div class="seal-progress" role="progressbar" aria-valuemin={0} aria-valuemax={questions.questions.length} aria-valuenow={Math.min(questions.at + 1, questions.questions.length)}>
            <div style={{ width: `${(100 * Math.min(questions.at + 1, questions.questions.length)) / questions.questions.length}%` }} />
          </div>
          {on.scope && <p class="seal-scope">{on.scope}</p>}
          {q
            ? <Asking d={d} a={questions} q={q} />
            : <Review d={d} a={questions} agent={agent} tick={tick} seal={seal} />}
        </div>
      </div>
    );
  }

  const records = fill(reason ? 'dialog.seal.records_why' : 'dialog.seal.records', { disposition: w(`seal.d.${disposition}`), work, agent });
  return (
    <div ref={takesFocus} tabIndex={-1} class="pending-bar seal-bar" role="dialog" aria-label={w('dialog.seal.title')}>
      <div class="pending-head">
        <span class="pending-what">{w('dialog.seal.title')}</span>
        <span class="pending-into">{work}</span>
        <span class="spacer" />
        {leave}
      </div>
      <div class="seal-kv">
        <span class="ask-eyebrow">{w('dialog.seal.decision')}</span>
        <Decisions disposition={disposition} pick={d.pick} />
      </div>
      {reasonsFor(disposition).length > 0 && (
        <div class="seal-kv">
          <span class="ask-eyebrow">{w('dialog.seal.why')}<span class="seal-optional seal-optional--inline">{` · ${w('dialog.seal.optional')}`}</span></span>
          <Reasons disposition={disposition} reason={reason} setReason={(x) => (d.reason.value = x)} />
          <span class="seal-optional seal-optional--after">{w('dialog.seal.optional')}</span>
        </div>
      )}
      {tick && <div class="seal-kv"><span class="ask-eyebrow seal-key--git">{w('seal.q.git')}</span>{tick}</div>}
      {why && <p class="pending-why ask-hint" role="alert">{why}</p>}
      <div class="pending-acts">
        <span class="pending-why seal-records">{records}</span>
        <button type="button" class="tree-act tree-act--go" onClick={seal}>{w('act.seal')}</button>
      </div>
    </div>
  );
}

/** The tick for a Git note of this Seal, and the commit it would go on. */
function NoteTick({ on, ticked, set }: { on: NoteOn; ticked: boolean; set: (on: boolean) => void }) {
  return (
    <label class="tick">
      <input type="checkbox" checked={ticked} onChange={(e) => set(e.currentTarget.checked)} />
      <span>{w('seal.note')} <span class="tick-on">{fill('seal.note_on', on)}</span></span>
    </label>
  );
}

/** The decision, each in its own colour: the one picked fills with it, the others are outlined with a dot of theirs. */
function Decisions({ disposition, pick }: { disposition: Disposition; pick: (d: Disposition) => void }) {
  return (
    <div class="seal-seg seal-seg--decision" role="radiogroup" aria-label={w('seal.q.decision')}>
      {DISPOSITIONS.map((d) => (
        <button key={d} type="button" class="seal-opt" role="radio" aria-checked={d === disposition} style={tone(A.decisionTone(d))} onClick={() => pick(d)}>
          <i class="seal-dot" aria-hidden="true" />{capital(w(`seal.d.${d}`))}
        </button>
      ))}
    </div>
  );
}

/** The optional reasons of a decision that is not a yes: the one picked in its decision's colour. */
function Reasons({ disposition, reason, setReason }: { disposition: Disposition; reason: string | null; setReason: (r: string | null) => void }) {
  return (
    <div class="seal-seg seal-seg--reason" role="radiogroup" aria-label={w('seal.q.why')} style={tone(A.decisionTone(disposition))}>
      {reasonsFor(disposition).map((r) => (
        <button key={r} type="button" class="seal-opt" role="radio" aria-checked={r === reason} onClick={() => setReason(r === reason ? null : r)}>{capital(w(`seal.r.${r}`))}</button>
      ))}
    </div>
  );
}

/** One question: where it comes from, the behaviour, why, what it asks, its answers; Back and Next. */
function Asking({ d, a, q }: { d: Dialog; a: A.Answering; q: A.Question }) {
  const [words, open] = [d.words.value, d.open.value];
  // Your own words… picked: its field opens and takes the keyboard.
  const opening = useRef(false);
  const given = a.given[a.at];
  const takesWords = A.answersOf(q).includes('words');
  const typed = takesWords && words.trim() !== '';
  const readings = A.readingsOf(q);
  const reading = A.isReading(q, given);
  // Typed words are the answer; a reading or Not sure only while nothing is typed.
  const picked = (answer: string) => !typed && given?.answer === answer && !reading;
  const pickedReading = (r: string) => !typed && reading && given?.words === r;
  const ready = typed || (!!given && (given.answer !== 'words' || reading));
  const back = A.back(a);
  const before = A.beforeLine(q);
  const label = A.label(q);
  const rule = A.ruleOf(q);
  const changed = A.changedLine(q);
  return (
    <>
      {before && <p class="seal-before">{before}</p>}
      <p class="seal-behaviour">{q.behaviour}</p>
      {rule ? (
        <div class="seal-rule"><RuleBlock label={rule.label} quote={rule.quote} /></div>
      ) : changed ? (
        <p class="seal-why">{changed[0]}<span class="seal-file">{changed[1]}</span>{changed[2]}</p>
      ) : q.why && <p class="seal-why">{q.why}</p>}
      <p class="seal-label" id="seal-label">{label}</p>
      <div class="seal-answers" role="radiogroup" aria-labelledby="seal-label">
        {readings.map((r) => (
          <button key={`reading-${r}`} type="button" class="seal-answer seal-answer--reading" role="radio" aria-checked={pickedReading(r)} style={tone(A.answerTone('words'))} onClick={() => d.answer('words', r)}>
            <i class="seal-dot" aria-hidden="true" /><span>{r}</span>{pickedReading(r) && <span class="seal-check">✓</span>}
          </button>
        ))}
        {A.answersOf(q).map((x) => x === 'words' && !(open || typed)
          ? (
            // Your own words…: an answer like the others, until picked opens its field.
            <button key={x} type="button" class="seal-answer" role="radio" aria-checked={false} style={tone(A.answerTone(x))} onClick={() => ((opening.current = true), (d.open.value = true))}>
              <i class="seal-dot" aria-hidden="true" /><span>{w('seal.a.words')}</span>
            </button>
          )
          : x === 'words'
          ? (
            <label key={x} class="seal-answer seal-answer--words" data-typed={typed || undefined} style={tone(A.answerTone(x))}>
              <i class="seal-dot" aria-hidden="true" />
              <input type="text" value={words} ref={(el) => {
                if (el && opening.current) (opening.current = false), el.focus();
              }} placeholder={w('seal.a.words')} aria-label={w('seal.a.words')} onInput={(e) => (d.words.value = e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && d.next()} />
            </label>
          )
          : (
            <button key={x} type="button" class="seal-answer" role="radio" aria-checked={picked(x)} style={tone(A.answerTone(x))} onClick={() => d.answer(x)}>
              <i class="seal-dot" aria-hidden="true" /><span>{A.answerWords(x)}</span>{picked(x) && <span class="seal-check">✓</span>}
            </button>
          ))}
      </div>
      <div class="seal-acts">
        <button type="button" class="seal-quiet seal-back" data-waits={!back || undefined} onClick={() => back && d.show(back)}>{w('seal.q.back')}</button>
        <span class="spacer" />
        <button type="button" class="seal-go" data-waits={!ready || undefined} onClick={d.next}>{w('seal.q.next')}</button>
      </div>
    </>
  );
}

/** Every answer, each with Change; the decision and its reason; Back and Seal. */
function Review({ d, a, agent, tick, seal }: { d: Dialog; a: A.Answering; agent: string; tick: ComponentChildren; seal: () => void }) {
  const [disposition, reason, why] = [d.disposition.value, d.reason.value, d.why.value];
  const back = A.back(a);
  return (
    <>
      <h2 class="seal-answers-title">{w('seal.q.your_answers')}</h2>
      <ul class="seal-review">
        {a.questions.map((q, i) => {
          const g = a.given[i];
          const before = A.beforeLine(q);
          const answer = g?.answer ?? 'not_sure';
          return (
            <li key={q.id} class="seal-row">
              <div class="seal-row-text">
                <span>{q.behaviour}</span>
                {before && <span class="seal-before">{before}</span>}
              </div>
              <div class="seal-row-answer">
                <span class="seal-pill" style={tone(A.answerTone(answer))}><i class="seal-dot" aria-hidden="true" />{A.answerWords(answer, g?.words)}</span>
                <span class="spacer" />
                <Sign icon="edit" class="seal-quiet is-icon" label={`${w('seal.q.change')}: ${q.behaviour}`} onClick={() => d.show(A.change(a, i))} />
              </div>
            </li>
          );
        })}
      </ul>
      <div class="seal-decide">
        <span class="seal-key">{w('seal.q.decision')}</span>
        <Decisions disposition={disposition} pick={d.pick} />
      </div>
      {reasonsFor(disposition).length > 0 && (
        <div class="seal-decide">
          <span class="seal-key">{w('seal.q.why')}<span class="seal-optional seal-optional--inline">{` · ${w('dialog.seal.optional')}`}</span></span>
          <Reasons disposition={disposition} reason={reason} setReason={(x) => (d.reason.value = x)} />
          <span class="seal-optional seal-optional--after">{w('dialog.seal.optional')}</span>
        </div>
      )}
      {tick && <div class="seal-decide"><span class="seal-key seal-key--git">{w('seal.q.git')}</span>{tick}</div>}
      {why && <p class="pending-why ask-hint" role="alert">{why}</p>}
      <div class="seal-acts seal-acts--review">
        <button type="button" class="seal-quiet seal-back" data-waits={!back || undefined} onClick={() => back && d.show(back)}>{w('seal.q.back')}</button>
        <span class="spacer" />
        <span class="seal-records">{fill('seal.q.records', { agent })}</span>
        {A.maySeal(a) && <button type="button" class="seal-go" onClick={seal}>{w('act.seal')}</button>}
      </div>
    </>
  );
}
