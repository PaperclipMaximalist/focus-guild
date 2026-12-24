/**
 * The names of things, in one place.
 *
 * Until December 2026 the navigation used journey words (Route, Mileage,
 * Stragglers, Fuel check). Testers walking a busy day could not tell what
 * they meant, and the owner called the site confusing to navigate. So a page
 * has one plain name, used for its tab, its title, the browser tab and every
 * link to it. The guild keeps its flavour in the copy and in the mascot's
 * voice, not in the labels a person steers by.
 *
 * To rename something, change it here: nothing else should spell a page's name.
 * Addresses (/feed, /stats, /rescue, /checkin) stay as they are, so old links
 * and the iPhone app keep working.
 */

export interface PageName {
  /** The address. */
  path: string;
  /** The one name: tab, title, links. */
  label: string;
  /** A few plain words under the title, saying what the page is for. Empty when the name says it. */
  sub: string;
}

export const PAGES = {
  today: { path: '/', label: 'Today', sub: '' },
  plan: { path: '/feed', label: 'Plan', sub: 'Your day, in order' },
  quests: { path: '/quests', label: 'Quests', sub: 'Everything you have to do' },
  progress: { path: '/stats', label: 'Progress', sub: 'What you have done, and your streak' },
  more: { path: '/more', label: 'More', sub: '' },
  late: { path: '/rescue', label: 'Late quests', sub: 'Past their deadline' },
  expeditions: { path: '/tracker', label: 'Expeditions', sub: 'Long projects, in stages' },
  journal: { path: '/chronicle', label: 'Journal', sub: 'Notes and what you logged' },
  journey: { path: '/journey', label: 'Journey', sub: 'Every quest you finish moves the train' },
  trophies: { path: '/trophies', label: 'Trophies', sub: 'What you have earned' },
  energy: { path: '/checkin', label: 'Energy check', sub: 'How much time and energy you have today' },
  settings: { path: '/settings', label: 'Settings', sub: '' },
  advanced: { path: '/advanced', label: 'Advanced', sub: 'Calendars, your AI, import and export' },
  connections: { path: '/connections', label: 'Connections', sub: '' },
  quickstart: { path: '/advanced/quickstart', label: 'Quickstart', sub: '' },
  ai: { path: '/advanced/ai', label: 'Your AI', sub: '' },
  records: { path: '/advanced/records', label: 'Records', sub: '' },
  importQuests: { path: '/quests/import', label: 'Import quests', sub: '' },
} as const satisfies Record<string, PageName>;

/**
 * Words used inside pages. One word per thing, everywhere.
 */
export const WORDS = {
  /** A quest that repeats. Was "round" and "daily" in places. */
  routine: 'Routine',
  routines: 'Routines',
  /** The day's ordered list of work. Was "route". */
  plan: 'plan',
  /** Make the plan again from what is true now. Was "Reroute". */
  replan: 'Re-plan',
  /** Make a first plan. Was "Plot a route" / "Build my schedule". */
  makePlan: 'Make my plan',
  /** When the plan was last made. Was "Route plotted". */
  plannedAt: 'Planned',
  /** One piece of work in the plan. Was "stop". */
  block: 'block',
  /** The block that is on now. Was "Boarding". */
  now: 'Now',
  next: 'Next',
  done: 'Done',
  missed: 'Missed',
  /** A fixed time the member is not free: a meeting, a class, a shift. */
  busy: 'Busy',
  /** Past its deadline. Was "straggler". */
  late: 'Late',
  /** Put off until tomorrow. */
  later: 'Later',
  /** Let the app choose a quest at random. Was "Dealer's choice". */
  pickOne: 'Pick one for me',
} as const;

/**
 * The kinds of work, one name each (N5.4): the one-line box's chip, the
 * editor, the quest sheet, the Plan's rows and Progress all read these.
 * Short enough for a Plan row.
 */
export const CATEGORY_LABEL: Record<'deep_work' | 'comms' | 'admin' | 'creative', string> = {
  deep_work: 'Deep work',
  comms: 'Messages',
  admin: 'Admin',
  creative: 'Creative',
};

/**
 * The energy check's words, level 1 to 5 (the same as its buttons). One copy:
 * the energy check, the Plan and Today all read these.
 */
export const ENERGY_WORDS = ['Fried', 'Low', 'Meh', 'Good', 'Peak'] as const;

/** "Low" for level 2; null for a level the check does not have (or none yet). */
export function energyWord(level: number | null | undefined): string | null {
  if (typeof level !== 'number' || !Number.isInteger(level)) return null;
  return ENERGY_WORDS[level - 1] ?? null;
}
