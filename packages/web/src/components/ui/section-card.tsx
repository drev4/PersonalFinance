import type React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

type CardAction = { label: string; to: string } | { label: string; onClick: () => void };

interface SectionCardProps {
  title: string;
  /** Link or button next to the title */
  action?: CardAction;
  /** Takes the place of `action` on small screens */
  mobileAction?: CardAction;
  /** Sum next to the title */
  total?: string;
  className?: string;
  children: React.ReactNode;
}

function ActionLink({
  action,
  className,
}: {
  action: CardAction;
  className?: string;
}): React.ReactElement {
  const classes = cn(
    'whitespace-nowrap text-[15px] font-semibold text-accent hover:underline',
    className,
  );
  return 'to' in action ? (
    <Link to={action.to} className={classes}>
      {action.label}
    </Link>
  ) : (
    <button type="button" onClick={action.onClick} className={classes}>
      {action.label}
    </button>
  );
}

/** White container with a title and, optionally, one action or one total. */
export function SectionCard({
  title,
  action,
  mobileAction,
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
        {action && <ActionLink action={action} className={mobileAction && 'max-sm:hidden'} />}
        {mobileAction && <ActionLink action={mobileAction} className="sm:hidden" />}
        {total && <span className="text-lg font-semibold tabular-nums">{total}</span>}
      </header>
      {children}
    </section>
  );
}
