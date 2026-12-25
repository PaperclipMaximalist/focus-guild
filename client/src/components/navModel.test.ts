import { describe, expect, it } from 'vitest';
import { PAGES } from '../lib/names';
import { GO_TO, MORE_ROWS, goToPage, PHONE_TABS, SIDEBAR_MAIN, SIDEBAR_MORE, isHere, lateWords, pageNameFor, rowLine, showsAddButton } from './navModel';

const labels = (keys: readonly (keyof typeof PAGES)[]) => keys.map((k) => PAGES[k].label);

describe('navModel', () => {
  it('the phone has five tabs: Today, Plan, Quests, Progress, More', () => {
    expect(labels(PHONE_TABS)).toEqual(['Today', 'Plan', 'Quests', 'Progress', 'More']);
  });

  it('More lists the rest, each with a line saying what it is for', () => {
    expect(labels(MORE_ROWS)).toEqual(['Late quests', 'Journey', 'Expeditions', 'Journal', 'Trophies', 'Energy check', 'Settings', 'Advanced']);
    for (const k of MORE_ROWS) expect(rowLine(k)).not.toBe('');
  });

  it('the sidebar shows every page, grouped as on the phone', () => {
    expect(labels(SIDEBAR_MAIN)).toEqual(['Today', 'Plan', 'Quests', 'Progress']);
    expect(labels(SIDEBAR_MORE)).toEqual(['Late quests', 'Journey', 'Expeditions', 'Journal', 'Trophies', 'Energy check', 'Settings', 'Advanced']);
  });

  it('every address in the navigation is unchanged', () => {
    expect([...PHONE_TABS, ...MORE_ROWS].map((k) => PAGES[k].path)).toEqual([
      '/', '/feed', '/quests', '/stats', '/more', '/rescue', '/journey', '/tracker', '/chronicle', '/trophies', '/checkin', '/settings', '/advanced',
    ]);
  });

  it('lights the tab of the page the member is on', () => {
    expect(isHere('today', '/', 'tabs')).toBe(true);
    expect(isHere('today', '/feed', 'tabs')).toBe(false);
    expect(isHere('plan', '/feed', 'tabs')).toBe(true);
    expect(isHere('quests', '/quests/import', 'tabs')).toBe(true);
    // Pages reached through More light the More tab on a phone...
    for (const p of ['/more', '/rescue', '/tracker', '/tracker/presets', '/chronicle', '/advanced/records', '/connections', '/settings']) {
      expect(isHere('more', p, 'tabs')).toBe(true);
    }
    expect(isHere('more', '/stats', 'tabs')).toBe(false);
    expect(isHere('more', '/', 'tabs')).toBe(false);
    // ...but the sidebar has its own row for each, so More is never "here" there.
    expect(isHere('more', '/rescue', 'sidebar')).toBe(false);
    expect(isHere('late', '/rescue', 'sidebar')).toBe(true);
  });

  it('the add button shows on every main page and nowhere else', () => {
    for (const p of ['/', '/feed', '/quests', '/stats', '/more', '/rescue', '/feed/']) expect(showsAddButton(p)).toBe(true);
    for (const p of ['/tracker', '/settings', '/chronicle', '/checkin', '/advanced', '/quests/import', '/trophies']) expect(showsAddButton(p)).toBe(false);
  });

  it('says the late count in words', () => {
    expect(lateWords(3)).toBe('3 late');
    expect(lateWords(1)).toBe('1 late');
    expect(lateWords(0)).toBe('');
  });

  it('names the browser tab from names.ts, with no journey words', () => {
    expect(pageNameFor('/')).toBe('Today');
    expect(pageNameFor('/feed')).toBe('Plan');
    expect(pageNameFor('/stats')).toBe('Progress');
    expect(pageNameFor('/rescue')).toBe('Late quests');
    expect(pageNameFor('/checkin')).toBe('Energy check');
    expect(pageNameFor('/trophies')).toBe('Trophies');
    expect(pageNameFor('/more')).toBe('More');
    expect(pageNameFor('/tracker/presets')).toBe('Expeditions');
    expect(pageNameFor('/advanced/records')).toBe('Records');
    expect(pageNameFor('/advanced/records/')).toBe('Records');
    expect(pageNameFor('/quests/import')).toBe('Import quests');
    expect(pageNameFor('/share')).toBe('Expeditions');
    expect(pageNameFor('/nowhere')).toBeNull();
  });

  it('every "go to" key leads to a different page', () => {
    const allKeys = GO_TO.flatMap((g) => [g.key, ...(g.also ?? [])]);
    expect(new Set(allKeys).size).toBe(allKeys.length);
    expect(new Set(GO_TO.map((g) => g.page)).size).toBe(GO_TO.length);
  });

  it('the "go to" letters follow the plain names, and the old letters still work', () => {
    expect(GO_TO.find((g) => g.key === 'p')?.page).toBe('plan');
    expect(goToPage('p')).toBe('plan');
    expect(goToPage('P')).toBe('plan');
    expect(goToPage('f')).toBe('plan');
    expect(goToPage('s')).toBe('progress');
    expect(goToPage('l')).toBe('late');
    expect(goToPage('r')).toBe('late');
    expect(goToPage('e')).toBe('expeditions');
    expect(goToPage('k')).toBe('expeditions');
    expect(goToPage(',')).toBe('settings');
    expect(goToPage('.')).toBe('settings');
    expect(goToPage('x')).toBeNull();
  });
});
