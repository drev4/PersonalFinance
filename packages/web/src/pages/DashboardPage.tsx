import { endOfMonth, format, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { Receipt, Repeat, Tags } from 'lucide-react';
import type React from 'react';
import { Link } from 'react-router-dom';
import { MonthPlanCard } from '../components/dashboard/MonthPlanCard';
import { NotificationBell } from '../components/notifications/NotificationBell';
import { Button } from '../components/ui/button';
import { ListRow } from '../components/ui/list-row';
import { SectionCard } from '../components/ui/section-card';
import { Skeleton } from '../components/ui/skeleton';
import { TopBar } from '../components/ui/TopBar';
import { useAccounts } from '../hooks/useAccounts';
import { useMonthlyBudgetItems } from '../hooks/useBudgets';
import { useCategories } from '../hooks/useCategories';
import { useMonthPlan } from '../hooks/useMonthPlan';
import { useTransactions } from '../hooks/useTransactions';
import { capitalise, getDayLabel, toLocalDay } from '../lib/days';
import { formatMoney, getSignedAmount, getTransactionTypeLabel } from '../lib/formatters';
import { getIcon } from '../lib/icons';
import { useAuthStore } from '../stores/authStore';
import { useUiStore } from '../stores/uiStore';
import type { Transaction } from '../types/api';

const MAX_PENDING = 4;

function RowsSkeleton(): React.ReactElement {
  return (
    <div role="status" aria-label="Cargando movimientos">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex min-h-16 items-center gap-3.5">
          <Skeleton className="h-[42px] w-[42px] rounded-[14px]" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage(): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  const openAdd = useUiStore((s) => s.openAdd);
  const currency = user?.baseCurrency ?? 'EUR';
  const firstName = user?.name?.trim().split(/\s+/)[0];

  const now = new Date();
  const monthPlan = useMonthPlan();
  const { plan } = monthPlan;
  const latest = useTransactions({ page: 1, limit: 4 });
  const uncategorized = useTransactions({
    uncategorized: true,
    from: format(startOfMonth(now), 'yyyy-MM-dd'),
    to: `${format(endOfMonth(now), 'yyyy-MM-dd')}T23:59:59.999Z`,
    limit: 1,
  });
  const { data: categories = [] } = useCategories();
  const { data: accounts } = useAccounts();
  const tightBudgets = useMonthlyBudgetItems()
    .filter((item) => item.status !== 'ok')
    .sort((a, b) => b.percentageUsed - a.percentageUsed)
    .slice(0, 3);

  const hasFailed = monthPlan.isError || latest.isError;
  const uncategorizedCount = uncategorized.data?.meta.total ?? 0;
  const hasReview = tightBudgets.length > 0 || uncategorizedCount > 0;
  const pendingTotal = plan?.pending.reduce((sum, p) => sum + p.amount, 0) ?? 0;
  const hiddenPending = (plan?.pending.length ?? 0) - MAX_PENDING;

  const iconOf = (categoryId: string | undefined, fallback = Receipt): typeof Receipt =>
    getIcon(categories.find((c) => c._id === categoryId)?.icon, fallback);

  function describe(tx: Transaction): string {
    const detail =
      categories.find((c) => c._id === tx.categoryId)?.name ??
      (tx.type === 'expense'
        ? 'Sin categoría'
        : tx.type === 'income' && !tx.transferToAccountId
          ? accounts?.find((a) => a._id === tx.accountId)?.name
          : getTransactionTypeLabel(tx));
    return [getDayLabel(tx.date), detail].filter(Boolean).join(' · ');
  }

  return (
    <div className="animate-fade-in">
      <TopBar
        title={firstName ? `Hola, ${firstName}` : 'Hola'}
        subtitle={capitalise(format(now, "EEEE, d 'de' MMMM", { locale: es }))}
        extra={<NotificationBell />}
      />

      <div className="flex flex-col gap-3 px-4 pb-8 lg:gap-5 lg:px-11 lg:pb-11">
        {hasFailed && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 rounded-[14px] bg-danger-soft px-4 py-2 text-[15px] text-danger"
          >
            No se pudieron cargar todos los datos.
            <Button
              variant="link"
              size="inline"
              className="text-danger"
              onClick={() => {
                monthPlan.retry();
                if (latest.isError) void latest.refetch();
              }}
            >
              Reintentar
            </Button>
          </div>
        )}

        {accounts?.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-surface p-[18px] sm:px-6">
            <p className="text-[15px]">
              <strong className="block text-lg font-semibold">Prepara tu mes</strong>
              Tres preguntas y sabrás cuánto puedes gastar.
            </p>
            <Button asChild>
              <Link to="/welcome">Empezar</Link>
            </Button>
          </div>
        )}

        <MonthPlanCard plan={plan} isError={monthPlan.isError} currency={currency} />

        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-5">
          <SectionCard
            title="Últimos movimientos"
            action={{ label: 'Ver todos', to: '/transactions' }}
            className="max-lg:order-2"
          >
            {latest.data ? (
              latest.data.data.length > 0 ? (
                latest.data.data.map((tx) => (
                  <ListRow
                    key={tx._id}
                    icon={iconOf(tx.categoryId)}
                    name={tx.description}
                    meta={describe(tx)}
                    value={formatMoney(getSignedAmount(tx), tx.currency, { sign: true })}
                    tone={tx.type === 'income' && !tx.transferToAccountId ? 'income' : 'default'}
                  />
                ))
              ) : (
                <div className="py-4">
                  <p className="mb-4 text-[15px] text-ink-2">
                    Apunta tu primer gasto y lo verás aquí.
                  </p>
                  <Button variant="outline" onClick={() => openAdd()}>
                    Añadir gasto
                  </Button>
                </div>
              )
            ) : latest.isError ? (
              <p className="py-4 text-[15px] text-ink-2">No disponibles</p>
            ) : (
              <RowsSkeleton />
            )}
          </SectionCard>

          {/* `contents` lets the two cards take their place around the list on small screens */}
          <div className="contents lg:grid lg:gap-5">
            {hasReview && (
              <SectionCard title="Para revisar" className="max-lg:order-1">
                {tightBudgets.map((item) => (
                  <ListRow
                    key={item.categoryId}
                    icon={iconOf(item.categoryId)}
                    name={`${item.categoryName}, ${item.remaining < 0 ? 'por encima del límite' : 'casi al límite'}`}
                    meta={
                      item.remaining < 0
                        ? `Te has pasado ${formatMoney(-item.remaining, currency, { decimals: 'auto' })}`
                        : `Quedan ${formatMoney(item.remaining, currency, { decimals: 'auto' })} de ${formatMoney(item.budgeted, currency, { decimals: 'auto' })}`
                    }
                    value="Ajustar"
                    tone="action"
                    to="/budgets"
                  />
                ))}
                {uncategorizedCount > 0 && (
                  <ListRow
                    icon={Tags}
                    name={
                      uncategorizedCount === 1
                        ? '1 movimiento sin categoría'
                        : `${uncategorizedCount} movimientos sin categoría`
                    }
                    meta="De este mes"
                    value="Revisar"
                    tone="action"
                    to="/transactions?sinCategoria=1"
                  />
                )}
              </SectionCard>
            )}

            {plan && (
              <SectionCard
                title="Próximos pagos"
                total={
                  pendingTotal > 0
                    ? formatMoney(pendingTotal, currency, { decimals: 'auto' })
                    : undefined
                }
                className="max-lg:order-3"
              >
                {plan.pending.slice(0, MAX_PENDING).map(({ id, template, date, amount }) => (
                  <ListRow
                    key={id}
                    icon={iconOf(template.categoryId, Repeat)}
                    name={template.description}
                    meta={capitalise(format(toLocalDay(date), 'EEEE d', { locale: es }))}
                    value={formatMoney(amount, template.currency)}
                  />
                ))}
                {plan.pending.length === 0 && (
                  <p className="py-2 text-[15px] text-ink-2">
                    No te queda ningún pago fijo este mes.
                  </p>
                )}
                {hiddenPending > 0 && (
                  <ListRow
                    icon={Repeat}
                    name={hiddenPending === 1 ? 'Y 1 pago más' : `Y ${hiddenPending} pagos más`}
                    value="Ver todos"
                    tone="action"
                    to="/transactions/recurring"
                  />
                )}
              </SectionCard>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
