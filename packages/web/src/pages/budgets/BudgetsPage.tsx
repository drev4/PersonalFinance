import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Wallet } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { BudgetFormDialog } from '../../components/budgets/BudgetFormDialog';
import { BudgetWarningPanel } from '../../components/budgets/BudgetWarningPanel';
import { PlanPage } from '../../components/plan/PlanPage';
import { Button } from '../../components/ui/button';
import { Chip } from '../../components/ui/chip';
import { EmptyState } from '../../components/ui/empty-state';
import { ProgressRow } from '../../components/ui/progress-row';
import { SectionCard } from '../../components/ui/section-card';
import { useBudgetProgress, useBudgets } from '../../hooks/useBudgets';
import { getBudgetWarning, isRunningOut } from '../../lib/budget';
import { toLocalDay } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import { useAuthStore } from '../../stores/authStore';
import type { Budget, BudgetProgress } from '../../types/api';

type OpenForm = 'create' | 'edit' | 'add-category' | null;

function getHeadline(
  budget: Budget,
  progress: BudgetProgress,
  currency: string,
): { value: string; text: string } {
  const money = (cents: number): string => formatMoney(cents, currency, { decimals: 'auto' });
  const start = toLocalDay(progress.periodStart);
  const period = format(start, budget.period === 'monthly' ? 'MMMM' : 'yyyy', { locale: es });
  const total = `los ${money(progress.totalBudgeted)} de ${period}`;
  return progress.remaining < 0
    ? { value: money(-progress.remaining), text: `de más sobre ${total}` }
    : { value: money(progress.remaining), text: `quedan de ${total}` };
}

export default function BudgetsPage(): React.ReactElement {
  const currency = useAuthStore((s) => s.user?.baseCurrency) ?? 'EUR';
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState<OpenForm>(null);

  const budgets = useBudgets();
  const active = (budgets.data ?? []).filter((b) => b.isActive);
  const budget =
    active.find((b) => b._id === selectedId) ??
    active.find((b) => b.period === 'monthly') ??
    active[0];
  const progress = useBudgetProgress(budget?._id ?? '');

  const money = (cents: number): string => formatMoney(cents, currency);
  const items = [...(progress.data?.items ?? [])].sort(
    (a, b) => b.percentageUsed - a.percentageUsed,
  );
  const warning =
    budget && progress.data
      ? getBudgetWarning(
          budget,
          items,
          { start: progress.data.periodStart, end: progress.data.periodEnd },
          new Date(),
        )
      : null;

  return (
    <PlanPage
      action={
        budget
          ? { label: 'Editar presupuesto', onClick: () => setForm('edit') }
          : { label: 'Nuevo presupuesto', onClick: () => setForm('create') }
      }
      hideMobileAction={!!budget}
      headline={budget && progress.data && getHeadline(budget, progress.data, currency)}
      isLoading={budgets.isPending || (!!budget && progress.isPending)}
      isError={budgets.isError || progress.isError}
      onRetry={() => {
        if (budgets.isError) void budgets.refetch();
        if (progress.isError) void progress.refetch();
      }}
    >
      {!budget || !progress.data ? (
        <EmptyState
          icon={<Wallet className="h-8 w-8" aria-hidden="true" />}
          title="Todavía no tienes presupuesto"
          description="Pon un tope a cada categoría y verás cuánto te queda en cada una."
          action={{ label: 'Crear presupuesto', onClick: () => setForm('create') }}
        />
      ) : (
        <>
          {active.length > 1 && (
            <div role="group" aria-label="Presupuesto" className="mb-5 flex flex-wrap gap-2">
              {active.map((b) => (
                <Chip
                  key={b._id}
                  active={b._id === budget._id}
                  onClick={() => setSelectedId(b._id)}
                >
                  {b.name}
                </Chip>
              ))}
            </div>
          )}
          <div className="grid items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <SectionCard
                title="Categorías"
                action={{ label: 'Nueva categoría', onClick: () => setForm('add-category') }}
                mobileAction={{ label: 'Editar', onClick: () => setForm('edit') }}
              >
                {items.map((item) => (
                  <ProgressRow
                    key={item.categoryId}
                    to={`/transactions?categoria=${item.categoryId}&desde=${progress.data.periodStart.slice(0, 10)}&hasta=${progress.data.periodEnd.slice(0, 10)}`}
                    name={item.categoryName}
                    value={
                      item.remaining < 0
                        ? `Te pasas ${money(-item.remaining)}`
                        : `Quedan ${money(item.remaining)}`
                    }
                    percent={item.percentageUsed}
                    tone={item.remaining < 0 ? 'danger' : isRunningOut(item) ? 'warn' : 'accent'}
                    meta={`${formatMoney(item.spent, currency, { decimals: 'auto' })} de ${formatMoney(item.budgeted, currency, { decimals: 'auto' })}`}
                  />
                ))}
              </SectionCard>
              <Button
                variant="quiet"
                size="inline"
                className="mt-2"
                onClick={() => setForm('create')}
              >
                Crear otro presupuesto
              </Button>
            </div>
            {warning && (
              <BudgetWarningPanel
                key={`${budget._id}-${warning.item.categoryId}`}
                budget={budget}
                warning={warning}
                currency={currency}
              />
            )}
          </div>
        </>
      )}

      <BudgetFormDialog
        budget={form === 'create' ? undefined : budget}
        addCategory={form === 'add-category'}
        open={form !== null}
        onOpenChange={(isOpen) => !isOpen && setForm(null)}
      />
    </PlanPage>
  );
}
