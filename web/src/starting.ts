// Starting an agent in a project, and an ended session again: the bar says it
// works until it runs. Its page opens only if the person is still where they
// asked.
import { request } from './machine';
import { go, still, swap } from './nav';
import { shortId } from './past';
import { during } from './waits';
import { fill, w } from './words';

/** Start an agent of an app, as one of its accounts where it has several, then show it in place of the page it was asked on. */
export async function startAgent(machine: string, project: string, harness: string, account: string | undefined): Promise<void> {
  const here = still();
  const answer = await during({ of: `start ${project} ${harness}`, words: fill('wait.starting', { harness }), about: project }, () => request({ type: 'start', project, harness, account }));
  if (answer?.type === 'ok' && answer.agent && here()) swap({ name: 'agent', machine, agent: String(answer.agent) });
}

/** Start a session again by its id, then go to its agent. */
export async function resume(machine: string, project: string, harness: string, session: string): Promise<void> {
  const here = still();
  const started = await during({ of: `resume ${project} ${session}`, words: w('wait.resuming'), about: `${harness} · ${shortId(session)}` }, () => request({ type: 'start', project, harness, resume: session }), (a) => a.code === 'running');
  // Held already: go there.
  const agent = started?.type === 'ok' || started?.code === 'running' ? started.agent : null;
  if (agent && here()) go({ name: 'agent', machine, agent: String(agent) });
}
