import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Archive, Wallet } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { Link } from 'react-router-dom';
import { AccountFormDialog } from '../../components/accounts/AccountFormDialog';
import { ACCOUNT_ICONS, DEBT_ICONS } from '../../components/accounts/accountIcons';
import { NetWorthTrend } from '../../components/accounts/NetWorthTrend';
import { PlanPage } from '../../components/plan/PlanPage';
import { EmptyState } from '../../components/ui/empty-state';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import { useAccounts, useNetWorth } from '../../hooks/useAccounts';
import { useCurrencyConverter } from '../../hooks/useCurrency';
import { useNetWorthHistory } from '../../hooks/useDashboard';
import { useDebts } from '../../hooks/useDebts';
import { useGoals } from '../../hooks/useGoals';
import { useHoldings } from '../../hooks/useHoldings';
import { getDayLabel, toLocalDay } from '../../lib/days';
import { getPayoff } from '../../lib/debts';
import { formatMoney } from '../../lib/formatters';
import { getNetWorthRows, getSince, getTrend, type NetWorthRow } from '../../lib/netWorth';
import { describeGain, hasPrice } from '../../lib/portfolio';
import type { Account, Debt, Goal } from '../../types/api';

/** "Actualizada hoy", "Actualizado el 10 de enero" */
function describeUpdate(account: Account): string {
  const day = getDayLabel(format(new Date(account.updatedAt), 'yyyy-MM-dd')).toLowerCase();
  const verb = account.type === 'cash' ? 'Actualizado' : 'Actualizada';
  return `${verb} ${/^\d/.test(day) ? 'el ' : ''}${day}`;
}

function describeDebt(debt: Debt, now: Date): string {
  if (debt.type === 'credit_card' && debt.nextPaymentDate) {
    return `Se paga el ${format(toLocalDay(debt.nextPaymentDate), "d 'de' MMMM", { locale: es })}`;
  }
  const payoff = getPayoff(debt, now);
  return payoff
    ? `Terminas en ${format(payoff.end, "MMMM 'de' yyyy", { locale: es })}`
    : 'Sin fecha de fin';
}

interface RowProps {
  row: NetWorthRow;
  goals: Goal[];
  baseCurrency: string;
}

function Row({ row, goals, baseCurrency }: RowProps): React.ReactElement {
  const value = formatMoney(row.amount, row.currency);
  const converted =
    row.currency !== baseCurrency && row.base !== null
      ? `Unos ${formatMoney(row.base, baseCurrency, { decimals: 'never' })} · `
      : '';

  if (row.kind === 'orphans') {
    return (
      <ListRow
        icon={Archive}
        name="Inversiones de cuentas archivadas"
        meta="Siguen contando en tu patrimonio"
        value={value}
        to="/holdings"
      />
    );
  }
  if (row.kind === 'debt') {
    return (
      <ListRow
        icon={DEBT_ICONS[row.debt.type]}
        name={row.debt.name}
        meta={converted + describeDebt(row.debt, new Date())}
        value={value}
        to="/debts"
      />
    );
  }

  const { account, holdings, isCounted } = row;
  const reserved = goals
    .filter((g) => g.isActive && !g.isCompleted && g.linkedAccountId === account._id)
    .reduce((sum, g) => sum + g.currentAmount, 0);
  const positions = `${holdings.length} ${holdings.length === 1 ? 'posición' : 'posiciones'}`;
  const gain = holdings.every((h) => hasPrice(h) && h.currency === account.currency)
    ? describeGain(
        holdings.reduce((sum, h) => sum + h.pnl, 0),
        account.currency,
      )
    : positions;

  let meta: React.ReactNode = describeUpdate(account);
  if (!isCounted) {
    meta =
      holdings.length > 0
        ? 'De esta cuenta solo cuentan las inversiones'
        : 'No cuenta en tu patrimonio';
  } else if (holdings.length > 0) {
    meta = (
      <>
        <span className="max-sm:hidden">{positions}</span>
        <span className="sm:hidden">{gain}</span>
      </>
    );
  } else if (reserved > 0) {
    meta = `${formatMoney(reserved, baseCurrency, { decimals: 'never' })} reservados para metas`;
  }

  return (
    <ListRow
      icon={ACCOUNT_ICONS[account.type]}
      name={account.name}
      meta={
        <>
          {converted}
          {meta}
        </>
      }
      value={value}
      muted={!isCounted}
      to={`/accounts/${account._id}`}
    />
  );
}

