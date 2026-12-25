/**
 * A note to the next session: one line on where to pick a quest up, asked for
 * when the timer is stopped part way, and shown wherever the quest is started
 * again. Written while it is still in their head, so it need not be carried.
 */

import { useEffect, useState } from 'react';
import { Bookmark, TriangleAlert } from 'lucide-react';
import { errorText } from '../lib/api';
import { useToastStore } from '../components/toastStore';
import { useCoachStore } from '../store/useCoachStore';
import { leftWhen, spelled } from './coachWords';
import { Sheet } from './Sheet';

export function NoteSheet() {
  const noting = useCoachStore((s) => s.noting);
  const skip = useCoachStore((s) => s.skipNote);
  return (
    <Sheet
      open={!!noting}
      onClose={skip}
      about={noting ? (noting.saved ? `${spelled(noting.saved)} saved on ${noting.title}` : noting.title) : undefined}
      title="Where will you pick this up?"
      closeLabel="Skip the note"
    >
      {noting && <NoteForm key={noting.id} questId={noting.id} asked={noting.saved > 0} />}
    </Sheet>
  );
}

function NoteForm({ questId, asked }: { questId: string; asked: boolean }) {
  const save = useCoachStore((s) => s.saveNote);
  const skip = useCoachStore((s) => s.skipNote);
  const known = useCoachStore((s) => s.notes[questId]);
  const pushToast = useToastStore((s) => s.push);
  const [text, setText] = useState(known?.text ?? '');
  const [busy, setBusy] = useState(false);
  const words = text.trim();
  // Clearing a note is a change too; an empty new one is nothing to save.
  const canSave = !busy && (!!words || !!known);
  const submit = async () => {
    if (!canSave) return;
    setBusy(true);
    try {
      await save(words);
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: 'Your note was not saved', sub: errorText(e), variant: 'error' });
      setBusy(false);
    }
  };
  return (
    <form
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-sm text-(--color-muted)">The next thing to do, for the you who comes back to it.</p>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} aria-label="Where to pick this up" placeholder="Second paragraph, then the quotes" className="form-input mt-3 w-full" />
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={!canSave} className="btn-primary disabled:opacity-50">
          <Bookmark size={15} aria-hidden /> {busy ? 'Saving…' : 'Leave the note'}
        </button>
        <button type="button" onClick={skip} className="btn-quiet">
          {asked ? 'Skip' : 'Cancel'}
        </button>
      </div>
    </form>
  );
}

/** The note left on a quest, if there is one. */
export function LeftOff({ questId, className = '' }: { questId: string; className?: string }) {
  const note = useCoachStore((s) => s.notes[questId]);
  const loadNote = useCoachStore((s) => s.loadNote);
  useEffect(() => {
    void loadNote(questId);
  }, [questId, loadNote]);
  if (!note) return null;
  return (
    <p className={`flex items-start gap-2 text-left text-[13px] ${className}`}>
      <Bookmark size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--color-primary)' }} aria-hidden />
      <span className="min-w-0 break-words">
        <span className="font-semibold">{note.text}</span> <span className="text-(--color-muted)">Your note, {leftWhen(note.at)}</span>
      </span>
    </p>
  );
}
