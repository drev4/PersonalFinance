import { useEffect, useRef } from 'react';
import type React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { findLocation } from '../../lib/navigation';
import { cn } from '../../lib/utils';

/** Tabs of the current section; nothing in sections with a single page. */
export function SectionTabs(): React.ReactElement | null {
  const { pathname } = useLocation();
  const { section, tab: current } = findLocation(pathname);
  const navRef = useRef<HTMLElement>(null);

  // On small screens the current tab can start out of view
  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && link) nav.scrollLeft = link.offsetLeft - nav.offsetLeft - 24;
  }, [current]);

  if (!section || section.tabs.length < 2) return null;

  return (
    <nav
      ref={navRef}
      aria-label={section.label}
      className="mt-2 flex gap-5 overflow-x-auto border-b border-line text-[13.5px] sm:gap-[26px] sm:text-[15px]"
    >
      {section.tabs.map((tab) => {
        const isCurrent = tab === current;
        return (
          <Link
            key={tab.to}
            to={tab.to}
            aria-current={isCurrent ? 'page' : undefined}
            className={cn(
              'flex min-h-[46px] items-center whitespace-nowrap border-b-[3px] leading-none',
              'focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-4 focus-visible:outline-accent',
              isCurrent
                ? 'border-accent font-semibold text-accent'
                : 'border-transparent font-medium text-ink-2 hover:text-ink',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
