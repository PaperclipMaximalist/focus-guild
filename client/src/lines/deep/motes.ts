/**
 * What floats on the Abyssal Line: bubbles. A rim, a darker inside and one
 * hard-edged highlight. A bubble has no back, so these drift without tumbling. Small ones are dark and
 * nearly closed; the size and the shine vary with the kind.
 */
import { defineMotes } from '../types';

export default defineMotes({
  tumbles: false,
  paint: ({ ctx, r, kind }) => {
    const R = r * (0.7 + kind * 0.3);
    ctx.fillStyle = '#1F4A3C';
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1, R * 0.16);
    ctx.strokeStyle = '#7FD9BC';
    ctx.stroke();
    ctx.strokeStyle = '#E4F4EC';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.62, Math.PI * 1.05, Math.PI * 1.45);
    ctx.stroke();
  },
});
