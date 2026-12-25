/**
 * The week as a picture to send to somebody: a place on the line, three
 * numbers and where the app lives. Numbers only: a quest's name never goes on
 * it, because a picture outlives the moment it was shared in.
 */

import type { LetterDTO } from '../lib/api';
import { WEB_URL } from '../native/platform';
import { sceneUrl } from '../journey/scenes';
import { placeAt } from '../journey/stations';
import { shareNumbers, weekRange } from './coachWords';

const W = 1080;
const H = 1350;
const PAPER = '#f7eedb';
const INK = '#2a2233';
const FADED = '#6b5f6e';

function picture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The picture could not be drawn.'));
    img.src = src;
  });
}

export async function drawShareCard(letter: LetterDTO, station: number): Promise<Blob> {
  const place = placeAt(station);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('The picture could not be drawn.');
  const display = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'sans-serif';
  const sans = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'sans-serif';
  await Promise.all([document.fonts.load(`700 120px ${display}`), document.fonts.load(`600 40px ${sans}`)]).catch(() => undefined);

  c.fillStyle = PAPER;
  c.fillRect(0, 0, W, H);
  const img = await picture(sceneUrl(place.scene));
  const pad = 40;
  const w = W - pad * 2;
  const h = Math.round((w * 2) / 3);
  c.save();
  if (place.hue) c.filter = `hue-rotate(${place.hue}deg)`;
  if (place.mirrored) {
    c.translate(W, 0);
    c.scale(-1, 1);
  }
  c.drawImage(img, pad, pad, w, h);
  c.restore();

  const left = pad + 24;
  c.textBaseline = 'alphabetic';
  let y = pad + h + 96;
  c.fillStyle = INK;
  c.font = `700 84px ${display}`;
  c.fillText('My week', left, y);
  c.fillStyle = FADED;
  c.font = `600 36px ${sans}`;
  c.textAlign = 'right';
  c.fillText(weekRange(letter.week), W - left, y);
  c.textAlign = 'left';

  y += 104;
  for (const n of shareNumbers(letter)) {
    c.fillStyle = INK;
    c.font = `700 88px ${display}`;
    c.fillText(n.value, left, y);
    const at = left + c.measureText(n.value).width + 22;
    c.fillStyle = FADED;
    c.font = `600 40px ${sans}`;
    c.fillText(n.label, at, y);
    y += 100;
  }

  c.fillStyle = INK;
  c.font = `700 48px ${display}`;
  c.fillText('Focus Guild', left, H - pad - 28);
  c.fillStyle = FADED;
  c.font = `600 32px ${sans}`;
  c.textAlign = 'right';
  c.fillText(new URL(WEB_URL).host, W - left, H - pad - 28);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be drawn.'))), 'image/png'));
}

/** Opens the device's own share sheet with the picture, or saves it where there is none. */
export async function sharePicture(blob: Blob, week: string): Promise<'shared' | 'saved' | 'closed'> {
  const file = new File([blob], `focus-guild-week-${week}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      // Closing the share sheet is a choice, not a failure.
      if (e instanceof DOMException && e.name === 'AbortError') return 'closed';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
