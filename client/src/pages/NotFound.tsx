/**
 * Any address the app does not know (R3.15), e.g. /late for Late quests,
 * whose address is /rescue. Tock, worried, says so, and two ways back: Today
 * and Quests. With the mascot off, the same words without Tock.
 */

import { Link } from 'react-router-dom';
import { PAGES } from '../lib/names';
import { useMascotStore } from '../store/useMascotStore';
import { Tock } from '../components/mascot/Tock';
import { NONE_LIT } from '../components/mascot/worlds';

const NOT_FOUND_LINE = 'wrong address. this one i can’t deliver.';

export default function NotFound() {
  const mascotOn = useMascotStore((s) => s.enabled);
  return (
    <div className="page flex flex-col items-center gap-4 pt-6 text-center">
      {mascotOn && <Tock size={150} face="worried" pose="hero" worlds={NONE_LIT} />}
      <h1 className="page-title">Page not found</h1>
      <p className="max-w-xs text-[15px] text-(--color-muted)">
        {mascotOn ? <>Tock: “{NOT_FOUND_LINE}”</> : 'There is no page at this address.'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link to={PAGES.today.path} className="btn-primary min-h-11 px-5">
          {PAGES.today.label}
        </Link>
        <Link to={PAGES.quests.path} className="btn-quiet min-h-11 px-5">
          {PAGES.quests.label}
        </Link>
      </div>
    </div>
  );
}
