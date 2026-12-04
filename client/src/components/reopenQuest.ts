/**
 * "Not done" on a finished quest: put it back on the list, take back its XP
 * and any trophy it unlocked, and say so. Used by the completed list on Today,
 * where the XP toast's own Undo has long gone.
 *
 * The store reloads the lists and tells the plan (planInputsChanged); this adds
 * what the member sees and the numbers on their profile.
 */

import { TriangleAlert, Undo2 } from 'lucide-react';
import { errorText } from '../lib/api';
import { useQuestStore } from '../store/useQuestStore';
import { useUserStore } from '../store/useUserStore';
import { useAchievementsStore } from '../store/useAchievementsStore';
import { useToastStore } from './toastStore';

/** True when the quest is open again. Never throws: a failure is said in a toast. */
export async function reopenQuest(id: string, title: string): Promise<boolean> {
  const toast = useToastStore.getState().push;
  try {
    const back = await useQuestStore.getState().uncomplete(id);
    // Absolute values from the server, whatever the action's name says.
    useUserStore.getState().applyXPGain(back.totalXP, back.currentStreak, back.multiplier);
    if (back.relockedAchievements?.length) useAchievementsStore.getState().removeUnlocked(back.relockedAchievements);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('fg:quest-uncompleted', { detail: { questId: id } }));
    toast({ icon: Undo2, title: 'Back on your list', sub: title, variant: 'xp' });
    return true;
  } catch (err) {
    toast({ icon: TriangleAlert, title: `Couldn't reopen ${title}`, sub: errorText(err), variant: 'error' });
    return false;
  }
}
