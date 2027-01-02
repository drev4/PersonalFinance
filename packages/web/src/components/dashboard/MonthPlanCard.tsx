import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useState } from 'react';
import type React from 'react';
import { formatMoney } from '../../lib/formatters';
import type { MonthPlan } from '../../lib/monthPlan';
import { cn } from '../../lib/utils';
import { useUiStore } from '../../stores/uiStore';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';

interface MonthPlanCardProps {
  plan: MonthPlan | undefined;
  isError: boolean;
  currency: string;
}

function lastDayOfMonth(): string {
  const now = new Date();
  return format(new Date(now.getFullYear(), now.getMonth() + 1, 0), "d 'de' MMMM", { locale: es });
}

function getSummary(plan: MonthPlan, currency: string): string {
  if (plan.income === 0) return 'Todavía no hay ingresos este mes';
  if (plan.free < 0) return 'Gastos, pagos fijos y metas superan tus ingresos';
  const perDay = formatMoney(Math.floor(plan.free / plan.daysLeft / 100) * 100, currency, {
    decimals: 'never',
  });
  return plan.daysLeft === 1
    ? 'Hoy es el último día del mes'
    : `Unos ${perDay} al día hasta el ${lastDayOfMonth()}`;
}

/** The app's main figure: what can still be spent this month, and where the rest goes. */
export function MonthPlanCard({ plan, isError, currency }: MonthPlanCardProps): React.ReactElement {
  const [showParts, setShowParts] = useState(false);
  const openAdd = useUiStore((s) => s.openAdd);
  const money = (cents: number): string => formatMoney(cents, currency, { decimals: 'auto' });

  const isOver = !!plan && plan.income > 0 && plan.free < 0;
  const parts = plan
    ? [
        { label: 'Pagos fijos', value: plan.fixed, bar: 'bg-ink' },
        { label: 'Para tus metas', value: plan.goals, bar: 'bg-ink opacity-60' },
        { label: 'Ya gastado', value: plan.spent, bar: 'bg-ink opacity-35' },
        {
          label: `Libre, de ${money(plan.income)} de ingresos`,
          value: Math.max(0, plan.free),
          bar: 'bg-accent',
          isFree: true,
        },
      ].filter((part) => part.value > 0)
    : [];

  return (
    <section
      aria-labelledby="month-plan-title"
      className="rounded-card bg-accent-soft p-5 lg:px-8 lg:pb-7 lg:pt-[30px]"
    >
      <h2 id="month-plan-title" className="text-[15px] font-semibold lg:text-lg">
        {isOver ? 'Este mes te pasas' : 'Puedes gastar este mes'}
      </h2>

      {!plan ? (
        isError ? (
          <p className="mt-2 text-lg">No disponible</p>
        ) : (
          <div role="status" aria-label="Calculando tu mes">
            <Skeleton className="mb-6 mt-3 h-14 w-64 max-w-full" />
            <Skeleton className="h-[18px] w-full rounded-full" />
          </div>
        )
      ) : (
        <>
          <div className="mb-4 mt-1 flex flex-wrap items-baseline gap-x-[22px] lg:mb-6">
            <strong className="whitespace-nowrap font-display text-[clamp(40px,13vw,52px)] font-bold leading-[1.05] tracking-[-0.035em] lg:text-[64px]">
              {formatMoney(isOver ? -plan.free : Math.max(0, plan.free), currency)}
            </strong>
            <span className="text-[15px] lg:text-lg">{getSummary(plan, currency)}</span>
          </div>

          {plan.income === 0 && (
            <Button className="mb-4" onClick={() => openAdd('income')}>
              Añadir ingreso
            </Button>
          )}

          {parts.length > 0 && (
            <dl className="flex gap-[3px]">
              {/* Each label sits under its stretch of the bar, so the two always line up */}
              {parts.map((part, i) => (
                <div
                  key={part.label}
                  style={{ flexGrow: part.value }}
                  className={cn('basis-0 lg:min-w-max', part.isFree && 'text-accent')}
                >
                  <div
                    aria-hidden="true"
                    className={cn(
                      'h-3.5 rounded-[3px] lg:h-[18px]',
                      i === 0 && 'rounded-l-[9px]',
                      i === parts.length - 1 && 'rounded-r-[9px]',
                      part.bar,
                    )}
                  />
                  <dd className="mt-3 pr-4 text-[15px] font-bold leading-[1.45] tabular-nums max-lg:hidden">
                    {money(part.value)}
                  </dd>
                  <dt className="pr-4 text-[13px] leading-[1.45] max-lg:hidden">{part.label}</dt>
                </div>
              ))}
            </dl>
          )}

          <div className="lg:hidden">
            <div className="mt-1 flex items-center justify-between gap-4 text-[13px]">
              <span>De {money(plan.income)} de ingresos</span>
              <button
                type="button"
                aria-expanded={showParts}
                onClick={() => setShowParts((show) => !show)}
                className="min-h-11 font-bold text-accent"
              >
                {showParts ? 'Ocultar la cuenta' : 'Ver la cuenta'}
              </button>
            </div>
            {showParts && (
              <ul className="text-[15px]">
                {parts.map((part) => (
                  <li
                    key={part.label}
                    className={cn(
                      'flex justify-between gap-4 py-1.5',
                      part.isFree && 'font-semibold text-accent',
                    )}
                  >
                    <span>{part.isFree ? 'Libre' : part.label}</span>
                    <span className="font-semibold tabular-nums">{money(part.value)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
