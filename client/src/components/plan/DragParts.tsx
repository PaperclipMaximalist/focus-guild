/**
 * What rearranging the Plan looks like: the handle and the Swap button on a
 * row, the card in hand, and the open place where it would land.
 */

import type { KeyboardEvent, PointerEvent, Ref } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftRight, GripVertical } from 'lucide-react';
import { formatMinutes } from '../../lib/formatters';
import type { PlanDrag } from './usePlanDrag';

/** The buttons' box at the right of a row, and the same room kept free on a row that has none. */
const ROW_TOOLS = 'flex w-8 shrink-0 items-center justify-end sm:w-16';

/** For a row drawn without them (a break, lunch, a busy time): its status word stays in the column. */
export const ROW_NO_TOOLS_CLASS = '[&>*>.status]:mr-9 sm:[&>*>.status]:mr-[68px] lg:[&>*>.status]:mr-[100px]';

/** The same room beside the column's heading. */
export const HEAD_NO_TOOLS_CLASS = 'mr-9 sm:mr-[68px] lg:mr-[100px]';

/** Swap and the handle, at the right of a block's row. Empty (but as wide) on a row that has neither. */
export function RowTools({ title, onSwap, onGrab, onStep }: {
  title: string;
  onSwap?: () => void;
  onGrab?: (e: PointerEvent) => void;
  onStep: (dir: -1 | 1) => void;
}) {
  return (
    <span className={ROW_TOOLS}>
      {onSwap && <SwapButton title={title} onClick={onSwap} />}
      {onGrab ? <DragHandle title={title} onPointerDown={onGrab} onStep={onStep} /> : onSwap && <span className="w-8 max-sm:hidden" />}
    </span>
  );
}

function DragHandle({ title, onPointerDown, onStep }: {
  title: string;
  onPointerDown: (e: PointerEvent) => void;
  /** The keyboard's way: one place up or down. */
  onStep: (dir: -1 | 1) => void;
}) {
  return (
    <button
      type="button"
      data-plan-handle
      className="icon-btn relative z-10 h-9 w-8 cursor-grab active:cursor-grabbing max-lg:h-11"
      // A finger on it drags the block instead of scrolling the page. Inline, because
      // index.css sets touch-action on every button outside the utilities' layer.
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        e.stopPropagation();
        onStep(e.key === 'ArrowUp' ? -1 : 1);
      }}
      title="Drag to move"
      aria-label={`Move ${title}: drag it, or press the up and down arrows`}
    >
      <GripVertical size={18} aria-hidden />
    </button>
  );
}

function SwapButton({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      // A phone's row keeps its room for the title: Swap is in the block's sheet there.
      className="icon-btn relative z-10 h-9 w-8 max-sm:hidden"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title="Swap for another quest"
      aria-label={`Swap ${title} for another quest`}
      aria-haspopup="dialog"
    >
      <ArrowLeftRight size={16} aria-hidden />
    </button>
  );
}

/** The open place in the list where the block in hand would land. Over the block's own row, which has slid there. */
export function DropSlot({ where, settling }: { where: string; settling: boolean }) {
  return (
    <div
      className="absolute inset-0 z-20 grid place-items-center rounded-md px-4"
      style={{ background: 'color-mix(in srgb, var(--color-primary) 14%, var(--color-bg))', border: '2px dashed var(--color-primary)' }}
      aria-hidden
    >
      <span className="max-w-full truncate text-[13px] font-semibold text-(--color-primary)">{settling ? 'Moving…' : where}</span>
    </div>
  );
}

/** The block in hand: it follows the pointer over everything else, and says where it would go. */
export function DragCard({ drag, cardRef, title, where, minutes, hue }: {
  drag: PlanDrag | null;
  cardRef: Ref<HTMLDivElement>;
  title: string;
  where: string;
  minutes: number;
  hue: string;
}) {
  if (!drag || drag.settling) return null;
  return createPortal(
    <div
      ref={cardRef}
      className="pointer-events-none fixed z-[190] flex h-14 items-center gap-3 rounded-md px-3 shadow-xl shadow-black/60"
      style={{
        left: drag.box.left,
        top: drag.box.top,
        width: drag.box.width,
        background: 'var(--color-surface2)',
        border: '2px solid var(--color-primary)',
        willChange: 'transform',
      }}
      aria-hidden
    >
      <span className="tnum w-11 shrink-0 text-[14px] font-semibold text-(--color-muted)">{formatMinutes(minutes)}</span>
      <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: hue }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-snug">{title}</span>
        <span className="block truncate text-[12px] font-semibold leading-snug" style={{ color: drag.target ? 'var(--color-primary)' : 'var(--color-muted)' }}>{where}</span>
      </span>
      <GripVertical size={18} className="shrink-0 text-(--color-primary)" />
    </div>,
    document.body,
  );
}
