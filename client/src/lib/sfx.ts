/**
 * Juice engine — synthesized sound effects + haptics.
 *
 * No audio assets: every sound is generated on the fly with the Web Audio
 * API, so the bundle stays tiny and the sounds are crisp at any volume.
 *
 * The AudioContext is created lazily on first use (browsers require a user
 * gesture before audio can play) and reused thereafter.
 *
 * Mute state persists to localStorage and is exposed via a tiny pub/sub so
 * UI toggles can reflect it without prop-drilling.
 */

import { isNativeApp } from '../native/platform';

const LS_KEY = 'fg:sfx-enabled';
const LS_HAPTIC_KEY = 'fg:haptics-enabled';

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;

function readBool(key: string, dflt: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? dflt : v === '1';
  } catch {
    return dflt;
  }
}

let sfxEnabled = readBool(LS_KEY, true);
let hapticsEnabled = readBool(LS_HAPTIC_KEY, true);

// ─── pub/sub so toggles re-render ──────────────────────────────────────────────
type Listener = () => void;
const listeners = new Set<Listener>();
function emit() { listeners.forEach((l) => l()); }
export function subscribeSfx(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function isSfxEnabled(): boolean { return sfxEnabled; }
export function isHapticsEnabled(): boolean { return hapticsEnabled; }

export function setSfxEnabled(on: boolean): void {
  sfxEnabled = on;
  try { localStorage.setItem(LS_KEY, on ? '1' : '0'); } catch { /* ignore */ }
  // Audible confirmation when turning ON.
  if (on) blip(660, 0.08, 'sine', 0.18);
  emit();
}
export function setHapticsEnabled(on: boolean): void {
  hapticsEnabled = on;
  try { localStorage.setItem(LS_HAPTIC_KEY, on ? '1' : '0'); } catch { /* ignore */ }
  emit();
}

// ─── core audio ────────────────────────────────────────────────────────────────

/** Makes the AudioContext if there is none yet (suspended until a gesture resumes it). */
function makeCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.5;
    masterGain.connect(ctx.destination);
  }
  return ctx;
}

function getCtx(): AudioContext | null {
  const audio = makeCtx();
  // Resume if suspended (autoplay policy).
  if (audio?.state === 'suspended') void audio.resume();
  return audio;
}

/**
 * Making an AudioContext can hold the page for a long moment (hundreds of ms
 * on a slow device). Made on the first use, that moment fell on the first
 * seal of a visit and froze Tock's stamp (R4.3). So it is made ahead, while
 * the page is quiet after it loads; it waits suspended, and the first sound
 * (always after a tap) resumes it, which is quick.
 */
export function warmSfx(): void {
  if (typeof window === 'undefined' || !sfxEnabled || ctx) return;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  const make = () => {
    if (sfxEnabled) makeCtx();
  };
  if (w.requestIdleCallback) w.requestIdleCallback(make, { timeout: 4000 });
  else setTimeout(make, 1500);
}
warmSfx();

/**
 * Play a single tone. `decay` shapes a quick exponential fade so notes
 * never click. Safe to call when muted (no-ops).
 */
function blip(
  freq: number,
  durSec: number,
  type: OscillatorType = 'sine',
  gain = 0.25,
  startOffset = 0,
): void {
  if (!sfxEnabled) return;
  const audio = getCtx();
  if (!audio || !masterGain) return;
  const t0 = audio.currentTime + startOffset;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  // Tiny attack + exponential release for a pleasant pluck.
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t0);
  osc.stop(t0 + durSec + 0.02);
}

/** Play a sequence of [freq, atSec, durSec] notes — used for chords/arpeggios. */
function sequence(notes: Array<[number, number, number]>, type: OscillatorType = 'sine', gain = 0.22): void {
  for (const [freq, at, dur] of notes) blip(freq, dur, type, gain, at);
}

// ─── haptics ─────────────────────────────────────────────────────────────────

/** The iPhone's patterns, used instead of navigator.vibrate inside the app. */
type NativeBuzz = 'light' | 'medium' | 'success' | 'levelUp';

// Loaded on first use, so the website never fetches the plugin.
let hapticsPlugin: Promise<typeof import('@capacitor/haptics')> | null = null;

