import { render } from 'preact';
import { bindActs } from './acting';
import { App } from './app';
import { bindFront } from './front';
import { bindKeys } from './keys';
import { initTheme } from './theme';
import { keepPage } from './views/Foot';
import { load } from './words';
import './tokens.css';
import './fab7.css';
import './app.css';
import './css/tree.css';
import './css/agent.css';
import './css/conversation.css';
import './css/ask.css';
import './css/detail.css';
import './css/eval.css';
import './css/settings.css';
import './css/start.css';
import './css/wait.css';
import './css/skip.css';
import './css/viewer.css';
import './css/team.css';
import './css/notices.css';
import './css/session.css';
import './css/steps.css';

bindActs();
bindKeys();
bindFront();
keepPage();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
// The app fits what is visible above the on-screen keyboard, so the
// message field sits on top of it. Safari keeps the page
// its full height under the keyboard and scrolls what is visible down to the
// box that took the focus: the app follows what is visible, where it is.
const fit = () => {
  const view = window.visualViewport;
  if (!view) return;
  const root = document.documentElement;
  root.style.setProperty('--app-height', `${view.height}px`);
  root.style.setProperty('--app-top', `${view.offsetTop}px`);
  // The keyboard is up: nothing under the app needs the home bar's room.
  root.toggleAttribute('data-keyboard', window.innerHeight - view.height > 120);
};
window.visualViewport?.addEventListener('resize', fit);
window.visualViewport?.addEventListener('scroll', fit);
fit();

initTheme();

// The shared words come first: no screen is drawn without them.
void load().then(() => render(<App />, document.getElementById('app')!));
