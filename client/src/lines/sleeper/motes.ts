/**
 * What floats on the Timber Line: birch leaves on the warm air over the stove.
 * Two flat halves either side of the rib; the back is the paler underside. Most are
 * orange, some yellow, the colours of the wood going by outside.
 */
import { defineMotes } from '../types';

export default defineMotes({
  paint: ({ ctx, r, back, kind }) => {
    const w = r * 0.62;
    const tones = back ? ['#A98A62', '#8F7350'] : kind < 0.6 ? ['#E8A24A', '#C67B2E'] : ['#D9BE62', '#B0933F'];
    for (const side of [-1, 1]) {
      ctx.fillStyle = tones[side < 0 ? 0 : 1];
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(side * w * 1.5, -r * 0.1, 0, r * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#6B4526';
    ctx.fillRect(-r * 0.05, -r * 0.5, r * 0.1, r * 1.5);
  },
});
