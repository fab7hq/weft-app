// How an agent stands, as every list says it: a shape never without its word.
// Unknown while the machine is not heard from.
import { link } from './machine';
import { agents, judges, sessions } from './said';
import type { Told } from './session';
import { w } from './words';

export type Mark = Told['stands']['mark'];

export const SHAPE: Record<Mark, string> = { works: '●', needs: '■', idle: '○', ended: '□', unknown: '?' };
export const TONE: Record<Mark, string> = { works: ' good', needs: ' needs', idle: ' good', ended: '', unknown: '' };

/** How the agent of a tab stands; one with no session of its own, by its turn. */
export function standsOf(agent: string | null): { mark: Mark; said: string } {
  if (link.value !== 'connected') return { mark: 'unknown', said: w('session.unknown') };
  const told = agent === null ? undefined : sessions.value[agent]?.stands;
  if (told) return told;
  const a = [...agents.value, ...judges.value].find((x) => x.agent === agent);
  if (!a?.running) return { mark: 'ended', said: w('session.ended') };
  if (a.turn === 'waiting') return { mark: 'needs', said: w('turn.waiting') };
  return a.turn === 'working' ? { mark: 'works', said: w('turn.working') } : { mark: 'idle', said: w('turn.ready') };
}
