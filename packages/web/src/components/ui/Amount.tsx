import type React from 'react';
import { cn } from '../../lib/utils';

interface AmountProps {
  /** In cents; shown as a dash until it is known. */
  value: number | undefined;
  size?: number;
  /** Also mark positive amounts with a plus sign. */
  sign?: boolean;
  color?: string;
  className?: string;
}

export function Amount({
  value,
  size = 32,
  sign = false,
  color,
  className,
}: AmountProps): React.ReactElement {
  const cents = Math.abs(value ?? 0);
  const int =
    value === undefined
      ? '—'
      : Math.trunc(cents / 100).toLocaleString('es-ES', { useGrouping: true });
  const dec = String(cents % 100).padStart(2, '0');
  const prefix = (value ?? 0) < 0 ? '−' : sign && (value ?? 0) > 0 ? '+' : '';

  return (
    <span
      className={cn(
        'tabular-nums inline-flex items-baseline leading-none tracking-tight',
        className,
      )}
      style={{
        fontSize: size,
        fontWeight: 600,
        letterSpacing: '-0.02em',
        color: color ?? 'var(--text)',
      }}
    >
      <span>
        {prefix}
        {int}
      </span>
      {value !== undefined && (
        <span style={{ fontSize: size * 0.42, opacity: 0.55, marginLeft: 2 }}>,{dec} €</span>
      )}
    </span>
  );
}
