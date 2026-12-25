/**
 * What is said when XP reaches somewhere: the station's notice, and the
 * notice of a bounty claimed by a sitting, which no completion announces.
 */

import { MapPin, Target } from 'lucide-react';
import { useToastStore } from '../components/toastStore';
import type { SittingClaimDTO } from '../lib/api';
import { spawnConfetti } from '../lib/confetti';
import { levelFromXP } from '../lib/levels';
import { sfxArrive, sfxComplete, sfxLevelUp } from '../lib/sfx';
import { useJourneyStore } from '../store/useJourneyStore';
import { useLevelUpStore } from '../store/useLevelUpStore';
import { useUserStore } from '../store/useUserStore';
import { placeAt } from './stations';

/** The last station reached, a moment after the XP has had its own. Returns the timer, for an Undo to stop. */
export function announceArrival(arrived: readonly number[] | undefined, delayMs: number): ReturnType<typeof setTimeout> | undefined {
  const station = arrived?.[arrived.length - 1];
  if (station === undefined) return undefined;
  return setTimeout(() => {
    sfxArrive();
    useToastStore.getState().push({
      icon: MapPin,
      title: `Arrived at ${placeAt(station).name}`,
      sub: 'There is a postcard for you',
      variant: 'badge',
      action: { label: 'Open', run: () => useJourneyStore.getState().openCard(station) },
    });
  }, delayMs);
}

/** A sitting on a long quest claimed today's bounty. The quest itself is still open. */
export function announceSitting(claim: SittingClaimDTO, questTitle: string): void {
  const before = useUserStore.getState().user;
  useUserStore.getState().applyXPGain(claim.totalXP, claim.newStreak, claim.newMultiplier);
  sfxComplete();
  useToastStore.getState().push({ icon: Target, title: `+${claim.xp} XP · Bounty claimed`, sub: `You sat down with ${questTitle}`, variant: 'xp' });
  const level = levelFromXP(claim.totalXP).level;
  const levelled = !!before && level > levelFromXP(before.totalXP).level;
  if (levelled) {
    setTimeout(() => {
      sfxLevelUp();
      useLevelUpStore.getState().show(level);
      spawnConfetti();
    }, 500);
  }
  void useJourneyStore.getState().load();
  announceArrival(claim.arrived, levelled ? 4000 : 1200);
}
