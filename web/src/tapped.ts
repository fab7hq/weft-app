// What a tapped notification opens. The tag says, since Safari ignores a
// notification's data: an agent's id, or `eval:` with an Eval and its project.

export type Tapped = { open: 'agent'; agent: string } | { open: 'eval'; eval: string; project: string };

export function tapped(tag: string): Tapped {
  // A project's name may hold a colon; an Eval's id does not.
  const [, eval_, project] = /^eval:([^:]+):(.+)$/s.exec(tag) ?? [];
  return eval_ && project ? { open: 'eval', eval: eval_, project } : { open: 'agent', agent: tag };
}