function nativeBuzz(kind: NativeBuzz): void {
  try {
    hapticsPlugin ??= import('@capacitor/haptics');
    void hapticsPlugin
      .then(async ({ Haptics, ImpactStyle, NotificationType }) => {
        if (kind === 'light') await Haptics.impact({ style: ImpactStyle.Light });
        else if (kind === 'medium') await Haptics.impact({ style: ImpactStyle.Medium });
        else if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
        else {
          await Haptics.impact({ style: ImpactStyle.Heavy });
          await new Promise((r) => setTimeout(r, 140));
          await Haptics.notification({ type: NotificationType.Success });
        }
      })
      .catch(() => { /* plugin missing or not implemented: no buzz, no error */ });
  } catch { /* ignore */ }
}

/** `pattern` is today's web buzz (unchanged); `native` is its closest iPhone haptic, used only in the app. */
function vibrate(pattern: number | number[], native?: NativeBuzz): void {
  if (!hapticsEnabled) return;
  if (isNativeApp && native) {
    nativeBuzz(native);
    return;
  }
  try {
    navigator.vibrate?.(pattern);
  } catch { /* unsupported */ }
}

// ─── named effects ─────────────────────────────────────────────────────────────

// Notes (Hz) — a pentatonic-ish palette so combinations always sound nice.
const C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880, C6 = 1046.5, E6 = 1318.5, G6 = 1568;

/** Quest completed — a bright rising two-note "ding". */
export function sfxComplete(): void {
  sequence([[E5, 0, 0.12], [A5, 0.07, 0.18]], 'triangle', 0.28);
  vibrate(18, 'success');
}

/** XP earned — a soft tick. Use for incremental gains. */
export function sfxXp(): void {
  blip(G5, 0.07, 'sine', 0.16);
}

/** Achievement unlocked — sparkly ascending arpeggio. */
export function sfxAchievement(): void {
  sequence([[C5, 0, 0.1], [E5, 0.08, 0.1], [G5, 0.16, 0.1], [C6, 0.24, 0.22]], 'triangle', 0.24);
  vibrate([12, 30, 12], 'medium');
}

/** Level up — triumphant fanfare. */
export function sfxLevelUp(): void {
  sequence(
    [[C5, 0, 0.12], [E5, 0.1, 0.12], [G5, 0.2, 0.12], [C6, 0.3, 0.16], [E6, 0.4, 0.16], [G6, 0.5, 0.4]],
    'sawtooth',
    0.16,
  );
  // soft harmony layer
  sequence([[C5, 0.3, 0.5], [G5, 0.5, 0.5]], 'sine', 0.1);
  vibrate([20, 40, 20, 40, 60], 'levelUp');
}

/** The train pulls into a station: a soft two-note whistle, then the bell. */
export function sfxArrive(): void {
  sequence([[D5, 0, 0.32], [A5, 0.02, 0.32], [C5, 0.36, 0.5], [G5, 0.38, 0.5]], 'sine', 0.12);
  sequence([[E6, 0.95, 0.35]], 'triangle', 0.14);
  vibrate([14, 60, 14], 'medium');
}

/** Wheel spin — a quick whoosh-ish descending blip cluster. */
export function sfxSpin(): void {
  sequence([[G6, 0, 0.05], [E6, 0.05, 0.05], [C6, 0.1, 0.05], [G5, 0.15, 0.06]], 'square', 0.1);
}

/** Generic UI click / confirm. */
export function sfxClick(): void {
  blip(A5, 0.04, 'sine', 0.12);
  vibrate(8, 'light');
}

/** Timer started — calm low confirm. */
export function sfxStart(): void {
  sequence([[D5, 0, 0.1], [A5, 0.06, 0.14]], 'sine', 0.2);
  vibrate(12, 'light');
}

/**
 * Tock's seal landing: a short wooden "tock". A bright click that drops in
 * pitch at once, over a soft low thump, about a tenth of a second in all.
 * Silent when sound is off, like every effect here.
 */
export function sfxTock(): void {
  if (!sfxEnabled) return;
  const audio = getCtx();
  if (!audio || !masterGain) return;
  const t0 = audio.currentTime;
  const voice = (type: OscillatorType, from: number, to: number, gain: number, dur: number) => {
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(to, t0 + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(masterGain!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  };
  voice('triangle', 1250, 620, 0.22, 0.07); // the click of the seal
  voice('sine', 210, 120, 0.2, 0.11); // the thump of the desk
  vibrate(10, 'light');
}
