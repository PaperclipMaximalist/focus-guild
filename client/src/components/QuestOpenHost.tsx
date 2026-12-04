/**
 * Opens one quest's sheet from anywhere: the command palette finds a quest
 * by title and Enter lands here, on whatever page the member is on. Edit
 * opens the quest editor on top. Mounted once in App.tsx.
 *
 * It also holds the app-wide editor for a new quest (N3.1): the +, the
 * sidebar's New quest, N and the palette open it over the page the member is
 * on, when that page has no editor of its own (lib/questEditor). Cancel
 * leaves them where they were.
 *
 * The quest is read live from the quest store (open, routines and finished),
 * so a completion or an edit made from the sheet shows at once.
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Quest } from '../lib/api';
import { WORDS } from '../lib/names';
import { QUEST_MODAL_OPEN_HOST, registerNewQuestHost } from '../lib/questEditor';
import { useCompleteQuest } from '../lib/useCompleteQuest';
import { useQuestStore } from '../store/useQuestStore';
import { QuestDetail } from './QuestDetail';
import { QuestModal } from './QuestModal';
import { closeQuestSheet, openQuestSheetId, openQuestSheetSnapshot, subscribeQuestSheet } from './questSheet';

export function QuestOpenHost() {
  const id = useSyncExternalStore(subscribeQuestSheet, openQuestSheetId, openQuestSheetId);
  const live = useQuestStore((s) =>
    id ? (s.quests.find((q) => q.id === id) ?? s.recurring.find((q) => q.id === id) ?? s.completed.find((q) => q.id === id) ?? null) : null,
  );
  const quest = live ?? (id ? openQuestSheetSnapshot() : null);
  const complete = useCompleteQuest();
  const [editing, setEditing] = useState<Quest | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const open = () => {
      setEditing(null);
      setCreating(true);
    };
    window.addEventListener(QUEST_MODAL_OPEN_HOST, open);
    const unregister = registerNewQuestHost();
    return () => {
      window.removeEventListener(QUEST_MODAL_OPEN_HOST, open);
      unregister();
    };
  }, []);

  return (
    <>
      <QuestDetail
        open={!!quest}
        quest={quest}
        onClose={closeQuestSheet}
        onComplete={(qid) => (quest?.isRecurring ? complete(qid, { daily: true, sub: `${WORDS.routine} done` }) : complete(qid))}
        onEdit={() => {
          if (quest) setEditing(quest);
          closeQuestSheet();
        }}
      />
      <QuestModal open={!!editing} onClose={() => setEditing(null)} editing={editing} />
      <QuestModal open={creating} onClose={() => setCreating(false)} editing={null} />
    </>
  );
}
