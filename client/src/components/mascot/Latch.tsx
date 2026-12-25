/**
 * Latch, the guild's chest: he eats completed quests and keeps the treasure.
 * He lives where they end up (the completed list on Today) and by the
 * trophies.
 *
 *   <Latch size={64} mood="calm" />
 *
 * Moods: `peek` (the lid nearly shut, looking out), `calm` (open, showing his
 * list) and `fed` (coins in the air). With `eats`, a quest completed anywhere
 * on the page ("fg:departed", sent at the tap) feeds him for a moment; one
 * taken back, or refused by the server, does not. A 3D model, photographed
 * (design/mascots/pairs/latch.py). Hidden from screen readers: the words
 * beside him say what there is to say.
 */

import { useEffect, useState } from 'react';
import { LATCH } from './tockArt';
import './latch.css';

export type LatchMood = 'peek' | 'calm' | 'fed';
const MOODS: readonly LatchMood[] = ['peek', 'calm', 'fed'];
/** How long one quest keeps him happy. */
const FED_MS = 2600;

export function Latch({ size, mood = 'calm', eats = false, className }: { size: number; mood?: LatchMood; eats?: boolean; className?: string }) {
  const [bite, setBite] = useState(0);
  const [fed, setFed] = useState(false);
  useEffect(() => {
    if (!eats) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const eat = () => {
      clearTimeout(t);
      setBite((n) => n + 1);
      setFed(true);
      t = setTimeout(() => setFed(false), FED_MS);
    };
    const giveBack = () => {
      clearTimeout(t);
      setFed(false);
    };
    window.addEventListener('fg:departed', eat);
    window.addEventListener('fg:departed-failed', giveBack);
    window.addEventListener('fg:quest-uncompleted', giveBack);
    return () => {
      clearTimeout(t);
      window.removeEventListener('fg:departed', eat);
      window.removeEventListener('fg:departed-failed', giveBack);
      window.removeEventListener('fg:quest-uncompleted', giveBack);
    };
  }, [eats]);

  const shown = fed ? 'fed' : mood;
  return (
    <span className={`latch-art shrink-0 ${className ?? ''}`} aria-hidden data-mood={shown} style={{ width: Math.round((size * LATCH.w) / LATCH.h), height: size }}>
      <span key={bite} className="latch-jump" data-fed={fed || undefined}>
        {MOODS.filter((m) => m === mood || (eats && m === 'fed')).map((m) => (
          <img key={m} src={LATCH[m]} alt="" draggable={false} decoding="async" data-on={m === shown || undefined} />
        ))}
      </span>
    </span>
  );
}
