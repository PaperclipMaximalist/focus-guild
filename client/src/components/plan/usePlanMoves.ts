/**
 * Rearranging the Plan by hand, for the Plan page: a drag, one place up or
 * down from the keyboard, and a swap. Each is sent at once, says where the
 * quest ended up, and can be undone.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownUp, ArrowLeftRight, TriangleAlert } from 'lucide-react';
import type { ScheduleBlock, SwapOption } from '../../lib/api';
import { canDrag, dropEdit, dropText, swapText } from '../../lib/planMoves';
import { useScheduleStore } from '../../store/useScheduleStore';
import { useToastStore } from '../toastStore';
import { usePlanDrag } from './usePlanDrag';

/** How long the row that landed stays marked. */
const LANDED_MS = 1600;

export function usePlanMoves({ blocks, statusOf, titleOf }: {
  /** The day on screen, in order. */
  blocks: readonly ScheduleBlock[];
  statusOf: (b: ScheduleBlock) => 'past' | 'active' | 'upcoming';
  titleOf: (b: ScheduleBlock) => string;
}) {
  const moveByHand = useScheduleStore((s) => s.moveByHand);
  const push = useToastStore((s) => s.push);
  const dismiss = useToastStore((s) => s.dismiss);
  const [landedId, setLandedId] = useState<string | null>(null);
  const [swapping, setSwapping] = useState<ScheduleBlock | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const land = useCallback((id: string) => {
    setLandedId(id);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLandedId(null), LANDED_MS);
  }, []);

  // One notice at a time: Undo takes back the last move only, so an older one's must not stay up.
  const said = useRef<number | null>(null);
  const hush = useCallback(() => {
    if (said.current !== null) dismiss(said.current);
    said.current = null;
  }, [dismiss]);
  const pushToast = useCallback((t: Parameters<typeof push>[0]) => {
    hush();
    said.current = push(t);
  }, [hush, push]);

  /** Open the Swap sheet; the last move's notice would lie over its list on a phone. */
  const openSwap = useCallback((block: ScheduleBlock) => {
    hush();
    setSwapping(block);
  }, [hush]);

  const nameOf = useCallback((questId: string) => {
    const b = useScheduleStore.getState().schedule.find((x) => x.taskId === questId);
    return b ? titleOf(b) : 'Another quest';
  }, [titleOf]);

  const undo = useCallback(() => {
    void moveByHand({ kind: 'undo_edit' }).then(({ message }) => {
      if (message) pushToast({ icon: TriangleAlert, title: 'Not undone', sub: message, variant: 'error' });
    });
  }, [moveByHand, pushToast]);

  const send = useCallback(async (id: string, t: { beside: string; side: 'before' | 'after' }) => {
    const block = blocks.find((b) => b.id === id);
    if (!block) return null;
    const title = titleOf(block);
    const { outcome, message } = await moveByHand(dropEdit(id, t));
    if (!outcome) {
      pushToast({ icon: TriangleAlert, title: `${title} stays where it was`, sub: message ?? undefined, variant: 'error' });
      return null;
    }
    land(outcome.blockId);
    pushToast({ icon: ArrowDownUp, ...dropText(title, block.start, outcome, nameOf), variant: 'xp', action: { label: 'Undo', run: undo } });
    return outcome.blockId;
  }, [blocks, titleOf, nameOf, moveByHand, pushToast, land, undo]);

  const { listRef, cardRef, drag, begin, isDragClick } = usePlanDrag(send);

  /** The keyboard on a handle: past the next quest up or down, keeping the focus on the handle. */
  const step = useCallback(async (id: string, dir: -1 | 1) => {
    const order = blocks.filter((b) => canDrag(b, statusOf(b)));
    const other = order[order.findIndex((b) => b.id === id) + dir];
    if (!other) return;
    const at = await send(id, { beside: other.id, side: dir < 0 ? 'before' : 'after' });
    if (at) requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-plan-row="${CSS.escape(at)}"] [data-plan-handle]`)?.focus());
  }, [blocks, statusOf, send, listRef]);

  /** Resolves with why the swap was refused, or null once the plan has changed. */
  const swap = useCallback(async (block: ScheduleBlock, into: SwapOption): Promise<string | null> => {
    const out = titleOf(block);
    const { outcome, message } = await moveByHand({ kind: 'swap_quest', blockId: block.id, questId: into.questId });
    if (!outcome) return message ?? 'The swap did not go through.';
    setSwapping(null);
    land(outcome.blockId);
    const issues = useScheduleStore.getState().feasibilityReport?.issues ?? [];
    pushToast({ icon: ArrowLeftRight, ...swapText(into.title, out, outcome, issues), variant: 'xp', action: { label: 'Undo', run: undo } });
    return null;
  }, [titleOf, moveByHand, pushToast, land, undo]);

    /** What the card and its empty place say: "After Pick the photos". */
  const beside = drag?.target ? blocks.find((b) => b.id === drag.target!.beside) : undefined;
  const where = beside ? `${drag!.target!.side === 'after' ? 'After' : 'Before'} ${titleOf(beside)}` : 'Its place now';

  return { listRef, cardRef, drag, where, begin, isDragClick, step, landedId, swapping, openSwap, closeSwap: () => setSwapping(null), swap };
}
