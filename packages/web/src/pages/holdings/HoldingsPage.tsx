import { format } from 'date-fns';
import { TrendingUp } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { AllocationCard } from '../../components/holdings/AllocationCard';
import { ASSET_TYPES } from '../../components/holdings/assetTypes';
import { DataSourcesCard } from '../../components/holdings/DataSourcesCard';
import { HoldingDetailDialog } from '../../components/holdings/HoldingDetailDialog';
import HoldingFormDialog from '../../components/holdings/HoldingFormDialog';
import { IncomeDialog } from '../../components/holdings/IncomeDialog';
import { PerformanceCard } from '../../components/holdings/PerformanceCard';
import PriceAlertDialog from '../../components/holdings/PriceAlertDialog';
import { PlanPage } from '../../components/plan/PlanPage';
import { Chip } from '../../components/ui/chip';
import { EmptyState } from '../../components/ui/empty-state';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import { useCurrencyConverter } from '../../hooks/useCurrency';
import { useHoldings, usePortfolioSummary } from '../../hooks/useHoldings';
import { getDayLabel } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import {
  describeGain,
  formatGain,
  formatPercent,
  getHoldingName,
  getPortfolio,
  hasPrice,
  type Portfolio,
} from '../../lib/portfolio';
import type { AssetType, HoldingWithValue } from '../../types/api';

/** From this many on, a filter by type helps more than it gets in the way */
const MIN_TO_FILTER = 6;

function Headline({
  portfolio,
  currency,
}: {
  portfolio: Portfolio;
  currency: string;
}): React.ReactElement {
  const { cost, gain, gainPercent, unpriced, unconverted } = portfolio;
  const put = `Pusiste ${formatMoney(cost, currency, { decimals: 'auto' })}`;
  const amount = (
    <b className={gain > 0 ? 'font-semibold text-accent' : 'font-semibold'}>
      {formatGain(gain, currency)} ({formatPercent(gainPercent)})
    </b>
  );
  const verb = gain > 0 ? 'ganas' : 'pierdes';
  const left = [
    unpriced > 0 && `${unpriced} sin precio`,
    unconverted > 0 && `${unconverted} en otras monedas`,
  ].filter(Boolean);
  return (
    <>
      <span className="max-sm:hidden">valen hoy. </span>
      {gain === 0 ? (
        `${put}: ni ganas ni pierdes.`
      ) : (
        <>
          <span className="max-sm:hidden">
            {put}, así que {verb}{' '}
          </span>
          <span className="sm:hidden">
            {put}. {gain > 0 ? 'Ganas' : 'Pierdes'}{' '}
          </span>
          {amount}.
        </>
      )}
      {left.length > 0 && ` Sin contar ${left.join(' ni ')}.`}
    </>
  );
}

/** "hoy a las 9:30", from the holding whose price is the oldest */
function getPricesDate(holdings: HoldingWithValue[]): string | null {
  const oldest = holdings
    .flatMap((h) => (hasPrice(h) && h.priceUpdatedAt ? [h.priceUpdatedAt] : []))
    .sort()[0];
  if (!oldest) return null;
  const date = new Date(oldest);
  const day = getDayLabel(format(date, 'yyyy-MM-dd')).toLowerCase();
  return `${/^\d/.test(day) ? 'el ' : ''}${day} a las ${format(date, 'H:mm')}`;
}

type OpenDialog =
  | { type: 'create' | 'income' }
  | { type: 'detail' | 'edit' | 'alerts' | 'holding-income'; id: string }
  | null;

