import { differenceInCalendarDays, endOfMonth, format, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarClock, Receipt, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import type { RecurringTransaction } from '../../api/recurring.api';
import { PlanPage } from '../../components/plan/PlanPage';
import { PaymentCalendar } from '../../components/recurring/PaymentCalendar';
import { getFrequencyLabel, PaymentFormDialog } from '../../components/recurring/PaymentFormDialog';
import { EmptyState } from '../../components/ui/empty-state';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import { useAccounts } from '../../hooks/useAccounts';
import { useCategories } from '../../hooks/useCategories';
import { useRecurring } from '../../hooks/useRecurring';
import { useTransactions } from '../../hooks/useTransactions';
import { capitalise, getDayLabel, toLocalDay } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import { getIcon } from '../../lib/icons';
import { getMonthPayments } from '../../lib/monthPlan';
import { useAuthStore } from '../../stores/authStore';

/** "Lunes 18" */
function weekdayOf(iso: string): string {
  return capitalise(format(toLocalDay(iso), 'EEEE d', { locale: es }));
}

function daysUntil(iso: string, now: Date): string {
  const days = differenceInCalendarDays(toLocalDay(iso), now);
  if (days < 0) return 'sin cobrar todavía';
  if (days === 0) return 'hoy';
  return days === 1 ? 'mañana' : `en ${days} días`;
}

export default function RecurringPage(): React.ReactElement {
  const currency = useAuthStore((s) => s.user?.baseCurrency) ?? 'EUR';
  const now = new Date();
  const recurring = useRecurring();
  const accounts = useAccounts();
  const { data: categories = [] } = useCategories();
  const month = useTransactions({
    type: 'expense',
    from: format(startOfMonth(now), 'yyyy-MM-dd'),
    to: `${format(endOfMonth(now), 'yyyy-MM-dd')}T23:59:59.999Z`,
    limit: 200,
  });
  const queries = [recurring, accounts, month];
  const [form, setForm] = useState<RecurringTransaction | 'new' | null>(null);

  const templates = recurring.data ?? [];
  const transactions = month.data?.data ?? [];
  const { pending, paid } = getMonthPayments(format(now, 'yyyy-MM'), templates, transactions);
  const toPay = pending.reduce((sum, p) => sum + p.amount, 0);
  const alreadyPaid = paid.reduce((sum, p) => sum + p.transaction.amount, 0);

  const thisMonth = new Set([...pending, ...paid].map((p) => p.template._id));
  const byNextDate = [...templates].sort((a, b) =>
    a.recurring.nextDate.localeCompare(b.recurring.nextDate),
  );
  const later = byNextDate.filter((t) => t.type === 'expense' && !thisMonth.has(t._id));
  const income = byNextDate.filter((t) => t.type === 'income');

  const money = (cents: number): string => formatMoney(cents, currency, { decimals: 'auto' });
  const iconOf = (t: RecurringTransaction): LucideIcon =>
    getIcon(categories.find((c) => c._id === t.categoryId)?.icon, Receipt);
  const detailOf = (t: RecurringTransaction): string =>
    [
      getFrequencyLabel(t.recurring.frequency, t.recurring.interval),
      accounts.data?.find((a) => a._id === t.accountId)?.name,
    ]
      .filter(Boolean)
      .join(' · ');
  /** The date goes under the amount, or under the name on small screens */
  const metaOf = (t: RecurringTransaction, mobile: string): React.ReactNode => (
    <>
      <span className="sm:hidden">{mobile}</span>
      <span className="max-sm:hidden">{detailOf(t)}</span>
    </>
  );
  const nextOf = (t: RecurringTransaction): string => {
    const { nextDate, endDate } = t.recurring;
    return endDate && endDate.slice(0, 10) < nextDate.slice(0, 10)
      ? 'Terminado'
      : getDayLabel(nextDate);
  };
  const templateRow = (t: RecurringTransaction): React.ReactElement => (
    <ListRow
      key={t._id}
      icon={iconOf(t)}
      name={t.description}
      meta={metaOf(t, nextOf(t))}
      value={formatMoney(t.amount, t.currency)}
      side={nextOf(t)}
      tone={t.type === 'income' ? 'income' : 'default'}
      onClick={() => setForm(t)}
    />
  );

  return (
    <PlanPage
      action={{ label: 'Nuevo pago fijo', onClick: () => setForm('new') }}
      headline={
        templates.some((t) => t.type === 'expense')
          ? {
              value: money(toPay),
              text: `por pagar en ${format(now, 'MMMM', { locale: es })}.${
                alreadyPaid > 0
                  ? ` Ya has pagado ${money(alreadyPaid)} de ${money(alreadyPaid + toPay)}.`
                  : ''
              }`,
            }
          : undefined
      }
      isLoading={queries.some((q) => q.isPending)}
      isError={queries.some((q) => q.isError)}
      onRetry={() => queries.forEach((q) => q.isError && void q.refetch())}
    >
      {templates.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-8 w-8" aria-hidden="true" />}
          title="Todavía no tienes pagos fijos"
          description="Apunta el alquiler, la luz o tus suscripciones y se apuntarán solos cada mes."
          action={{ label: 'Nuevo pago fijo', onClick: () => setForm('new') }}
        />
      ) : (
        <div className="grid items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-3 sm:gap-5">
            {thisMonth.size > 0 && (
              <SectionCard title="Este mes">
                {pending.map(({ id, template, date }) => (
                  <ListRow
                    key={id}
                    icon={iconOf(template)}
                    name={template.description}
                    meta={metaOf(template, `${weekdayOf(date)}, ${daysUntil(date, now)}`)}
                    value={formatMoney(template.amount, template.currency)}
                    side={weekdayOf(date)}
                    onClick={() => setForm(template)}
                  />
                ))}
                {pending.length === 0 && (
                  <p className="py-2 text-[15px] text-ink-2">No queda nada por pagar.</p>
                )}
                {paid.length > 0 && (
                  <>
                    <h3 className="mt-3 border-t border-line pb-1 pt-4 text-[15px] font-semibold">
                      Ya pagados
                    </h3>
                    {paid.map(({ transaction, template }) => (
                      <ListRow
                        key={transaction._id}
                        icon={iconOf(template)}
                        name={template.description}
                        meta={metaOf(template, weekdayOf(transaction.date))}
                        value={formatMoney(transaction.amount, transaction.currency)}
                        side={weekdayOf(transaction.date)}
                        muted
                        onClick={() => setForm(template)}
                      />
                    ))}
                  </>
                )}
              </SectionCard>
            )}
            {later.length > 0 && (
              <SectionCard title="Más adelante">{later.map(templateRow)}</SectionCard>
            )}
            {income.length > 0 && (
              <SectionCard title="Ingresos fijos">{income.map(templateRow)}</SectionCard>
            )}
          </div>
          <PaymentCalendar recurring={templates} transactions={transactions} />
        </div>
      )}

      {form && (
        <PaymentFormDialog
          payment={form === 'new' ? undefined : form}
          accounts={(accounts.data ?? []).filter((a) => a.isActive)}
          onClose={() => setForm(null)}
        />
      )}
    </PlanPage>
  );
}
