import type React from 'react';
import { useAccounts } from '../../hooks/useAccounts';
import { usePerformance } from '../../hooks/useHoldings';
import { getDayLabel } from '../../lib/days';
import { describeGain, formatSignedPercent } from '../../lib/portfolio';
import { SectionCard } from '../ui/section-card';

/** What the accounts with imported movements have won since the first one. */
export function PerformanceCard(): React.ReactElement | null {
  const { data: accounts = [] } = useAccounts();
  const { data: performance = [] } = usePerformance();
  if (performance.length === 0) return null;

  return (
    <SectionCard title="Rentabilidad">
      <ul className="grid gap-3 text-[15px]">
        {performance.map(({ accountId, currency, since, gain, annualReturn, unpriced }) => (
          <li key={accountId}>
            <p className="flex justify-between gap-4 font-semibold">
              <span className="min-w-0 truncate">
                {accounts.find((a) => a._id === accountId)?.name ?? 'Cuenta archivada'}
              </span>
              {annualReturn !== null && (
                <span className="whitespace-nowrap tabular-nums">
                  {formatSignedPercent(annualReturn)} al año
                </span>
              )}
            </p>
            <p className="text-ink-2">
              {describeGain(gain, currency)} desde el {getDayLabel(since).toLowerCase()}
              {unpriced > 0 && `, sin contar ${unpriced} sin precio`}
            </p>
          </li>
        ))}
      </ul>
      <p className="pt-3 text-[13px] text-ink-2">
        Con dividendos, comisiones y lo que ya vendiste, al último precio conocido.
      </p>
    </SectionCard>
  );
}
