import type React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

interface SectionCardProps {
  title: string;
  /** Link next to the title */
  action?: { label: string; to: string };
  /** Sum next to the title */
  total?: string;
  className?: string;
  children: React.ReactNode;
}

/** White container with a title and, optionally, one link or one total. */
export function SectionCard({
  title,
  action,
  total,
  className,
  children,
}: SectionCardProps): React.ReactElement {
  return (
    <section
      className={cn(
        'min-w-0 rounded-card bg-surface p-[18px] text-ink sm:px-6 sm:py-[22px]',
        className,
      )}
    >
      <header className="mb-2.5 flex min-h-7 items-center justify-between gap-4">
        <h2 className="text-lg font-semibold leading-[1.3]">{title}</h2>
        {action && (
          <Link
            to={action.to}
            className="whitespace-nowrap text-[15px] font-semibold text-accent hover:underline"
          >
            {action.label}
          </Link>
        )}
        {total && <span className="text-lg font-semibold tabular-nums">{total}</span>}
      </header>
      {children}
    </section>
  );
}
