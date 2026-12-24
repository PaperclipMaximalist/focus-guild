import { MapPin, Star, TriangleAlert, Undo2 } from 'lucide-react';
import { useQuestStore } from '../store/useQuestStore';
import { useUserStore } from '../store/useUserStore';
import { useAchievementsStore } from '../store/useAchievementsStore';
import { useLevelUpStore } from '../store/useLevelUpStore';
import { useToastStore } from '../components/toastStore';
import { useJourneyStore } from '../store/useJourneyStore';
import { placeAt } from '../journey/stations';
import { errorText, type CompleteQuestResult, type TimeCall } from './api';
import { duckReact } from '../store/useMascotStore';
import { achievementIcon } from './achievementCatalog';
import { completionNotice, undoFailedText } from './completionNotice';
import { spawnConfetti } from './confetti';
import { levelFromXP } from './levels';
import { sfxAchievement, sfxArrive, sfxComplete, sfxLevelUp } from './sfx';

/**
 * The one way a quest gets completed: store call, XP, sounds, the notice,
 * streak, trophies and the level-up splash. Rethrows on failure so a row can
 * put its tick back.
 *
 * A completion gets one notice, "+8 XP · Call the plumber", with its streak
 * news and the new XP total on the line under it and an Undo that takes back
 * that quest and only that one, even after other quests have been ticked
 * since. Trophies earned with it get a notice of their own ("Trophy: First
 * Steps +25 XP").
 */
export function useCompleteQuest() {
  // Actions only, by selector: the caller does not redraw when a list or the
  // member's XP changes (R5.1, the seal's frozen frame). The member is read
  // at the tap instead.
  const applyXPGain = useUserStore((s) => s.applyXPGain);
  const complete = useQuestStore((s) => s.complete);
  const completeDaily = useQuestStore((s) => s.completeDaily);
  const uncomplete = useQuestStore((s) => s.uncomplete);
  const uncompleteDaily = useQuestStore((s) => s.uncompleteDaily);
  const pushToast = useToastStore((s) => s.push);
  const addUnlockedToStore = useAchievementsStore((s) => s.addUnlocked);
  const removeUnlockedFromStore = useAchievementsStore((s) => s.removeUnlocked);

  return async (id: string, opts?: { daily?: boolean; sub?: string; call?: TimeCall }): Promise<CompleteQuestResult> => {
    const user = useUserStore.getState().user;
    if (!user) throw new Error('No member');
    const prevLevel = levelFromXP(user.totalXP).level;
    let result: CompleteQuestResult;
    try {
      result = opts?.daily ? await completeDaily(id, opts.call) : await complete(id, opts?.call);
    } catch (e) {
      // The row puts its tick back; say why.
      pushToast({ icon: TriangleAlert, title: 'Could not complete that quest', sub: `Nothing changed. ${errorText(e)}`, variant: 'error' });
      throw e;
    }
    applyXPGain(result.totalXP, result.newStreak, result.newMultiplier);
    sfxComplete();

    const newLevel = levelFromXP(result.totalXP).level;
    const name = result.quest.title.trim() || 'That quest';
    const notice = completionNotice(result, opts?.sub);
    let levelUpTimer: ReturnType<typeof setTimeout> | undefined;
    let trophySoundTimer: ReturnType<typeof setTimeout> | undefined;
    let arrivalTimer: ReturnType<typeof setTimeout> | undefined;

    // A mis-tap is taken back here, not asked about beforehand. What Undo
    // restores is the state behind the notice and the splash.
    const undo = async () => {
      if (levelUpTimer) clearTimeout(levelUpTimer);
      if (trophySoundTimer) clearTimeout(trophySoundTimer);
      if (arrivalTimer) clearTimeout(arrivalTimer);
      if (newLevel > prevLevel && useLevelUpStore.getState().level === newLevel) {
        useLevelUpStore.getState().dismiss();
      }
      try {
        const back = opts?.daily ? await uncompleteDaily(id) : await uncomplete(id);
        // Absolute values, whatever the action's name says.
        useUserStore.getState().applyXPGain(back.totalXP, back.currentStreak, back.multiplier);
        if (back.relockedAchievements?.length) removeUnlockedFromStore(back.relockedAchievements);
        duckReact('undo');
        pushToast({ icon: Undo2, title: 'Taken back', sub: `${name} is on your list again`, variant: 'xp' });
        void useJourneyStore.getState().load();
        window.dispatchEvent(new CustomEvent('fg:quest-uncompleted', { detail: { questId: id } }));
      } catch (e) {
        pushToast({ icon: TriangleAlert, title: 'Could not take that back', sub: undoFailedText(e, name, opts?.daily), variant: 'error' });
      }
    };

    pushToast({
      icon: Star,
      title: notice.title,
      sub: notice.sub,
      variant: 'xp',
      action: { label: 'Undo', run: () => void undo() },
    });

    // Trophies earned with it get their own notice, by name and XP (N3.12).
    // Tock cheers it from the toast stream (MascotDock, with the count).
    const firstTrophy = result.newlyUnlocked?.[0];
    if (firstTrophy && notice.trophyNotice) {
      pushToast({ icon: achievementIcon(firstTrophy.slug), title: notice.trophyNotice.title, sub: notice.trophyNotice.sub, variant: 'badge' });
    } else if (notice.streak && result.newStreak >= 2) {
      duckReact('streak', result.newStreak);
    }

    if (result.newlyUnlocked && result.newlyUnlocked.length > 0) {
      addUnlockedToStore(result.newlyUnlocked.map((a) => ({ ...a, unlockedAt: new Date().toISOString() })));
      trophySoundTimer = setTimeout(sfxAchievement, 400);
    }

    if (newLevel > prevLevel) {
      levelUpTimer = setTimeout(() => {
        sfxLevelUp();
        useLevelUpStore.getState().show(newLevel);
        duckReact('levelUp');
        spawnConfetti();
      }, 500);
    }

    // The train moved. A station is announced after the XP (and any trophy) has
    // had its moment, and waits on the Journey page if the notice is missed.
    void useJourneyStore.getState().load();
    const station = result.arrived?.[result.arrived.length - 1];
    if (station !== undefined) {
      arrivalTimer = setTimeout(
        () => {
          sfxArrive();
          pushToast({
            icon: MapPin,
            title: `Arrived at ${placeAt(station).name}`,
            sub: 'There is a postcard for you',
            variant: 'badge',
            action: { label: 'Open', run: () => useJourneyStore.getState().openCard(station) },
          });
        },
        notice.trophyNotice || newLevel > prevLevel ? 4000 : 1200,
      );
    }
    return result;
  };
}