export default function HoldingsPage(): React.ReactElement {
  const query = useHoldings();
  const summary = usePortfolioSummary();
  const { toBase, baseCurrency, isLoading: isLoadingRates } = useCurrencyConverter();
  const [filter, setFilter] = useState<AssetType | null>(null);
  const [dialog, setDialog] = useState<OpenDialog>(null);

  const holdings = [...(query.data ?? [])].sort(
    (a, b) =>
      (toBase(b.currentValue, b.currency) ?? b.currentValue) -
      (toBase(a.currentValue, a.currency) ?? a.currentValue),
  );
  const portfolio = getPortfolio(holdings, toBase);
  const types = (Object.keys(ASSET_TYPES) as AssetType[]).filter((type) =>
    holdings.some((h) => h.assetType === type),
  );
  const canFilter = holdings.length >= MIN_TO_FILTER && types.length > 1;
  // The last holding of the filtered type may be gone
  const current = canFilter && filter && types.includes(filter) ? filter : null;
  const shown = current ? holdings.filter((h) => h.assetType === current) : holdings;
  const pricesDate = getPricesDate(holdings);

  const create = (): void => setDialog({ type: 'create' });
  const close = (): void => setDialog(null);
  const selected = dialog && 'id' in dialog ? holdings.find((h) => h._id === dialog.id) : undefined;
  const selectedValue =
    selected && hasPrice(selected) ? toBase(selected.currentValue, selected.currency) : null;

  return (
    <PlanPage
      action={{ label: 'Añadir inversión', onClick: create }}
      hideMobileAction
      headline={
        holdings.length > 0
          ? {
              value: formatMoney(portfolio.value, baseCurrency, { decimals: 'auto' }),
              text: <Headline portfolio={portfolio} currency={baseCurrency} />,
            }
          : undefined
      }
      isLoading={query.isPending || isLoadingRates}
      isError={query.isError}
      onRetry={() => void query.refetch()}
    >
      <div className="grid items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {holdings.length > 0 ? (
          <SectionCard title="Tus inversiones" mobileAction={{ label: 'Añadir', onClick: create }}>
            {canFilter && (
              <div role="group" aria-label="Filtrar por tipo" className="mb-2 flex flex-wrap gap-2">
                <Chip active={!current} onClick={() => setFilter(null)}>
                  Todas
                </Chip>
                {types.map((type) => (
                  <Chip key={type} active={type === current} onClick={() => setFilter(type)}>
                    {ASSET_TYPES[type].group}
                  </Chip>
                ))}
              </div>
            )}
            {shown.map((holding) => {
              const gain = describeGain(holding.pnl, holding.currency);
              const quantity = Number(holding.quantity).toLocaleString('es-ES', {
                maximumFractionDigits: 8,
              });
              const isPriced = hasPrice(holding);
              return (
                <ListRow
                  key={holding._id}
                  icon={ASSET_TYPES[holding.assetType].icon}
                  name={getHoldingName(holding)}
                  meta={`${ASSET_TYPES[holding.assetType].label} · ${quantity}${
                    isPriced ? ` a ${formatMoney(holding.currentPrice ?? 0, holding.currency)}` : ''
                  }`}
                  value={
                    isPriced ? formatMoney(holding.currentValue, holding.currency) : 'Sin precio'
                  }
                  side={
                    isPriced
                      ? holding.pnl === 0
                        ? gain
                        : `${gain} (${formatPercent(holding.pnlPercentage)})`
                      : undefined
                  }
                  mobileSide={isPriced ? gain : undefined}
                  onClick={() => setDialog({ type: 'detail', id: holding._id })}
                />
              );
            })}
            {pricesDate && (
              <p className="pt-3 text-[13px] text-ink-2">Precios actualizados {pricesDate}</p>
            )}
          </SectionCard>
        ) : (
          <EmptyState
            icon={<TrendingUp className="h-8 w-8" aria-hidden="true" />}
            title="No tienes inversiones todavía"
            description="Añade tus fondos, acciones o criptomonedas, o tráelos desde tu bróker."
            action={{ label: 'Añadir inversión', onClick: create }}
          />
        )}

        <div className="grid min-w-0 gap-3 sm:gap-5">
          {portfolio.byType.length > 0 && <AllocationCard parts={portfolio.byType} />}
          {holdings.length > 0 && (
            <SectionCard
              title="Dividendos y staking"
              action={{ label: 'Apuntar', onClick: () => setDialog({ type: 'income' }) }}
            >
              <p className="text-[15px]">
                {summary.isPending ? (
                  'Cargando…'
                ) : summary.isError ? (
                  'No disponibles'
                ) : (
                  <>
                    <b className="font-semibold tabular-nums">
                      {formatMoney(summary.data.totalDividendsYtd, baseCurrency)}
                    </b>{' '}
                    cobrados este año
                  </>
                )}
              </p>
            </SectionCard>
          )}
          <PerformanceCard />
          <DataSourcesCard />
        </div>
      </div>

      <HoldingFormDialog
        open={dialog?.type === 'create' || (dialog?.type === 'edit' && selected !== undefined)}
        editing={dialog?.type === 'edit' ? selected : null}
        onOpenChange={(open) => !open && close()}
      />
      {dialog?.type === 'income' && <IncomeDialog holdings={holdings} onClose={close} />}
      {selected && dialog?.type === 'detail' && (
        <HoldingDetailDialog
          holding={selected}
          share={
            selectedValue !== null && portfolio.value > 0
              ? (selectedValue / portfolio.value) * 100
              : undefined
          }
          onEdit={() => setDialog({ type: 'edit', id: selected._id })}
          onAlerts={() => setDialog({ type: 'alerts', id: selected._id })}
          onIncome={() => setDialog({ type: 'holding-income', id: selected._id })}
          onClose={close}
        />
      )}
      {selected && dialog?.type === 'alerts' && (
        <PriceAlertDialog holding={selected} open onOpenChange={(open) => !open && close()} />
      )}
      {selected && dialog?.type === 'holding-income' && (
        <IncomeDialog holdings={holdings} holding={selected} onClose={close} />
      )}
    </PlanPage>
  );
}
