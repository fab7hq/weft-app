// Settings' Agent apps: each app this Weft supports and how it stands on the
// machine, with what to do there when it needs something.
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { needs, type Supported, standing, versionOf } from '../apps';
import { current, link } from '../machine';
import { apps } from '../said';
import { readSettings } from '../saved';
import { type Limit, limitsOf, offsetAt } from '../uses';
import { w } from '../words';
import { Used } from './Used';
import { Asking, useNow } from './Wait';

/** Every app this Weft supports and how each stands, as the machine says. */
export function useSupported(): Supported[] | null {
  const [supported, setSupported] = useState<Supported[] | null>(null);
  const reached = link.value === 'connected' ? current.value?.id : undefined;
  useEffect(() => {
    if (reached) void readSettings('harnesses').then((r) => setSupported(Array.isArray(r) ? (r as Supported[]) : null));
  }, [reached]);
  // What an app says of itself can come long after the list was read.
  const told = apps.value;
  useEffect(() => void (told && setSupported(told)), [told]);
  return supported;
}

/** What is left of a plan: each limit, or the limits of each group of models under its name. */
function Left({ limits }: { limits?: Limit[] | null }) {
  const now = useNow(true);
  const groups = limitsOf(limits, now, offsetAt(now));
  if (groups.length === 0) return null;
  const named = groups.some((g) => g.name);
  return (
    <div class="set-limits">
      {groups.map((g) => {
        const uses = g.limits.map((u) => <Used key={u.name} {...u} />);
        return named ? <div key={g.name}><h5 class="use-of">{g.name}</h5>{uses}</div> : uses;
      })}
    </div>
  );
}

export function AppsSection() {
  const supported = useSupported();
  if (!supported) return <p class="settings-sub"><Asking words={w('desktop.settings.asking')} /></p>;
  return (
    <div class="rf set-section">
      {supported.map((h) => {
        const st = standing(h);
        const all = h.state === 'not_found' ? [] : h.accounts ?? [];
        const mark = all.length > 0 && needs(h) ? { mark: '■', tone: 'warn' } : st;
        return (
          <Fragment key={h.harness}>
            <div class="set-app">
              <span class={`set-mark set-mark--${mark.tone}`} aria-hidden="true">{mark.mark}</span>
              <span class="set-label">
                <span>{h.title}</span>
                {versionOf(h) && <span class="set-version">{versionOf(h)}</span>}
                {all.length === 0 && st.what && <span class="set-what">{st.what}</span>}
              </span>
              {all.length === 0 && <span class={`set-chip set-chip--${st.tone}`}>{st.word}</span>}
              {all.length === 0 && <Left limits={h.limits} />}
            </div>
            {all.map((a) => {
              const at = standing(a);
              return (
                <div key={a.id} class="set-app set-account">
                  <span class="set-label">
                    <span>{a.name}</span>
                    {at.what && <span class="set-what">{at.what}</span>}
                  </span>
                  <span class={`set-chip set-chip--${at.tone}`}>{at.word}</span>
                  <Left limits={a.limits} />
                </div>
              );
            })}
          </Fragment>
        );
      })}
    </div>
  );
}
