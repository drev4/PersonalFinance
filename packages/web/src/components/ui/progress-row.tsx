import type React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

const TONES = {
  accent: { text: '', bar: 'bg-accent' },
  warn: { text: 'text-warn', bar: 'bg-warn' },
  danger: { text: 'text-danger', bar: 'bg-danger' },
};

interface ProgressRowProps {
  name: React.ReactNode;
  value: string;
  /** Filled part of the bar, 0 to 100 */
  percent: number;
  meta?: string;
  tone?: keyof typeof TONES;
  to?: string;
  className?: string;
}

/** A name and its figure over a bar: budgets, goals, debts and spending by category. */
export function ProgressRow({
  name,
  value,
  percent,
  meta,
  tone = 'accent',
  to,
  className,
}: ProgressRowProps): React.ReactElement {
  const content = (
    <>
      <span className="flex justify-between gap-4 text-[15px] font-semibold">
        <span className={cn('min-w-0 [overflow-wrap:anywhere]', to && 'group-hover:underline')}>
          {name}
        </span>
        <span className={cn('whitespace-nowrap tabular-nums', TONES[tone].text)}>{value}</span>
      </span>
      <span className="my-2 block h-2.5 overflow-hidden rounded-pill bg-sunken" aria-hidden="true">
        <span
          className={cn('block h-full rounded-pill', TONES[tone].bar)}
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </span>
      {meta && <span className="block text-[13px] text-ink-2">{meta}</span>}
    </>
  );
  return to ? (
    <Link
      to={to}
      className={cn(
        'group block rounded-[10px] py-3 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent',
        className,
      )}
    >
      {content}
    </Link>
  ) : (
    <div className={cn('py-3', className)}>{content}</div>
  );
}
