/**
 * What floats on the Ring Line: splinters of the compartment's crystal,
 * weightless. Four flat facets, lit from the upper left; the back of a
 * splinter is the shaded side. The same colours as the crystal on the table,
 * cooler and dimmer, so the real one stays the brightest.
 */
import { defineMotes } from '../types';

const LIT = ['#D9F6FF', '#8FD8FF', '#A99BFF', '#7D6BD6'];
const SHADED = ['#A99BFF', '#7D6BD6', '#5F4CA8', '#4A3A88'];

export default defineMotes({
  paint: ({ ctx, r, back, kind }) => {
    const w = r * (0.45 + kind * 0.25);
    const waist = -r * (0.15 + kind * 0.25);
    const tone = back ? SHADED : LIT;
    const facet = (fill: string, ...pts: [number, number][]) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    };
    const mid: [number, number] = [w * 0.18, waist];
    facet(tone[0], [0, -r], mid, [-w, waist]);
    facet(tone[1], [0, -r], [w, waist], mid);
    facet(tone[2], [-w, waist], mid, [0, r]);
    facet(tone[3], mid, [w, waist], [0, r]);
  },
});
