import type { LucideIcon } from 'lucide-react';
import type React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

interface ListRowProps {
  icon: LucideIcon;
  name: string;
  meta?: React.ReactNode;
  /** Amount, or the verb of the row's action when `tone` is "action". */
  value?: string;
  tone?: 'default' | 'income' | 'action';
  to?: string;
  onClick?: () => void;
  /** Highlights the row whose detail is open */
  selected?: boolean;
}

/** A movement, payment or task: icon, name, detail and something on the right. */
export function ListRow({
  icon: Icon,
  name,
  meta,
  value,
  tone = 'default',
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
            (to || onClick) && 'group-hover:underline',
          )}
        >
          {name}
        </span>
        {meta && <span className="line-clamp-2 text-[13px] leading-[1.35] text-ink-2">{meta}</span>}
      </span>
      {value && (
        <span
          className={cn(
            'shrink-0 whitespace-nowrap text-[15px] font-semibold tabular-nums',
            tone !== 'default' && 'text-accent',
          )}
        >
          {value}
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
      <Link to={to} className={interactive}>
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
