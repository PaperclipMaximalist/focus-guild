/**
 * What floats at the Star Guild: small ringed moons and glints from the
 * nebula. Painted finish, so a moon is shaded round and a glint has a glow. Neither has a
 * back, so they drift without tumbling. No pure white: they can pass behind words.
 */
import { defineMotes } from '../types';

export default defineMotes({
  tumbles: false,
  paint: ({ ctx, r, kind }) => {
    if (kind < 0.45) {
      const R = r * 0.6;
      const ball = ctx.createRadialGradient(-R * 0.4, -R * 0.4, 0, 0, 0, R);
      ball.addColorStop(0, '#FFE3EF');
      ball.addColorStop(0.45, '#C79BFF');
      ball.addColorStop(1, '#4A3AA8');
      ctx.fillStyle = ball;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fill();
      // The near half of the ring crosses in front of it.
      ctx.strokeStyle = '#FFC9A8';
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.26, -0.35, -0.35, Math.PI + 0.35);
      ctx.stroke();
      return;
    }
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    glow.addColorStop(0, 'rgba(230, 224, 255, 0.75)');
    glow.addColorStop(0.2, 'rgba(207, 200, 255, 0.6)');
    glow.addColorStop(1, 'rgba(150, 130, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#CFC8FF';
    ctx.fillRect(-r * 0.04, -r, r * 0.08, r * 2);
    ctx.fillRect(-r * 0.7, -r * 0.04, r * 1.4, r * 0.08);
  },
});