export default function AccountsPage(): React.ReactElement {
  const accounts = useAccounts();
  const netWorth = useNetWorth();
  const debts = useDebts();
  const holdings = useHoldings();
  const goals = useGoals();
  const history = useNetWorthHistory('6m');
  const { toBase, baseCurrency, isLoading: isLoadingRates } = useCurrencyConverter();
  const [isCreating, setIsCreating] = useState(false);

  const now = new Date();
  const { total = 0, assets = 0, liabilities = 0 } = netWorth.data ?? {};
  const currency = netWorth.data?.currency ?? baseCurrency;
  const rows = getNetWorthRows(
    accounts.data ?? [],
    holdings.data ?? [],
    debts.data ?? [],
    baseCurrency,
    toBase,
  );
  const isEmpty = rows.assets.length + rows.liabilities.length === 0;

  const trend = getTrend(history.data ?? [], total, now);
  const first = trend[0];
  const change = first ? Math.round((total - first.total) / 100) * 100 : 0;
  const comparison =
    first &&
    (change === 0
      ? `Lo mismo que ${getSince(first.date, now)}.`
      : `${formatMoney(Math.abs(change), currency, { decimals: 'never' })} ${
          change > 0 ? 'más' : 'menos'
        } que ${getSince(first.date, now)}.`);

  const needed = [accounts, netWorth, debts, holdings];
  const create = { label: 'Nueva cuenta', onClick: () => setIsCreating(true) };
  const renderRows = (list: NetWorthRow[]): React.ReactElement[] =>
    list.map((row) => (
      <Row key={row.id} row={row} goals={goals.data ?? []} baseCurrency={baseCurrency} />
    ));

  return (
    <PlanPage
      action={create}
      headline={
        isEmpty
          ? undefined
          : {
              value: formatMoney(total, currency),
              text: (
                <>
                  <span className={comparison && 'max-sm:hidden'}>
                    es lo que tienes menos lo que debes.
                  </span>{' '}
                  {comparison}
                </>
              ),
              aside: first && <NetWorthTrend points={trend} currency={currency} />,
            }
      }
      isLoading={isLoadingRates || needed.some((query) => query.isPending)}
      isError={needed.some((query) => query.isError)}
      onRetry={() => needed.filter((query) => query.isError).forEach((q) => void q.refetch())}
    >
      {isEmpty ? (
        <EmptyState
          icon={<Wallet className="h-8 w-8" aria-hidden="true" />}
          title="No tienes cuentas todavía"
          description="Añade tu banco, tu efectivo o tus ahorros y verás cuánto tienes en total."
          action={create}
        />
      ) : (
        <div className="grid items-start gap-3 sm:gap-5 lg:grid-cols-2">
          <SectionCard title="Lo que tienes" total={formatMoney(assets, currency)}>
            {rows.assets.length > 0 ? (
              renderRows(rows.assets)
            ) : (
              <p className="py-2 text-[15px] text-ink-2">Aún no has añadido ninguna cuenta.</p>
            )}
          </SectionCard>
          <SectionCard title="Lo que debes" total={formatMoney(liabilities, currency)}>
            {rows.liabilities.length > 0 ? (
              renderRows(rows.liabilities)
            ) : (
              <p className="py-2 text-[15px] text-ink-2">
                Nada apuntado. Si tienes un préstamo o una hipoteca,{' '}
                <Link to="/debts" className="font-semibold text-accent hover:underline">
                  añádelo en Deudas
                </Link>
                .
              </p>
            )}
          </SectionCard>
        </div>
      )}

      <AccountFormDialog open={isCreating} onOpenChange={setIsCreating} />
    </PlanPage>
  );
}
