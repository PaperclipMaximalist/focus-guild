/**
 * What floats at the Spire Guild: gold sparks off the braziers, long four-point
 * stars with a soft light round them. Painted finish, so the light may fade. They are
 * the gold of the sign and the lettering, seen small and far off.
 */
import { defineMotes } from '../types';

export default defineMotes({
  paint: ({ ctx, r, back, kind }) => {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    glow.addColorStop(0, 'rgba(245, 182, 60, 0.55)');
    glow.addColorStop(1, 'rgba(245, 182, 60, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    const w = r * (0.4 + kind * 0.25);
    const n = r * 0.13;
    ctx.fillStyle = back ? '#D79A34' : '#FFE7A8';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(n, -n, w, 0);
    ctx.quadraticCurveTo(n, n, 0, r);
    ctx.quadraticCurveTo(-n, n, -w, 0);
    ctx.quadraticCurveTo(-n, -n, 0, -r);
    ctx.fill();
  },
});
