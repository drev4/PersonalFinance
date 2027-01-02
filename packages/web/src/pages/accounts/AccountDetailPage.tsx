import { ArrowLeftRight, Receipt } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AccountFormDialog } from '../../components/accounts/AccountFormDialog';
import { AdjustBalanceDialog } from '../../components/accounts/AdjustBalanceDialog';
import { ASSET_TYPES } from '../../components/holdings/assetTypes';
import { PlanPage } from '../../components/plan/PlanPage';
import { Button } from '../../components/ui/button';
import { EmptyState } from '../../components/ui/empty-state';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import { Skeleton } from '../../components/ui/skeleton';
import { useAccount } from '../../hooks/useAccounts';
import { useCategories } from '../../hooks/useCategories';
import { useCurrencyConverter } from '../../hooks/useCurrency';
import { useHoldings } from '../../hooks/useHoldings';
import { useTransactions } from '../../hooks/useTransactions';
import { getApiErrorStatus } from '../../lib/apiError';
import { getDayLabel } from '../../lib/days';
import {
  formatMoney,
  getAccountTypeLabel,
  getSignedAmount,
  isLiabilityType,
} from '../../lib/formatters';
import { getIcon } from '../../lib/icons';
import { getHoldingName, hasPrice } from '../../lib/portfolio';
import { useUiStore } from '../../stores/uiStore';

const BACK = { to: '/accounts', label: 'Cuentas' };

export default function AccountDetailPage(): React.ReactElement {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const openAdd = useUiStore((s) => s.openAdd);
  const [dialog, setDialog] = useState<'edit' | 'adjust' | null>(null);

  const query = useAccount(id);
  const account = query.data;
  const latest = useTransactions({ accountId: id, limit: 20, page: 1 });
  const { data: categories = [] } = useCategories();
  const { data: allHoldings = [] } = useHoldings();
  const { toBase, baseCurrency } = useCurrencyConverter();

  if (query.isError && [400, 404].includes(getApiErrorStatus(query.error) ?? 0)) {
    return (
      <PlanPage title="Cuenta" back={BACK} isLoading={false} isError={false} onRetry={() => {}}>
        <EmptyState
          title="Cuenta no encontrada"
          description="La cuenta que buscas no existe o no tienes acceso."
          action={{ label: 'Volver a cuentas', onClick: () => navigate('/accounts') }}
        />
      </PlanPage>
    );
  }

  const holdings = allHoldings.filter((h) => h.accountId === id);
  const isForeign = account !== undefined && account.currency !== baseCurrency;
  const converted = isForeign ? toBase(account.currentBalance, account.currency) : null;
  const text = [
    account && isLiabilityType(account.type) ? 'es lo que debes' : 'es lo que tienes',
    converted !== null && `, unos ${formatMoney(converted, baseCurrency, { decimals: 'never' })}`,
    '.',
  ]
    .filter(Boolean)
    .join('');
  const facts = account
    ? [
        { label: 'Tipo', value: getAccountTypeLabel(account.type) },
        { label: 'Entidad', value: account.institution },
        { label: 'Divisa', value: account.currency },
        {
          label: 'Suma en tu patrimonio',
          value: account.includedInNetWorth && account.type !== 'other' ? 'Sí' : 'No',
        },
        { label: 'Notas', value: account.notes },
      ].filter((fact) => fact.value)
    : [];

  return (
    <PlanPage
      title={account?.name ?? 'Cuenta'}
      back={BACK}
      action={account?.isActive ? { label: 'Editar', onClick: () => setDialog('edit') } : undefined}
      headline={account && { value: formatMoney(account.currentBalance, account.currency), text }}
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={() => void query.refetch()}
    >
      <div className="grid items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <SectionCard
          title="Últimos movimientos"
          action={{ label: 'Ver todos', to: `/transactions?accountId=${id}` }}
          className="max-lg:order-1"
        >
          {latest.isPending ? (
            <div role="status" aria-label="Cargando movimientos" className="grid gap-3">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : latest.isError ? (
            <p className="py-2 text-[15px] text-ink-2">No se pudieron cargar.</p>
          ) : latest.data.data.length === 0 ? (
            <div className="py-2">
              <p className="mb-4 text-[15px] text-ink-2">Esta cuenta no tiene movimientos.</p>
              <Button variant="outline" onClick={() => openAdd()}>
                Añadir movimiento
              </Button>
            </div>
          ) : (
            latest.data.data.map((tx) => {
              const category = categories.find((c) => c._id === tx.categoryId);
              const isTransfer = tx.type === 'transfer' || Boolean(tx.transferToAccountId);
              return (
                <ListRow
                  key={tx._id}
                  icon={isTransfer ? ArrowLeftRight : getIcon(category?.icon, Receipt)}
                  name={tx.description}
                  meta={[getDayLabel(tx.date), category?.name].filter(Boolean).join(' · ')}
                  value={formatMoney(getSignedAmount(tx), tx.currency, { sign: true })}
                  tone={tx.type === 'income' && !isTransfer ? 'income' : 'default'}
                />
              );
            })
          )}
        </SectionCard>

        <div className="grid min-w-0 gap-3 sm:gap-5">
          {account && (
            <SectionCard title="Datos de la cuenta">
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-[15px]">
                {facts.map(({ label, value }) => (
                  <div key={label} className="contents">
                    <dt className="text-ink-2">{label}</dt>
                    <dd className="whitespace-pre-line text-right font-semibold [overflow-wrap:anywhere]">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {account.isActive ? (
                <Button variant="outline" className="mt-4" onClick={() => setDialog('adjust')}>
                  Ajustar saldo
                </Button>
              ) : (
                <p className="mt-4 text-[15px] text-ink-2">Esta cuenta está archivada.</p>
              )}
            </SectionCard>
          )}
          {holdings.length > 0 && (
            <SectionCard title="Inversiones" action={{ label: 'Ver todas', to: '/holdings' }}>
              {holdings.map((h) => (
                <ListRow
                  key={h._id}
                  icon={ASSET_TYPES[h.assetType].icon}
                  name={getHoldingName(h)}
                  meta={ASSET_TYPES[h.assetType].label}
                  value={hasPrice(h) ? formatMoney(h.currentValue, h.currency) : 'Sin precio'}
                />
              ))}
            </SectionCard>
          )}
        </div>
      </div>

      {account && (
        <>
          <AccountFormDialog
            account={account}
            open={dialog === 'edit'}
            onOpenChange={(open) => !open && setDialog(null)}
            onArchived={() => navigate('/accounts')}
          />
          <AdjustBalanceDialog
            account={account}
            open={dialog === 'adjust'}
            onOpenChange={(open) => !open && setDialog(null)}
          />
        </>
      )}
    </PlanPage>
  );
}
