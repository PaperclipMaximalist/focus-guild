/**
 * Advanced: the things you set up once and then leave alone.
 *
 * Nothing here is needed to use the Guild day to day, which is why it sits
 * under More (and at the foot of the sidebar), not among the tabs. A page
 * added here should be one row: an icon, its name from lib/names.ts, and what
 * it is for in a line.
 */

import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeft, Bot, ChevronRight, Plug, Rocket, ScrollText } from 'lucide-react';
import { PAGES } from '../lib/names';
import { PageHeading } from '../components/PageHeading';

const ROWS: Array<{ to: string; icon: LucideIcon; title: string; sub: string }> = [
  {
    to: PAGES.quickstart.path,
    icon: Rocket,
    title: PAGES.quickstart.label,
    sub: 'Connect Google Calendar, and add many quests at once',
  },
  {
    to: PAGES.ai.path,
    icon: Bot,
    title: PAGES.ai.label,
    sub: 'Use your own Claude, ChatGPT, Gemini or other AI account',
  },
  {
    to: PAGES.connections.path,
    icon: Plug,
    title: PAGES.connections.label,
    sub: 'Outlook and iCloud calendars, your plan in another calendar, and an inbox for other apps',
  },
  {
    to: PAGES.records.path,
    icon: ScrollText,
    title: PAGES.records.label,
    // Plain words for what the Records tabs hold (N4.11).
    sub: 'What the app noted as you went, notes about you for your AI, and a way to ask it about all of it',
  },
];

export default function Advanced() {
  return (
    <div className="page flex flex-col gap-5">
      <PageHeading
        page={PAGES.advanced}
        before={
          // On a phone this page is reached from More; the sidebar is the way back on a wide screen.
          <Link to={PAGES.more.path} className="back-link mb-3 inline-flex items-center gap-1.5 text-[13px] text-(--color-muted) hover:text-(--color-text) lg:hidden">
            <ArrowLeft size={14} aria-hidden /> {PAGES.more.label}
          </Link>
        }
      />

      <nav className="panel rows overflow-hidden" aria-label={PAGES.advanced.label}>
        {ROWS.map((row) => (
          <Link key={row.to} to={row.to} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-(--color-surface2)">
            <row.icon size={18} aria-hidden className="shrink-0 text-(--color-muted)" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">{row.title}</span>
              <span className="block text-[13px] leading-snug text-(--color-muted)">{row.sub}</span>
            </span>
            <ChevronRight size={16} aria-hidden className="shrink-0 text-(--color-muted)" />
          </Link>
        ))}
      </nav>
    </div>
  );
}
