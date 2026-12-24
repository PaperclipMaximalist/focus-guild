/**
 * The room behind the page shifts a few pixels against the pointer, and the
 * view in the window shifts behind its words. Mouse only: a phone has no
 * pointer to follow, and asking for its motion sensor would mean a permission
 * box. Runs only while it is catching up.
 */
import { ease } from './space';

export function startParallax(): () => void {
  if (!window.matchMedia('(pointer: fine)').matches) return () => {};
  let x = 0;
  let y = 0;
  let toX = 0;
  let toY = 0;
  let raf = 0;
  let last = 0;

  const place = () => {
    const room = document.querySelector<HTMLElement>('.line-backdrop');
    const view = document.querySelector<HTMLElement>('.scene-window > canvas');
    const flat = x === 0 && y === 0;
    if (room) room.style.transform = flat ? '' : `translate3d(${(-x * 14).toFixed(2)}px, ${(-y * 10).toFixed(2)}px, 0)`;
    if (view) view.style.transform = flat ? '' : `scale(1.03) translate3d(${(-x * 7).toFixed(2)}px, ${(-y * 3).toFixed(2)}px, 0)`;
  };
  const frame = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    x = ease(x, toX, dt, 6);
    y = ease(y, toY, dt, 6);
    place();
    raf = x === toX && y === toY ? 0 : requestAnimationFrame(frame);
  };
  const point = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    toX = (e.clientX / window.innerWidth) * 2 - 1;
    toY = (e.clientY / window.innerHeight) * 2 - 1;
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  document.addEventListener('pointermove', point, { passive: true });
  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener('pointermove', point);
    x = 0;
    y = 0;
    place();
  };
}
