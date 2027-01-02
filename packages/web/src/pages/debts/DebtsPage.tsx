import { format, max } from 'date-fns';
import { es } from 'date-fns/locale';
import { CheckCircle2, TrendingDown } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { DebtFormDialog } from '../../components/debts/DebtFormDialog';
import { DebtPaymentDialog } from '../../components/debts/DebtPaymentDialog';
import { ExtraPaymentPanel } from '../../components/debts/ExtraPaymentPanel';
import { PlanPage } from '../../components/plan/PlanPage';
import { ScheduleDialog } from '../../components/simulators/ScheduleDialog';
import { Button } from '../../components/ui/button';
import { EmptyState } from '../../components/ui/empty-state';
import { ListRow } from '../../components/ui/list-row';
import { ProgressRow } from '../../components/ui/progress-row';
import { SectionCard } from '../../components/ui/section-card';
import { useAccounts } from '../../hooks/useAccounts';
import { useDebts } from '../../hooks/useDebts';
import { toLocalDay } from '../../lib/days';
import { getPayoff, sortByInterest, type Payoff } from '../../lib/debts';
import { formatMoney } from '../../lib/formatters';
import { useAuthStore } from '../../stores/authStore';
import type { Debt } from '../../types/api';

interface DebtSectionProps {
  debt: Debt;
  payoff: Payoff | null;
  onSchedule: () => void;
  onPay: () => void;
  onEdit: () => void;
}

function DebtSection({
  debt,
  payoff,
  onSchedule,
  onPay,
  onEdit,
}: DebtSectionProps): React.ReactElement {
  const money = (cents: number): string => formatMoney(cents, debt.currency, { decimals: 'auto' });
  const paid = Math.max(0, debt.originalAmount - debt.currentBalance);
  const percent = (paid / debt.originalAmount) * 100;
  const facts = [
    { label: 'Cuota', value: `${money(debt.minimumPayment)} al mes` },
    {
      label: 'Interés',
      value:
        debt.interestRate > 0
          ? `${debt.interestRate.toLocaleString('es-ES')} % anual`
          : 'Sin intereses',
    },
    {
      label: 'Próximo pago',
      value: debt.nextPaymentDate
        ? format(toLocalDay(debt.nextPaymentDate), "d 'de' MMMM", { locale: es })
        : 'Sin fecha',
    },
  ];

  return (
    <SectionCard
      title={debt.name}
      action={payoff ? { label: 'Ver cuotas', onClick: onSchedule } : undefined}
    >
      <ProgressRow
        name={`${money(paid)} pagados`}
        value={`Faltan ${money(debt.currentBalance)}`}
        percent={percent}
        meta={`${Math.floor(percent)} % de ${money(debt.originalAmount)}`}
      />
      <dl className="my-3 grid grid-cols-2 gap-4 text-[15px] sm:grid-cols-3">
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-[13px] text-ink-2">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {!payoff && (
        <p className="mb-3 rounded-[14px] bg-warn-soft px-4 py-3 text-[15px]">
          {debt.minimumPayment > 0
            ? 'La cuota no cubre los intereses: la deuda crece cada mes.'
            : 'Pon una cuota para saber cuándo terminas.'}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-2">
        <Button variant="outline" onClick={onPay} aria-label={`Registrar pago de ${debt.name}`}>
          Registrar pago
        </Button>
        <Button variant="quiet" onClick={onEdit} aria-label={`Editar ${debt.name}`}>
          Editar
        </Button>
      </div>
    </SectionCard>
  );
}

type OpenDialog = { type: 'create' } | { type: 'edit' | 'pay' | 'schedule'; debt: Debt } | null;

