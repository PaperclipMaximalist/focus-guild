/**
 * The front door: one question, then the film.
 *
 * This file is on the sign-in page, so it is small. The film itself (three.js,
 * the drawings, the sound) is only asked for once somebody presses Begin.
 * What the visitor types never leaves the page: it is drawn into the film, and
 * waits in the quick-add box (components/quickAddDraft.ts) if they sign up.
 */

import { Component, Suspense, lazy, useState, type FormEvent, type ReactNode } from 'react';

import { writeQuickDraft } from '../components/quickAddDraft';
import { useDialog } from '../lib/useDialog';
import wide from './art/door-wide.webp';
import tall from './art/door-tall.webp';
import trackUrl from './art/film.mp3?url';
import { MAX_QUEST_LENGTH, cleanQuest } from './quest';
import { Track } from './sound';

const Player = lazy(() => import('./Player'));

/** The film's files did not arrive, or this browser cannot draw it. */
class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Intro({ onClose }: { onClose: () => void }) {
  const ref = useDialog<HTMLDivElement>(true, onClose);
  const [typed, setTyped] = useState('');
  const [playing, setPlaying] = useState<Track | null>(null);

  const begin = (e: FormEvent) => {
    e.preventDefault();
    if (typed.trim()) writeQuickDraft(typed.trim());
    const sound = new Track(trackUrl);
    sound.unlock();
    setPlaying(sound);
  };

  const sorry = (
    <div className="absolute inset-0 grid place-items-center p-6 text-center">
      <div>
        <p role="alert" className="text-lg">The film could not start in this browser.</p>
        <button type="button" onClick={onClose} className="intro-go mt-5">Go to sign in</button>
      </div>
    </div>
  );

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label="Focus Guild, the intro" tabIndex={-1} className="intro">
      <picture>
        <source media="(orientation: portrait)" srcSet={tall} />
        <img src={wide} alt="" className="absolute inset-0 h-full w-full object-cover" />
      </picture>
      {playing ? (
        <Guard fallback={sorry}>
          <Suspense fallback={<p role="status" className="intro-wait">Opening the portal…</p>}>
            <Player sound={playing} quest={cleanQuest(typed)} own={typed.trim() !== ''} onClose={onClose} failed={sorry} />
          </Suspense>
        </Guard>
      ) : (
        <form onSubmit={begin} className="intro-ask">
          <h1 className="intro-title">What have you been putting off?</h1>
          <div className="mt-6 flex w-full max-w-xl gap-3 max-sm:flex-col">
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              maxLength={MAX_QUEST_LENGTH}
              aria-label="What have you been putting off?"
              placeholder="That email. The essay. The dentist."
              autoComplete="off"
              enterKeyHint="go"
              className="intro-field"
            />
            <button type="submit" className="intro-go">Begin</button>
          </div>
          <p className="mt-4 text-sm">Three minutes, best with sound. What you type stays on this device.</p>
          <button type="button" onClick={onClose} className="intro-skip mt-5">Skip to sign in</button>
        </form>
      )}
    </div>
  );
}
