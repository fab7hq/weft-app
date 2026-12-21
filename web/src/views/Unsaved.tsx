// Under a setting whose change the connection dropped under: what was asked,
// and what it was. It goes once the machine's settings are read again.
import * as m from '../machine';
import { fill, w } from '../words';

export function Unsaved({ of, asked, was }: { of: string[]; asked?: (value: unknown) => string; was?: string }) {
  const lost = m.unsaved.value;
  if (lost?.key !== of.join('.')) return null;
  const said = asked && was !== undefined ? fill('settings.unsaved', { asked: asked(lost.asked), was }) : w('settings.unsaved_change');
  return <span class="set-save set-save--no" role="status">{said}</span>;
}
