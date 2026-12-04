/**
 * A page's title and, under it, its plain "sub" line from lib/names.ts, in
 * the app's page-title style. So a page's heading says the same name as its
 * tab, its browser tab and every link to it.
 */

import type { ReactNode } from 'react';
import type { PageName } from '../lib/names';

interface Props {
  page: PageName;
  /** Shown above the title (a back link). */
  before?: ReactNode;
  className?: string;
}

export function PageHeading({ page, before, className }: Props) {
  return (
    <header className={className}>
      {before}
      <h1 className="page-title">{page.label}</h1>
      {page.sub && <p className="mt-1.5 text-sm text-(--color-muted)">{page.sub}</p>}
    </header>
  );
}
