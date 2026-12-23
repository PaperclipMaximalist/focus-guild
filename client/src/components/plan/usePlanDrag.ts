/**
 * Dragging a block on the Plan, by mouse, pen or finger.
 *
 * Pointer events, not the browser's own drag and drop: that one never starts
 * from a finger, so the Plan could not be rearranged on a phone at all. A
 * mouse may take a row anywhere; a finger takes the handle, so the page still
 * scrolls. The card that follows the pointer is moved by hand (a transform
 * on `cardRef`), and React only hears when the place it would land changes.
 * The rows it passes slide aside to open that place.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { dropTargetAt, shiftsFor, type BoardRow, type DropTarget } from '../../lib/planMoves';

/** A mouse press that moves less than this is a click on the row. */
const START_PX = 6;
/** Near the top or bottom of the window the page scrolls along. */
const EDGE_PX = 110;
const SCROLL_PX = 14;

export interface PlanDrag {
  id: string;
  /** Where it would go; null while it is over its own place. */
  target: DropTarget | null;
  /** How far each row has slid to make room, in pixels. */
  shifts: Record<string, number>;
  /** Dropped, and waiting for the plan to answer. */
  settling: boolean;
  /** The card's size and first place on screen. */
  box: { left: number; top: number; width: number };
}

interface Session {
  id: string;
  x: number;
  y: number;
  startX: number;
  startY: number;
  grabX: number;
  grabY: number;
  pointerId: number;
  live: boolean;
}

/** What scrolls the page: `#root` is the app's scroller. */
const scroller = () => document.getElementById('root') ?? document.documentElement;

/** A row while something is dragged: it slides to make room, and only then is the slide animated. */
export function rowSlide(drag: PlanDrag | null, id: string): CSSProperties | undefined {
  if (!drag) return undefined;
  return {
    transform: `translateY(${drag.shifts[id] ?? 0}px)`,
    transition: 'transform 150ms var(--ease)',
  };
}

export function usePlanDrag(onDrop: (id: string, target: DropTarget) => Promise<unknown>) {
  const listRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<PlanDrag | null>(null);
  const session = useRef<Session | null>(null);
  const target = useRef<DropTarget | null>(null);
  const settling = useRef(false);
  const justDragged = useRef(false);
  const dropRef = useRef(onDrop);
  useLayoutEffect(() => { dropRef.current = onDrop; });
  const stop = useRef<() => void>(() => undefined);
  useEffect(() => () => stop.current(), []);

  const readRows = useCallback((): BoardRow[] => {
    const list = listRef.current;
    if (!list) return [];
    const base = list.getBoundingClientRect().top;
    return [...list.querySelectorAll<HTMLElement>('[data-plan-row]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.planRow!, top: r.top - base, bottom: r.bottom - base, work: el.dataset.planKind === 'work', begun: el.dataset.planBegun === 'true' };
    });
  }, []);

  const begin = useCallback((e: ReactPointerEvent, id: string, handle: boolean) => {
    if (e.button !== 0 || session.current || settling.current) return;
    // A finger on the row scrolls the page; only the handle picks up.
    if (!handle && e.pointerType !== 'mouse') return;
    // A press on the row's own buttons is theirs.
    if (!handle && (e.target as HTMLElement).closest('button')) return;
    const row = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-plan-row]');
    if (!row) return;
    const box = row.getBoundingClientRect();
    const s: Session = {
      id, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY,
      grabX: e.clientX - box.left, grabY: e.clientY - box.top, pointerId: e.pointerId, live: false,
    };
    session.current = s;
    justDragged.current = false;
    let frame = 0;
    // Measured once, before anything slides, from the list's own top (so scrolling changes nothing).
    let rows: BoardRow[] = [];

    const place = () => {
      if (cardRef.current) cardRef.current.style.transform = `translate3d(${s.x - s.startX}px, ${s.y - s.startY}px, 0)`;
      const list = listRef.current;
      if (!list) return;
      // The card's middle says where it goes: the row it covers half of makes way.
      const mid = s.y - s.grabY + box.height / 2 - list.getBoundingClientRect().top;
      const next = dropTargetAt(rows, id, mid);
      const was = target.current;
      if (was?.at === next?.at && was?.beside === next?.beside) return;
      target.current = next;
      setDrag((d) => (d ? { ...d, target: next, shifts: shiftsFor(rows, id, next?.at ?? null) } : d));
    };
    const tick = () => {
      const by = s.y < EDGE_PX ? -1 : s.y > window.innerHeight - EDGE_PX ? 1 : 0;
      if (by) {
        scroller().scrollBy(0, by * SCROLL_PX);
        place();
      }
      frame = requestAnimationFrame(tick);
    };
    const lift = () => {
      s.live = true;
      justDragged.current = true;
      target.current = null;
      rows = readRows();
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'grabbing';
      setDrag({ id, target: null, shifts: {}, settling: false, box: { left: box.left, top: box.top, width: box.width } });
      frame = requestAnimationFrame(tick);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== s.pointerId) return;
      s.x = ev.clientX;
      s.y = ev.clientY;
      if (!s.live) {
        if (Math.hypot(s.x - s.startX, s.y - s.startY) < START_PX) return;
        lift();
      }
      ev.preventDefault();
      place();
    };
    const end = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', cancel);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      session.current = null;
    };
    /** The browser's click comes right behind the release; a later one is a real tap again. */
    const release = () => { window.setTimeout(() => { justDragged.current = false; }, 60); };
    const cancel = () => {
      end();
      target.current = null;
      setDrag(null);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== s.pointerId) return;
      release();
      const to = target.current;
      if (!s.live || !to) {
        cancel();
        return;
      }
      end();
      settling.current = true;
      setDrag((d) => (d ? { ...d, settling: true } : d));
      void dropRef.current(id, to).finally(() => {
        settling.current = false;
        target.current = null;
        setDrag(null);
      });
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !s.live) return;
      ev.preventDefault();
      ev.stopPropagation();
      cancel();
      window.addEventListener('pointerup', release, { once: true });
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', cancel);
    stop.current = end;
  }, [readRows]);

  /** True for the click the browser sends at the end of a drag: it is not a tap on the row. */
  const isDragClick = useCallback(() => justDragged.current, []);

  return { listRef, cardRef, drag, begin, isDragClick };
}
