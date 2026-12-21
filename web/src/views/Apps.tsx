// Settings' Agent apps: each app this Weft supports and how it stands on the
// machine, with what to do there when it needs something.
import { useEffect, useState } from 'preact/hooks';
import { advanced } from '../advanced';
import { type Supported, standing } from '../apps';
import * as m from '../machine';
import { fill, w } from '../words';
import { Head } from './Never';
import { Asking } from './Wait';

/** Every app this Weft supports and how each stands, as the machine says. */
export function useSupported(): Supported[] | null {
  const [supported, setSupported] = useState<Supported[] | null>(null);
  const reached = m.link.value === 'connected' ? m.current.value?.id : undefined;
  useEffect(() => {
    if (reached) void m.readSettings('harnesses').then((r) => setSupported(Array.isArray(r) ? (r as Supported[]) : null));
  }, [reached]);
  return supported;
}

export function AppsSection() {
  const supported = useSupported();
  if (!supported) return <p class="settings-sub"><Asking words={w('desktop.settings.asking')} /></p>;
  return (
    <div class="rf set-section">
      <p class="set-lede">{w('settings.apps_what')}</p>
      <Head label={w('web.apps.on')} />
      {supported.map((h) => {
        const st = standing(h);
        // Its own version and the one Weft was verified with, for whoever asked to see more.
        const version = advanced.value && [h.version, h.verified && fill('desktop.harness.verified', { version: h.verified })].filter(Boolean).join(' · ');
        return (
          <div key={h.harness} class="set-app">
            <span class={`set-mark set-mark--${st.tone}`} aria-hidden="true">{st.mark}</span>
            <span class="set-label">
              <span>{h.title}{version && <span class="set-version">{version}</span>}</span>
              {st.what && <span class="set-what">{st.what}</span>}
            </span>
            <span class={`set-chip set-chip--${st.tone}`}>{st.word}</span>
          </div>
        );
      })}
    </div>
  );
}
