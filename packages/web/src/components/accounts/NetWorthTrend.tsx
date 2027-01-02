import { format, isSameMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import type React from 'react';
import { capitalise } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import type { TrendPoint } from '../../lib/netWorth';

interface NetWorthTrendProps {
  points: TrendPoint[];
  currency: string;
}

/** Line of the net worth, with its first and last figures. */
export function NetWorthTrend({ points, currency }: NetWorthTrendProps): React.ReactElement | null {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || points.length < 2) return null;

  const totals = points.map((p) => p.total);
  const min = Math.min(...totals);
  const range = Math.max(...totals) - min;
  const start = first.date.getTime();
  const span = last.date.getTime() - start;
  const x = (p: TrendPoint): number => ((p.date.getTime() - start) / span) * 100;
  // A net worth that does not change is a line halfway up
  const y = (p: TrendPoint): number => (range === 0 ? 50 : 100 - ((p.total - min) / range) * 100);

  const pattern = isSameMonth(first.date, last.date) ? "d 'de' MMMM" : 'MMMM';
  const label = (p: TrendPoint): string =>
    `${capitalise(format(p.date, pattern, { locale: es }))}, ${formatMoney(p.total, currency, {
      decimals: 'never',
    })}`;

  return (
    <div>
      <div
        role="img"
        aria-label={`Tu patrimonio. ${label(first)}. ${label(last)}.`}
        className="relative mx-1.5 my-3 h-[78px]"
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <path
            d={points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p)} ${y(p)}`).join(' ')}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span
          className="absolute right-0 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-full bg-accent"
          style={{ top: `${y(last)}%` }}
        />
      </div>
      <div className="flex justify-between gap-4 text-[13px] text-ink-2" aria-hidden="true">
        <span>{label(first)}</span>
        <span>{label(last)}</span>
      </div>
    </div>
  );
}
