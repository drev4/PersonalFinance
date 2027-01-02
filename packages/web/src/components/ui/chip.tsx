import * as React from 'react';
import { cn } from '../../lib/utils';

interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

/** One-tap option: filters, suggested categories, accounts and dates. */
export const Chip = React.forwardRef<HTMLButtonElement, ChipProps>(
  ({ active = false, className, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex min-h-11 items-center whitespace-nowrap rounded-pill border px-4 text-[15px] leading-none transition-colors hover:border-accent',
        'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-accent',
        active
          ? 'border-accent bg-accent-soft font-semibold text-accent'
          : 'border-line bg-surface font-medium text-ink',
        className,
      )}
      {...props}
    />
  ),
);
Chip.displayName = 'Chip';
