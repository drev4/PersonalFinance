import type { LucideIcon } from 'lucide-react';
import type React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

interface ListRowProps {
  icon: LucideIcon;
  name: string;
  meta?: React.ReactNode;
  /** For messages that must not be cut */
  fullMeta?: boolean;
  /** Amount, or the verb of the row's action when `tone` is "action". */
  value?: string;
  /** Under the amount, such as the date it is due; small screens say it in `meta` */
  side?: string;
  /** Shorter `side` for small screens, which otherwise do not show it */
  mobileSide?: string;
  tone?: 'default' | 'income' | 'action';
  /** For what is already done */
  muted?: boolean;
  to?: string;
  /** With `to`, what else happens on the way there */
  onClick?: () => void;
  /** Highlights the row whose detail is open */
  selected?: boolean;
}

/** A movement, payment or task: icon, name, detail and something on the right. */
export function ListRow({
  icon: Icon,
  name,
  meta,
  fullMeta = false,
  value,
  side,
  mobileSide,
  tone = 'default',
  muted = false,
  to,
  onClick,
  selected = false,
}: ListRowProps): React.ReactElement {
  const content = (
    <>
      <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-sunken">
        <Icon size={20} strokeWidth={1.75} className="opacity-80" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span
          className={cn(
            'line-clamp-2 text-[15px] font-semibold leading-[1.3] [overflow-wrap:anywhere]',
            muted && 'font-medium text-ink-2',
            (to || onClick) && 'group-hover:underline',
          )}
        >
          {name}
        </span>
        {meta && (
          <span
            className={cn(
              'text-[13px] leading-[1.35] text-ink-2 [overflow-wrap:anywhere]',
              !fullMeta && 'line-clamp-2',
            )}
          >
            {meta}
          </span>
        )}
      </span>
      {value && (
        <span
          className={cn(
            'flex shrink-0 flex-col items-end gap-[3px] whitespace-nowrap text-[15px] font-semibold tabular-nums',
            tone !== 'default' && 'text-accent',
            muted && 'font-medium text-ink-2',
          )}
        >
          {value}
          {side && <span className="text-[13px] font-normal text-ink-2 max-sm:hidden">{side}</span>}
          {mobileSide && (
            <span className="text-[13px] font-normal text-ink-2 sm:hidden">{mobileSide}</span>
          )}
        </span>
      )}
    </>
  );

  const className = 'flex w-full min-h-16 items-center gap-3.5 py-2 text-left text-ink';
  const interactive = cn(
    className,
    'group rounded-[14px] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent',
  );
  if (to) {
    return (
      <Link to={to} onClick={onClick} className={interactive}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-current={selected || undefined}
        className={cn(interactive, selected && '-mx-3 w-[calc(100%+1.5rem)] bg-accent-soft px-3')}
      >
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}
