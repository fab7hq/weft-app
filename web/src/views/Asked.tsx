// The confirmation in the bar's place while the machine waits for the
// person's yes: answered on the machine first, it says so and goes.
import { useEffect, useState } from 'preact/hooks';
import { why, yesOf } from '../bar';
import * as m from '../said';
import { resolve, shown } from '../pending';
import { w } from '../words';

export function PendingBar() {
  const id = shown.value;
  const pending = m.pendings.value.find((p) => p.id === id) ?? null;
  const [kept, setKept] = useState<m.Pending | null>(null);
  const [answered, setAnswered] = useState(false);
  // This device's own answer, sent and not yet answered: the machine says it
  // was resolved before it answers, and that is not "answered on the machine".
  const [sending, setSending] = useState(false);
  const [not, setNot] = useState<string | null>(null);
  if (pending && pending !== kept) {
    // Why one was not taken is not said of the next.
    if (pending.id !== kept?.id) setNot(null);
    setKept(pending);
  }
  // Answered on the machine first: say so, then go. The timer hangs on
  // `answered` alone, so a later message cannot cancel it.
  const r = m.resolved.value;
  if (r && r.id === id && !answered && !sending) setAnswered(true);
  useEffect(() => {
    if (!answered) return;
    const t = setTimeout(() => {
      shown.value = null;
      setAnswered(false);
    }, 2500);
    return () => clearTimeout(t);
  }, [answered]);
  const showing = pending ?? (kept?.id === id ? kept : null);
  if (!id || !showing) return null;
  if (answered) {
    return (
      <div class="pending-bar pending-bar--answered" role="dialog" aria-label={showing.what}>
        <span class="pending-what">{showing.what}</span>
        <p class="pending-answered" role="status">{w('web.bar.answered')}</p>
      </div>
    );
  }
  const answer = async (yes: boolean) => {
    if (sending) return;
    setSending(true);
    setNot(null);
    // Not taken: it stays, and says why.
    const why = await resolve(id, yes);
    setSending(false);
    if (why) setNot(why);
  };
  const yes = yesOf(showing);
  // What it is about leads, when the machine names it on a line of its own.
  const raw = showing.why.split('\n').map((l) => l.trim()).filter(Boolean);
  const about = raw.length > 1 && !/[.?!:]$/.test(raw[0]) ? raw[0] : null;
  return (
    <div class={yes.tone === 'warn' ? 'pending-bar pending-bar--warn' : 'pending-bar'} role="dialog" aria-label={showing.what}>
      <div class="pending-head">
        <span class="pending-what">{showing.what}</span>
        {about && <span class="pending-into">{about}</span>}
      </div>
      {why(about ? raw.slice(1).join('\n') : showing.why).map((s) => <p key={s} class="pending-why">{s}</p>)}
      {showing.text && <pre class="pending-text">{showing.text}</pre>}
      {not && <p class="pending-why ask-hint" role="alert">{not}</p>}
      <div class="pending-acts">
        <span class="spacer" />
        <button class="tree-act" type="button" onClick={() => void answer(false)}>{w('act.close')}</button>
        <button class={`tree-act tree-act--${yes.tone}`} type="button" onClick={() => void answer(true)} aria-busy={sending || undefined}>{yes.label}</button>
      </div>
    </div>
  );
}
