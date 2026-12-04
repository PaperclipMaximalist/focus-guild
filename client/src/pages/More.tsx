/**
 * More: the pages that are not one of the phone's five tabs, as plain rows
 * with a line saying what each is for. Late quests carries its count.
 *
 * The same rows sit in the sidebar on a wide screen; this page is for the
 * phone, but works anywhere (the address is /more).
 */

import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { PAGES } from '../lib/names';
import { PageHeading } from '../components/PageHeading';
import { useLateCount } from '../components/lateCount';
import { MORE_ROWS, lateWords, rowLine } from '../components/navModel';
import { PAGE_ICONS } from '../components/pageIcons';

export default function More() {
  const late = useLateCount();

  return (
    <div className="page flex flex-col gap-5">
      <PageHeading page={PAGES.more} />

      <nav className="panel rows overflow-hidden" aria-label={PAGES.more.label}>
        {MORE_ROWS.map((key) => {
          const Icon = PAGE_ICONS[key];
          const count = key === 'late' ? lateWords(late) : '';
          return (
            <Link
              key={key}
              to={PAGES[key].path}
              className="flex min-h-14 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-(--color-surface2)"
            >
              <Icon size={18} aria-hidden className="shrink-0 text-(--color-muted)" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{PAGES[key].label}</span>
                {rowLine(key) && <span className="block text-[13px] leading-snug text-(--color-muted)">{rowLine(key)}</span>}
              </span>
              {count && (
                <span className="tnum shrink-0 text-[13px] font-semibold" style={{ color: 'var(--color-fire)' }}>
                  {count}
                </span>
              )}
              <ChevronRight size={16} aria-hidden className="shrink-0 text-(--color-muted)" />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
