import { ChevronLeft, Search } from 'lucide-react';
import type React from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { findLocation } from '../../lib/navigation';
import { cn } from '../../lib/utils';
import { useUiStore } from '../../stores/uiStore';
import { SectionTabs } from '../layout/SectionTabs';
import { UserAvatar } from '../layout/UserAvatar';

interface TopBarProps {
  /** Defaults to the name of the current section. */
  title?: string;
  subtitle?: string;
  /** Page this one hangs from, when it is not a tab */
  back?: { to: string; label: string };
  action?: ReactNode;
  /** When the page offers the action somewhere else on small screens */
  hideActionOnMobile?: boolean;
  /** Stays next to the title at every size, such as the notification bell */
  extra?: ReactNode;
}

const ROUND_BUTTON = 'grid h-11 w-11 place-items-center rounded-full bg-surface text-ink';

export function TopBar({
  title,
  subtitle,
  back,
  action,
  hideActionOnMobile = false,
  extra,
}: TopBarProps): React.ReactElement {
  const openPalette = useUiStore((s) => s.openPalette);
  const { section } = findLocation(useLocation().pathname);

  return (
    <div className="px-4 pb-5 pt-6 lg:px-11 lg:pt-8">
      {back && (
        <Link
          to={back.to}
          className="-ml-1 mb-1 inline-flex min-h-9 items-center gap-1 text-[15px] font-semibold text-accent hover:underline"
        >
          <ChevronLeft size={18} aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-semibold leading-[1.2] tracking-[-0.02em] [overflow-wrap:anywhere] lg:text-[30px]">
            {title ?? section?.label}
          </h1>
          {subtitle && <p className="text-[15px] text-ink-2">{subtitle}</p>}
        </div>
        {action && (
          <div
            className={cn(
              'flex max-w-full flex-wrap items-center gap-2.5',
              hideActionOnMobile ? 'max-sm:hidden' : 'max-sm:order-last max-sm:w-full',
            )}
          >
            {action}
          </div>
        )}
        {/* The sidebar has these on large screens */}
        <div className={cn('flex items-center gap-2.5', !extra && 'lg:hidden')}>
          {extra}
          <button
            type="button"
            onClick={openPalette}
            className={`${ROUND_BUTTON} lg:hidden`}
            aria-label="Buscar"
          >
            <Search size={20} aria-hidden="true" />
          </button>
          <Link to="/settings" aria-label="Ajustes" className="rounded-full lg:hidden">
            <UserAvatar className="h-11 w-11 text-[15px]" />
          </Link>
        </div>
      </div>
      <SectionTabs />
    </div>
  );
}
