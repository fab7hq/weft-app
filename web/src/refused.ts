// What a refusal says beside the button pressed: short, by the refusal's code,
// never by its wording.
import { w } from './words';

/** The problems that keep a team's files from reading, as `file:line why`; null when the message holds none. */
function problemsOf(message: unknown): string | null {
  if (typeof message !== 'string' || !message.startsWith('[')) return null;
  let list: unknown;
  try {
    list = JSON.parse(message);
  } catch {
    return null;
  }
  if (!Array.isArray(list) || list.length === 0) return null;
  const said = list.filter((p) => p && typeof p === 'object' && p.file).map((p) => `${p.file}${p.line == null ? '' : `:${p.line}`} ${p.why ?? ''}`.trim());
  return said.length > 0 ? said.join(' · ') : null;
}

/** What a machine's answer that is not `ok` says: the problems that keep a team's files from reading, the word for its
 * code, or Weft said no for a code with no word. Null, or an answer lost with the connection, could not reach Weft. */
export function refused(r: Record<string, unknown> | null | undefined): string {
  if (!r || r.lost) return w('refused.unreached');
  const problems = problemsOf(r.message);
  if (problems) return problems;
  const key = `refused.${String(r.code ?? '')}`;
  return w(key) === key ? w('refused.other') : w(key);
}
