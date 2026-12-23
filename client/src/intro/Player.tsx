/** Plays the film: the picture follows the sound track's clock. Loaded only when somebody presses Begin. */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

import { createFilm, type Film } from './film';
import type { Track } from './sound';
import { DURATION, LINES, stillAt } from './timeline';

interface Props {
  sound: Track;
  quest: string;
  /** The quest is the visitor's own, not the sample. */
  own: boolean;
  onClose: () => void;
  failed: ReactNode;
}

/** From here the last picture holds, and what to do next is offered. */
const ENDING = 176.4;
const LAST = DURATION - 0.1;

export default function Player({ sound, quest, own, onClose, failed }: Props) {
  const stage = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLCanvasElement>(null);
  const clock = useRef({ t: 0, going: true });
  const [state, setState] = useState<'loading' | 'on' | 'broken'>('loading');
  const [going, setGoing] = useState(true);
  const [muted, setMuted] = useState(false);
  const [ending, setEnding] = useState(false);

  const go = useCallback((on: boolean) => {
    clock.current.going = on;
    setGoing(on);
    if (on) void sound.play();
    else sound.pause();
  }, [sound]);

  const again = () => {
    clock.current = { t: 0, going: true };
    setGoing(true);
    setEnding(false);
    void sound.start();
  };

  const hush = useCallback(() => setMuted(sound.toggleMute()), [sound]);

  useEffect(() => {
    let film: Film | null = null;
    let frame = 0;
    let gone = false;
    let last = 0;
    let drawn = -1;
    let scale = 1;
    let slow = 0;
    let ended = false;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const touch = window.matchMedia('(pointer: coarse)').matches;

    const fit = () => {
      if (!film) return;
      const w = window.innerWidth, h = window.innerHeight;
      // Never more pixels than a full HD frame has: past that it costs heat, not beauty.
      const most = Math.sqrt((touch ? 1.3e6 : 2.1e6) / (w * h));
      const k = Math.min(window.devicePixelRatio || 1, most);
      film.resize(Math.round(w * k * scale), Math.round(h * k * scale), 1 / scale);
      drawn = -1;
    };

    const tick = (now: number) => {
      if (gone || !film) return;
      frame = requestAnimationFrame(tick);
      const c = clock.current;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (c.going) {
        c.t += dt;
        // The sound is the clock. Small differences are eased away, large ones jumped.
        const heard = sound.time;
        if (heard !== null) {
          const off = heard - c.t;
          c.t += Math.abs(off) > 0.12 ? off : off * 0.1;
        }
        c.t = Math.min(c.t, LAST);
        // Too slow for this device: fewer pixels, rather than fewer frames.
        slow = slow * 0.95 + dt * 0.05;
        if (slow > 0.036 && scale > 0.45) {
          scale *= 0.8;
          slow = 0;
          fit();
        }
      }
      const show = still.matches ? stillAt(c.t) : c.t;
      if (show !== drawn) {
        film.render(show);
        drawn = show;
      }
      if (c.t >= ENDING !== ended) {
        ended = !ended;
        setEnding(ended);
      }
    };

    const away = () => {
      if (document.hidden && clock.current.going) go(false);
    };

    void (async () => {
      try {
        const made = await createFilm({ stage: stage.current!, words: words.current!, quest, quality: touch ? 'low' : 'high' });
        if (gone) return made.dispose();
        film = made;
        film.warm();
        fit();
        film.render(0);
        await sound.start();
        if (gone) return;
        setState('on');
        last = performance.now();
        frame = requestAnimationFrame(tick);
      } catch {
        if (!gone) setState('broken');
      }
    })();
    window.addEventListener('resize', fit);
    document.addEventListener('visibilitychange', away);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', fit);
      document.removeEventListener('visibilitychange', away);
      sound.pause();
      film?.dispose();
    };
  }, [sound, quest, go]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // A focused button already answers to the space bar.
      if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        go(!clock.current.going);
      } else if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey) hush();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go, hush]);

  if (state === 'broken') return failed;
  const PlayIcon = going ? Pause : Play;
  const SoundIcon = muted ? VolumeX : Volume2;
  return (
    <>
      <div className={state === 'on' ? 'absolute inset-0 bg-[#0a0524]' : 'invisible absolute inset-0'} aria-hidden>
        <canvas ref={stage} className="absolute inset-0 h-full w-full" />
        <canvas ref={words} className="absolute inset-0 h-full w-full" />
      </div>
      {state === 'loading' && <p role="status" className="intro-wait">Opening the portal…</p>}
      {/* The same words for a screen reader, at its own pace. */}
      <div className="sr-only">
        <p>What is said in the film:</p>
        <ul>{LINES.map((l) => <li key={l.id}>{l.text}</li>)}</ul>
      </div>
      <div className="intro-bar">
        {state === 'on' && !ending && (
          <>
            <button type="button" className="intro-icon" onClick={() => go(!going)} aria-label={going ? 'Pause' : 'Play'}>
              <PlayIcon size={20} aria-hidden />
            </button>
            <button type="button" className="intro-icon" onClick={hush} aria-label={muted ? 'Sound on' : 'Sound off'}>
              <SoundIcon size={20} aria-hidden />
            </button>
          </>
        )}
        {!ending && <button type="button" className="intro-skip" onClick={onClose}>Skip</button>}
      </div>
      {ending && (
        <div className="intro-end">
          <button type="button" className="intro-go" onClick={onClose} autoFocus>
            <span className="truncate">{own ? `Start with “${quest}”` : 'Start your first quest'}</span>
          </button>
          <button type="button" className="intro-skip" onClick={again}>
            <RotateCcw size={16} aria-hidden /> Watch again
          </button>
        </div>
      )}
    </>
  );
}
