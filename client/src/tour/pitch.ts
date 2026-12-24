/**
 * What the opening screens say about time, without React: the numbers with
 * where each comes from, and the sum behind "what does it cost you".
 *
 * Every number here is a published finding, worded no wider than the source
 * puts it. To change one, change its source with it. The reasoning behind the
 * screens is in docs/FIRST_OPEN_TOUR.md.
 */

export interface TimeFact {
  id: 'screens' | 'switching' | 'interrupted' | 'putoff';
  /** The number at `k`, 0 to 1 through its count up. At 1 it is the finding. */
  at: (k: number) => string;
  line: string;
  source: { label: string; url: string };
}

export const TIME_FACTS: readonly TimeFact[] = [
  {
    id: 'screens',
    at: (k) => {
      const minutes = Math.round(495 * k);
      return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
    },
    line: 'A typical teen’s day on screens, just for fun.',
    source: {
      label: 'Common Sense Media, 2026 census (median, ages 13 to 17)',
      url: 'https://about.commonsensemedia.org/research/reports/2026-common-sense-media-census-tech-and-media-use-tweens-and-teens',
    },
  },
  {
    id: 'switching',
    at: (k) => `${Math.round(47 * k)} sec`,
    line: 'How long people stay on one screen before switching, on average.',
    source: {
      label: 'Gloria Mark, University of California, Irvine',
      url: 'https://www.universityofcalifornia.edu/news/cant-pay-attention-youre-not-alone',
    },
  },
  {
    id: 'interrupted',
    at: (k) => `${Math.round(25 * k)} min`,
    line: 'About how long an interrupted task waits before you’re back on it.',
    source: {
      label: 'Gloria Mark, University of California, Irvine',
      url: 'https://www.universityofcalifornia.edu/news/cant-pay-attention-youre-not-alone',
    },
  },
  {
    id: 'putoff',
    at: (k) => `${Math.round(33 * k)}%+`,
    line: 'Over a third of a student’s day goes to putting things off, by their own count.',
    source: {
      label: 'Pychyl and others, 2000, in Steel’s 2007 review',
      url: 'https://www.gwern.net/docs/www/dspace.ucalgary.ca/d0e2e3ffb1b3a53dd76867a247dd2c7a641dc9a6.pdf',
    },
  },
];

const DAYS = 365;
/** Hours awake in a day, after eight of sleep. */
const AWAKE_HOURS = 16;
/** What the cost screen offers to win back: small enough to believe. */
export const WIN_BACK_MIN = 30;

/** Minutes a day, every day for a year, as whole waking days. */
export function wakingDays(minutesADay: number): number {
  return Math.round((minutesADay * DAYS) / 60 / AWAKE_HOURS);
}

/** "February 15": the date the first `days` days of a year run to. */
export function runsTo(days: number): string {
  // Any year without a leap day will do; only the month and day are shown.
  return new Date(2027, 0, Math.max(1, days)).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

/** "1h 30m", for the slider. */
export function spanText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
