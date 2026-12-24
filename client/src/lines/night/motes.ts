/**
 * What floats on the Night Line: platform tickets, lifted by the draught of a
 * train. The front is pale card with a printed stub; the back is plain and
 * darker. Flat colour only. Only the platform's own two blues, so a ticket is never mistaken for the
 * yellow that means "act here".
 */
import { defineMotes } from '../types';

export default defineMotes({
  paint: ({ ctx, r, back, kind }) => {
    const w = r * 0.72;
    ctx.fillStyle = back ? '#4854A0' : kind < 0.5 ? '#B9C3EE' : '#8FA2E0';
    ctx.fillRect(-w, -r, w * 2, r * 2);
    // The stub, torn off along a dotted line.
    ctx.fillStyle = back ? '#36418A' : '#5A68B8';
    ctx.fillRect(-w, r * 0.45, w * 2, r * 0.14);
    if (back) return;
    ctx.fillRect(-w * 0.6, -r * 0.6, w * 1.2, r * 0.2);
    ctx.fillRect(-w * 0.6, -r * 0.2, w * 0.7, r * 0.2);
  },
});
