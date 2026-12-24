/**
 * Finishing a quest: a handful of the line's pieces float up out of the tick
 * and toward you, and the XP rises from the same spot when the server has
 * said how much. It starts where the tap was, because what makes a reward
 * feel earned is seeing that this came from that.
 */
import { useToastStore } from '../components/toastStore';
import { currentLine } from '../lines/current';
import { paintPiece } from './air';
import { xpIn } from './space';

const MS = 1100;
const COUNT = 16;
const W = 360;
const H = 320;

interface Spot { x: number; y: number }

export function startBurst(): () => void {
  let tap: Spot | null = null;
  let tapAt = -Infinity;
  let burstAt = -Infinity;
  const running = new Set<() => void>();

  // The tick's place, kept at the tap: by the time the answer comes the row may be gone.
  const remember = (e: Event) => {
    if (!(e.target instanceof Element)) return;
    const el = e.target.closest('button, [role="button"], a');
    if (!el) return;
    const r = (el.querySelector('.quest-check') ?? el).getBoundingClientRect();
    tap = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    tapAt = performance.now();
  };
  const spot = (): Spot => {
    if (tap && performance.now() - tapAt < 6000) return tap;
    const r = document.querySelector('.next-card')?.getBoundingClientRect();
    return r && r.bottom > 0 && r.top < window.innerHeight
      ? { x: r.left + r.width / 2, y: r.top + r.height / 2 }
      : { x: window.innerWidth / 2, y: window.innerHeight * 0.6 };
  };

  const burst = () => {
    const motes = currentLine().motes;
    if (!motes || document.hidden) return;
    burstAt = performance.now();
    const at = spot();
    const canvas = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.className = 'depth-burst';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.left = `${at.x - W / 2}px`;
    canvas.style.top = `${at.y - H + 40}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    document.body.appendChild(canvas);
    const bits = Array.from({ length: COUNT }, (_, i) => ({
      out: ((i + 0.5) / COUNT) * 2 - 1,
      up: 0.35 + Math.random() * 0.65,
      r: 8 + Math.random() * 7,
      turn: Math.random() * 6,
      kind: Math.random(),
    }));
    const start = performance.now();
    let raf = 0;
    const stop = () => {
      cancelAnimationFrame(raf);
      canvas.remove();
      running.delete(stop);
    };
    const frame = (now: number) => {
      const k = (now - start) / MS;
      if (k >= 1) return stop();
      raf = requestAnimationFrame(frame);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const e = 1 - (1 - k) ** 3;
      for (const b of bits) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - k) * 2.2);
        ctx.translate(W / 2 + b.out * 140 * e, H - 40 - b.up * 235 * e);
        // Growing as it rises is what brings it toward you.
        paintPiece(ctx, motes, b.r * (0.6 + e * 0.9), b.turn + k * 9, b.kind, b.out * e * 0.9);
        ctx.restore();
      }
    };
    raf = requestAnimationFrame(frame);
    running.add(stop);
  };

  const showXp = (text: string) => {
    const at = spot();
    const el = document.createElement('span');
    el.className = 'depth-xp';
    el.setAttribute('aria-hidden', 'true');
    el.textContent = text;
    el.style.left = `${Math.min(window.innerWidth - 52, Math.max(52, at.x))}px`;
    el.style.top = `${Math.max(90, at.y)}px`;
    document.body.appendChild(el);
    const a = el.animate(
      [
        { transform: 'translate(-50%, -50%) perspective(400px) translateY(6px) rotateX(-70deg) scale(0.8)', opacity: 0 },
        { transform: 'translate(-50%, -50%) perspective(400px) translateY(-34px) rotateX(0deg) scale(1.1)', opacity: 1, offset: 0.3 },
        { transform: 'translate(-50%, -50%) perspective(400px) translateY(-46px) rotateX(0deg) scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%, -50%) perspective(400px) translateY(-70px) rotateX(35deg) scale(0.95)', opacity: 0 },
      ],
      { duration: 1150, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    const stop = () => {
      a.cancel();
      el.remove();
      running.delete(stop);
    };
    a.onfinish = stop;
    running.add(stop);
  };

  // A refused completion puts its tick back; what floated off it goes too.
  const failed = () => { for (const stop of [...running]) stop(); };

  // A round has no event at the tap, so its pieces come with its notice.
  const unsub = useToastStore.subscribe((s, prev) => {
    if (s.toasts === prev.toasts) return;
    const known = new Set(prev.toasts.map((x) => x.id));
    for (const toast of s.toasts) {
      const xp = toast.variant === 'xp' && !known.has(toast.id) ? xpIn(toast.title) : null;
      if (!xp) continue;
      if (performance.now() - burstAt > 4000) burst();
      showXp(xp);
    }
  });
  document.addEventListener('click', remember, { capture: true, passive: true });
  window.addEventListener('fg:departed', burst);
  window.addEventListener('fg:departed-failed', failed);
  return () => {
    unsub();
    document.removeEventListener('click', remember, { capture: true });
    window.removeEventListener('fg:departed', burst);
    window.removeEventListener('fg:departed-failed', failed);
    failed();
  };
}