export default function DebtsPage(): React.ReactElement {
  const currency = useAuthStore((s) => s.user?.baseCurrency) ?? 'EUR';
  const debts = useDebts();
  const accounts = useAccounts();
  const [dialog, setDialog] = useState<OpenDialog>(null);

  const now = new Date();
  const all = debts.data ?? [];
  const active = sortByInterest(all.filter((d) => d.isActive && !d.isPaidOff));
  const settled = all.filter((d) => d.isPaidOff);
  // A card can be registered as an account, as a debt or as both: count it once
  const cards = active.some((d) => d.type === 'credit_card')
    ? []
    : (accounts.data ?? []).filter(
        (a) =>
          a.type === 'credit_card' &&
          a.isActive &&
          a.currentBalance > 0 &&
          !active.some((d) => d.linkedAccountId === a._id),
      );

  const payoffs = new Map(active.map((d) => [d._id, getPayoff(d, now)]));
  const ends = [...payoffs.values()].flatMap((p) => (p ? [p.end] : []));
  const owed = [
    ...active.map((d) => ({ currency: d.currency, amount: d.currentBalance })),
    ...cards.map((a) => ({ currency: a.currency, amount: a.currentBalance })),
  ];
  const total = owed.filter((o) => o.currency === currency).reduce((sum, o) => sum + o.amount, 0);
  const isMixed = owed.some((o) => o.currency !== currency);
  const canEnd = ends.length > 0 && ends.length === active.length;

  const summary = [
    isMixed ? `por pagar en ${currency}, sin contar otras monedas.` : 'por pagar.',
    canEnd && `Terminas en ${format(max(ends), "MMMM 'de' yyyy", { locale: es })}.`,
  ]
    .filter(Boolean)
    .join(' ');
  const close = (): void => setDialog(null);
  const schedule = dialog?.type === 'schedule' ? payoffs.get(dialog.debt._id) : undefined;

  return (
    <PlanPage
      action={{ label: 'Nueva deuda', onClick: () => setDialog({ type: 'create' }) }}
      headline={
        owed.length > 0
          ? { value: formatMoney(total, currency, { decimals: 'auto' }), text: summary }
          : undefined
      }
      isLoading={debts.isPending || accounts.isPending}
      isError={debts.isError || accounts.isError}
      onRetry={() => {
        if (debts.isError) void debts.refetch();
        if (accounts.isError) void accounts.refetch();
      }}
    >
      <div className="grid items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {owed.length === 0 && (
          <EmptyState
            className="lg:col-span-2"
            icon={<TrendingDown className="h-8 w-8" aria-hidden="true" />}
            title={settled.length > 0 ? 'No debes nada' : 'No tienes deudas apuntadas'}
            description="Apunta un préstamo o una hipoteca y verás cuándo terminas de pagarlo."
            action={{ label: 'Nueva deuda', onClick: () => setDialog({ type: 'create' }) }}
          />
        )}
        {/* Small screens: debts, what if, cards and the paid ones, in one column */}
        {owed.length > 0 && (
          <div className="grid min-w-0 gap-5 max-lg:contents">
            {active.map((debt) => (
              <DebtSection
                key={debt._id}
                debt={debt}
                payoff={payoffs.get(debt._id) ?? null}
                onSchedule={() => setDialog({ type: 'schedule', debt })}
                onPay={() => setDialog({ type: 'pay', debt })}
                onEdit={() => setDialog({ type: 'edit', debt })}
              />
            ))}
            {cards.map((card) => (
              <SectionCard
                key={card._id}
                className="max-lg:order-1"
                title={card.name}
                action={{ label: 'Ver movimientos', to: `/transactions?accountId=${card._id}` }}
              >
                <p className="font-display text-2xl font-bold tabular-nums">
                  {formatMoney(card.currentBalance, card.currency)}
                </p>
                <p className="text-[15px] text-ink-2">Lo que debes ahora en la tarjeta</p>
              </SectionCard>
            ))}
          </div>
        )}
        <div className="grid min-w-0 gap-5 max-lg:contents">
          <ExtraPaymentPanel debts={active} />
          {settled.length > 0 && (
            <SectionCard title="Ya pagadas" className="max-lg:order-2">
              {settled.map((debt) => (
                <ListRow
                  key={debt._id}
                  icon={CheckCircle2}
                  name={debt.name}
                  value={formatMoney(debt.originalAmount, debt.currency, { decimals: 'auto' })}
                  muted
                  onClick={() => setDialog({ type: 'edit', debt })}
                />
              ))}
            </SectionCard>
          )}
        </div>
      </div>

      <DebtFormDialog open={dialog?.type === 'create'} onOpenChange={(open) => !open && close()} />
      {dialog?.type === 'edit' && (
        <DebtFormDialog debt={dialog.debt} open onOpenChange={(open) => !open && close()} />
      )}
      {dialog?.type === 'pay' && <DebtPaymentDialog debt={dialog.debt} onClose={close} />}
      {dialog?.type === 'schedule' && schedule && (
        <ScheduleDialog
          title={`Cuotas de ${dialog.debt.name}`}
          schedule={schedule.rows}
          currency={dialog.debt.currency}
          onClose={close}
        />
      )}
    </PlanPage>
  );
}
