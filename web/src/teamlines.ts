// The left margin of a team's rows: a line for each edge between them.
import type { Edge } from './weave';

/** How a team's rows are drawn: where lane 0 is, a lane's width, a row's height, how far a fork or join bends, and
 * the left margin's least width. */
export interface Geometry {
  x0: number;
  dx: number;
  /** The widest its lanes get: more of them than fit stand closer together. */
  lanes: number;
  h: number;
  bend: number;
  gutter: number;
}

/** A team's desktop page: one-line rows. */
export const PAGE: Geometry = { x0: 18, dx: 16, lanes: 80, h: 40, bend: 16, gutter: 40 };
/** The panel beside a pane making a team: two-line rows. */
export const PANEL: Geometry = { x0: 16, dx: 14, lanes: 56, h: 52, bend: 16, gutter: 40 };
/** A phone: two-line rows. */
export const PHONE: Geometry = { x0: 16, dx: 14, lanes: 40, h: 56, bend: 18, gutter: 24 };

/** From one lane to the next: more of them than fit stand closer together. */
export const laneOf = (lanes: number, g: Geometry) => Math.min(g.dx, g.lanes / Math.max(1, lanes - 1));

/** The left margin of a team's rows: a path per edge, and its width. Row `i` is centred at `i·h + h/2`; a lane at
 * `x0 + dx·lane`. A step to one in its lane goes straight down; to a later lane (a fork) it bends out at once, then
 * down; to an earlier lane (a join) down, then in. Findings going back leave the row to the right, past every lane,
 * up to the earlier row and back to its dot, with an arrowhead. */
export function linesOf(rows: { lane: number }[], edges: Edge[], lanes: number, g: Geometry): { paths: { d: string; dashed: boolean }[]; width: number } {
  const dx = laneOf(lanes, g);
  const x = (i: number) => g.x0 + dx * (rows[i]?.lane ?? 0);
  const y = (i: number) => i * g.h + g.h / 2;
  const last = g.x0 + dx * Math.max(lanes - 1, 0);
  let width = Math.max(g.gutter, last + 10);
  const paths = edges.filter((e) => rows[e.from] && rows[e.to]).flatMap(({ from, to, back }) => {
    const [xa, ya, xb, yb] = [x(from), y(from), x(to), y(to)];
    if (back) {
      const out = Math.max(last + 8, xb + 18);
      width = Math.max(width, out + 6);
      return [
        { d: `M${xa + 4} ${ya} H${out} V${yb} H${xb + 8}`, dashed: true },
        { d: `M${xb + 12} ${yb - 4} L${xb + 7} ${yb} L${xb + 12} ${yb + 4}`, dashed: false },
      ];
    }
    const d = xb === xa ? `M${xa} ${ya} V${yb}`
      : xb > xa ? `M${xa} ${ya} L${xb} ${ya + g.bend} V${yb}`
      : `M${xa} ${ya} V${yb - g.bend} L${xb} ${yb}`;
    return [{ d, dashed: false }];
  });
  return { paths, width };
}
