import { useState } from 'react';
import type React from 'react';
import { useUpdateBudget } from '../../hooks/useBudgets';
import { amountToCents, cleanAmount } from '../../lib/amountInput';
import { getApiErrorMessage } from '../../lib/apiError';
import { moveBudget, type BudgetWarning } from '../../lib/budget';
import { formatMoney } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import type { Budget } from '../../types/api';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

interface BudgetWarningPanelProps {
  budget: Budget;
  warning: BudgetWarning;
  currency: string;
}

/** The category that is running out and, when another one has room, a transfer between them. */
export function BudgetWarningPanel({
  budget,
  warning,
  currency,
}: BudgetWarningPanelProps): React.ReactElement {
  const { item, isExceeded, daysLeft, transfer } = warning;
  const [typed, setTyped] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const update = useUpdateBudget();

  const money = (cents: number): string => formatMoney(cents, currency, { decimals: 'auto' });
  const amount = typed === null ? (transfer?.suggested ?? 0) : amountToCents(typed);
  const isValid = !!transfer && amount > 0 && amount <= transfer.max;
  const days = daysLeft === 1 ? 'hoy' : `${daysLeft} días`;
  const periodName = budget.period === 'monthly' ? 'mes' : 'año';
  const state = isExceeded
    ? `Te has pasado ${money(-item.remaining)} y quedan ${daysLeft === 1 ? 'horas' : days}.`
    : `Quedan ${money(item.remaining)} para ${days}.`;

  return (
    <section
      aria-labelledby="budget-warning"
      className="rounded-card bg-warn-soft p-4 text-ink max-lg:order-first sm:p-6"
    >
      {/* Small screens start with the short version */}
      <div className={cn('flex items-center justify-between gap-4 lg:hidden', isOpen && 'hidden')}>
        <p className="text-[15px] leading-[1.4]">
          <b className="font-semibold">
            {item.categoryName} {isExceeded ? 'se ha pasado.' : 'va justo.'}
          </b>
          <br />
          {transfer
            ? `Puedes pasar ${money(transfer.suggested)} de ${transfer.from.categoryName}.`
            : state}
        </p>
        {transfer && (
          <Button variant="outline" onClick={() => setIsOpen(true)}>
            Ver cambio
          </Button>
        )}
      </div>

      <div className={cn(!isOpen && 'max-lg:hidden')}>
        <h2 id="budget-warning" className="text-lg font-semibold leading-[1.3]">
          {isExceeded
            ? `Te has pasado en ${item.categoryName}`
            : `${item.categoryName} no llega a fin de ${periodName}`}
        </h2>
        <p className="mt-2 text-[15px] leading-normal">
          {state}{' '}
          {transfer
            ? `En ${transfer.from.categoryName} te sobra: puedes pasar una parte sin gastar más en total.`
            : 'Ninguna otra categoría tiene margen para ayudar.'}
        </p>

        {transfer && (
          <>
            <dl className="my-[18px] grid gap-3 rounded-[14px] bg-surface p-4 text-[15px]">
              {[
                { entry: transfer.from, next: transfer.from.remaining - amount },
                { entry: item, next: item.remaining + amount },
              ].map(({ entry, next }) => (
                <div key={entry.categoryId} className="flex flex-wrap justify-between gap-x-4">
                  <dt>{entry.categoryName}</dt>
                  <dd className="tabular-nums">
                    {money(entry.remaining)} <span aria-label="pasa a">→</span>{' '}
                    <b className="font-semibold">{money(next)}</b>
                  </dd>
                </div>
              ))}
            </dl>
            {typed !== null && (
              <div className="mb-4">
                <label htmlFor="transfer-amount" className="mb-1.5 block text-[15px] font-semibold">
                  Cuánto quieres pasar
                </label>
                <Input
                  id="transfer-amount"
                  inputMode="decimal"
                  autoFocus
                  value={typed}
                  onChange={(e) => setTyped(cleanAmount(e.target.value))}
                  aria-invalid={amount > transfer.max}
                  aria-describedby="transfer-max"
                />
                <p
                  id="transfer-max"
                  className={cn('mt-1.5 text-[13px]', amount > transfer.max && 'text-danger')}
                >
                  Como mucho, {money(transfer.max)}
                </p>
              </div>
            )}
            {update.isError && (
              <p role="alert" className="mb-3 text-[15px] font-semibold text-danger">
                {getApiErrorMessage(update.error)}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Button
                disabled={!isValid || update.isPending}
                onClick={() =>
                  update.mutate(
                    {
                      id: budget._id,
                      data: {
                        items: moveBudget(
                          budget.items,
                          transfer.from.categoryId,
                          item.categoryId,
                          amount,
                        ),
                      },
                    },
                    { onSuccess: () => (setTyped(null), setIsOpen(false)) },
                  )
                }
              >
                {update.isPending ? 'Guardando…' : `Pasar ${money(amount)}`}
              </Button>
              {typed === null && (
                <Button variant="quiet" size="inline" onClick={() => setTyped('')}>
                  Elegir otro importe
                </Button>
              )}
            </div>
            <p className="mt-3 text-[13px] leading-normal">
              El reparto nuevo se queda también para los {periodName === 'mes' ? 'meses' : 'años'}{' '}
              siguientes.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
