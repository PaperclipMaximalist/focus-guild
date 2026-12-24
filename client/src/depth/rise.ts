/**
 * Pages float up into place: on a move to another page its blocks rise a few
 * pixels out of the depth, top first, and a new row or panel does the same
 * where it lands. What is below the fold rises when it is first scrolled to.
 *
 * Each one is a single short animation that leaves nothing behind (see
 * tilt.ts for why a transform must not stay), and the page can be used from
 * the first frame: nothing waits for it.
 */
import { RISE_MS, riseDelays } from './space';

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** Never moved: dialogs and whatever hangs over the page, placeholders, and a row in the hand. */
const LEAVE = '[role="dialog"], [role="menu"], [role="tooltip"], [aria-busy="true"], .skeleton, .scene-window canvas, [data-no-rise]';

const risen = new WeakSet<Element>();

function lift(el: HTMLElement, delay: number, far: boolean): void {
  if (risen.has(el)) return;
  risen.add(el);
  const tall = el.offsetHeight > 420;
  // A tall list only slides: turning something that size is a lot of movement.
  const from = tall
    ? 'translateY(20px)'
    : `perspective(900px) translate3d(0, ${el.matches('.next-card') ? 34 : 22}px, -40px) rotateX(-9deg)`;
  el.animate(
    [{ transform: from, opacity: far ? 0.35 : 0 }, { transform: tall ? 'translateY(0)' : 'perspective(900px) translate3d(0, 0, 0) rotateX(0deg)', opacity: 1 }],
    { duration: RISE_MS, delay, easing: EASE, fill: 'backwards' },
  );
}

/** The blocks of a page: its children, opening up a wrapper that holds several panels. */
function blocksOf(root: Element, depth = 0): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const child of root.children) {
    if (!(child instanceof HTMLElement)) continue;
    const holdsSeveral = !child.matches('.panel, .scene-window') && child.querySelectorAll('.panel').length > 1;
    if (holdsSeveral && depth < 4) out.push(...blocksOf(child, depth + 1));
    else out.push(child);
  }
  return out;
}

export function startRise(): () => void {
  const root = document.getElementById('root');
  if (!root || typeof root.animate !== 'function') return () => {};

  const later = new IntersectionObserver((entries) => {
    const shown = entries.filter((e) => e.isIntersecting);
    const delays = riseDelays(shown.map((e) => Math.round(e.boundingClientRect.top)));
    shown.forEach((e, i) => {
      later.unobserve(e.target);
      lift(e.target as HTMLElement, delays[i], true);
    });
  });

  const float = (found: HTMLElement[]) => {
    const now: { el: HTMLElement; top: number }[] = [];
    for (const el of found) {
      if (risen.has(el) || el.closest(LEAVE) || el.style.transform) continue;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const position = getComputedStyle(el).position;
      if (position === 'fixed' || position === 'sticky') continue;
      if (box.top < window.innerHeight && box.bottom > 0) now.push({ el, top: Math.round(box.top) });
      else if (box.top >= window.innerHeight) later.observe(el);
    }
    const delays = riseDelays(now.map((n) => n.top));
    now.forEach((n, i) => lift(n.el, delays[i], false));
  };

  const pick = (node: Element): HTMLElement[] => {
    const page = node.matches('.page') ? node : node.querySelector('.page');
    if (page) return blocksOf(page);
    if (!(node instanceof HTMLElement)) return [];
    // One more row in a list, or one more block on a page that is already up.
    if (node.matches('.panel') || node.parentElement?.matches('.rows, .page')) return [node];
    const panels = [...node.querySelectorAll<HTMLElement>('.panel')];
    return panels.filter((p) => !panels.some((o) => o !== p && o.contains(p)));
  };

  // A mutation is reported before the browser paints, so nothing is seen in place first.
  const watch = new MutationObserver((changes) => {
    const main = document.getElementById('main');
    if (!main) return;
    const found = new Set<HTMLElement>();
    for (const c of changes) {
      for (const n of c.addedNodes) {
        if (!(n instanceof Element) || !n.isConnected) continue;
        if (main.contains(n)) for (const el of pick(n)) found.add(el);
        else if (n.contains(main)) for (const el of pick(main)) found.add(el);
      }
    }
    if (!found.size) return;
    // A block inside another that is also coming up would move twice.
    const all = [...found];
    float(all.filter((el) => !all.some((o) => o !== el && o.contains(el))));
  });
  watch.observe(root, { childList: true, subtree: true });

  return () => {
    watch.disconnect();
    later.disconnect();
  };
}
