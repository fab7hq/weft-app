import type { Use } from '../uses';

/** What is used or left, with its bar; no bar when how much is not known. */
export const Used = ({ name, said, percent }: Use) => (
  <div class="use"><span>{name}</span><span>{said}</span>{percent !== null && <i style={{ '--w': `${percent}%` }} aria-hidden="true" />}</div>
);
