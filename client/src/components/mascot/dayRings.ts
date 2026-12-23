/**
 * The day's three rings under Tock, as numbers: where a ring's leading dot is,
 * and setting the rings of a drawn figure in place (an ease of 600 ms should
 * not draw anything again).
 *
 * A ring starts at its back centre and runs clockwise as seen from above, so
 * a half ring lights the right half (R4.7).
 */

export interface RingGeometry {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

const round = (n: number) => Math.round(n * 10) / 10;
const clamp01 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** The whole ring as a path, from the back centre: right, front, left, back. */
export function ringPath({ cx, cy, rx, ry }: RingGeometry): string {
  const back = round(cy - ry);
  const front = round(cy + ry);
  return `M${round(cx)},${back} A${rx},${ry} 0 0 1 ${round(cx)},${front} A${rx},${ry} 0 0 1 ${round(cx)},${back}`;
}

/** The dot at a ring's leading end; not shown on an empty or a full ring. */
export function ringDot(r: RingGeometry, value: number): { cx: number; cy: number; shown: boolean } {
  const v = clamp01(value);
  const a = v * 2 * Math.PI;
  return { cx: round(r.cx + r.rx * Math.sin(a)), cy: round(r.cy - r.ry * Math.cos(a)), shown: v > 0 && v < 1 };
}

/** Moves the rings already drawn inside `root` (elements with data-ring and data-part) to these values. */
export function setRingValues(root: ParentNode, values: readonly number[]): void {
  for (const el of root.querySelectorAll('[data-ring][data-part]')) {
    const v = clamp01(values[Number(el.getAttribute('data-ring')) - 1]);
    if (el.getAttribute('data-part') === 'arc') {
      el.setAttribute('stroke-dasharray', `${round(v * 100)} 200`);
      el.setAttribute('opacity', v === 0 ? '0' : '1');
      continue;
    }
    const at = (k: string) => Number(el.getAttribute(`data-${k}`));
    const dot = ringDot({ cx: at('cx'), cy: at('cy'), rx: at('rx'), ry: at('ry') }, v);
    el.setAttribute('cx', String(dot.cx));
    el.setAttribute('cy', String(dot.cy));
    el.setAttribute('opacity', dot.shown ? '1' : '0');
  }
}
