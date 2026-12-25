/**
 * One icon per page, shared by the phone tabs, the sidebar, the More page and
 * the command palette, so a page looks the same wherever it is listed.
 */

import type { LucideIcon } from 'lucide-react';
import {
  BatteryMedium,
  Bot,
  CalendarDays,
  ChartColumn,
  Ellipsis,
  House,
  LifeBuoy,
  ListChecks,
  ListPlus,
  MapIcon,
  NotebookPen,
  Plug,
  Rocket,
  ScrollText,
  SettingsIcon,
  SlidersHorizontal,
  TrainFront,
  Trophy,
} from 'lucide-react';
import type { PageKey } from './navModel';

export const PAGE_ICONS: Record<PageKey, LucideIcon> = {
  today: House,
  plan: CalendarDays,
  quests: ListChecks,
  progress: ChartColumn,
  more: Ellipsis,
  late: LifeBuoy,
  expeditions: MapIcon,
  journal: NotebookPen,
  journey: TrainFront,
  trophies: Trophy,
  energy: BatteryMedium,
  settings: SettingsIcon,
  advanced: SlidersHorizontal,
  connections: Plug,
  quickstart: Rocket,
  ai: Bot,
  records: ScrollText,
  importQuests: ListPlus,
};
