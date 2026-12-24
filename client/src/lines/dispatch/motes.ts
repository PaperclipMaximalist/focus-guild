/**
 * What floats on the Salvage Line: copper nuts and washers, loose over the
 * yard. The front has a bright rim; the back is tarnished. Six
 * sides for a nut, round for a washer; both have a hole you can see through.
 */
import { defineMotes } from '../types';

export default defineMotes({
  paint: ({ ctx, r, back, kind }) => {
    const sides = kind < 0.6 ? 6 : 24;
    const ring = (radius: number, fill: string, hole: number) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < sides; i += 1) {
        const a = (i / sides) * Math.PI * 2;
        ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
      }
      ctx.closePath();
      ctx.moveTo(hole, 0);
      ctx.arc(0, 0, hole, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
    };
    ring(r, back ? '#7A4A2C' : '#F0B27C', r * 0.42);
    ring(r * 0.84, back ? '#64391F' : '#C97F4A', r * 0.46);
  },
});
