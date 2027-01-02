import { format } from 'date-fns';
import { useState } from 'react';
import type React from 'react';
import { useAccounts } from '../../hooks/useAccounts';
import { useHoldingIncome, useHoldingOperations } from '../../hooks/useHoldings';
import { getDayLabel } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import {
  describeGain,
  formatPercent,
  formatSignedPercent,
  getHoldingName,
  hasPrice,
} from '../../lib/portfolio';
import type { HoldingWithValue, OperationType } from '../../types/api';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { ASSET_TYPES } from './assetTypes';

const SOURCES: Record<HoldingWithValue['source'], string> = {
  manual: 'Añadida a mano',
  binance: 'Binance',
  csv_import: 'Archivo de tu bróker',
};
const MAX_INCOME = 5;
const MAX_OPERATIONS = 10;
const TRADES: Partial<Record<OperationType, string>> = {
  buy: 'Compra',
  sell: 'Venta',
  adjustment: 'Ajuste del bróker',
};

interface HoldingDetailDialogProps {
  holding: HoldingWithValue;
  /** Part of the portfolio; undefined when it could not be added to it */
  share?: number;
  onEdit: () => void;
  onAlerts: () => void;
  onIncome: () => void;
  onClose: () => void;
}

/** Everything about a holding that its row does not say, and what can be done with it. */
export function HoldingDetailDialog({
  holding,
  share,
  onEdit,
  onAlerts,
  onIncome,
  onClose,
}: HoldingDetailDialogProps): React.ReactElement {
  const { data: accounts = [] } = useAccounts();
  const [showsAll, setShowsAll] = useState(false);
  const { data: income } = useHoldingIncome(holding._id);
  const { data: history } = useHoldingOperations(holding._id, holding.isin !== undefined);
  const trades = (history?.operations ?? []).filter((op) => TRADES[op.type]);
  const { currency } = holding;
  const isPriced = hasPrice(holding);

  const facts = [
    {
      label: 'Cantidad',
      value: Number(holding.quantity).toLocaleString('es-ES', { maximumFractionDigits: 8 }),
    },
    { label: 'Precio de compra', value: formatMoney(holding.averageBuyPrice, currency) },
    { label: 'Pusiste', value: formatMoney(holding.totalCost, currency) },
    { label: 'Precio actual', value: isPriced && formatMoney(holding.currentPrice ?? 0, currency) },
    {
      label: 'Precio actualizado',
      value:
        isPriced &&
        holding.priceUpdatedAt &&
        getDayLabel(format(new Date(holding.priceUpdatedAt), 'yyyy-MM-dd')),
    },
    {
      label: 'Con ventas y dividendos',
      value: history && history.gain !== null && describeGain(history.gain, currency),
    },
    {
      label: 'Rentabilidad anual',
      value: history && history.annualReturn !== null && formatSignedPercent(history.annualReturn),
    },
    { label: 'Parte de tu cartera', value: share !== undefined && formatPercent(share) },
    { label: 'Cuenta', value: accounts.find((a) => a._id === holding.accountId)?.name },
    { label: 'ISIN', value: holding.isin },
    { label: 'Mercado', value: holding.exchange },
    { label: 'Origen', value: SOURCES[holding.source] },
  ].filter((fact) => fact.value);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{getHoldingName(holding)}</DialogTitle>
          <DialogDescription>{ASSET_TYPES[holding.assetType].label}</DialogDescription>
        </DialogHeader>
        {isPriced ? (
          <p className="mb-4">
            <strong className="block font-display text-[32px] font-bold leading-[1.1] tracking-[-0.03em] tabular-nums">
              {formatMoney(holding.currentValue, currency)}
            </strong>
            <span className="text-[15px]">
              {describeGain(holding.pnl, currency)}
              {holding.pnl !== 0 && ` (${formatPercent(holding.pnlPercentage)})`}
            </span>
          </p>
        ) : (
          <p className="mb-4 rounded-[14px] bg-warn-soft px-4 py-3 text-[15px]">
            No sabemos su precio. Ponlo en Editar para que cuente en tu patrimonio.
          </p>
        )}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-[15px]">
          {facts.map(({ label, value }) => (
            <div key={label} className="contents">
              <dt className="text-ink-2">{label}</dt>
              <dd className="text-right font-semibold tabular-nums [overflow-wrap:anywhere]">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {trades.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-[15px] font-semibold">Compras y ventas</h3>
            <ul className="grid gap-1.5 text-[15px]">
              {(showsAll ? trades : trades.slice(0, MAX_OPERATIONS)).map((op) => (
                <li key={op._id} className="flex justify-between gap-4">
                  <span className="text-ink-2">
                    {TRADES[op.type]}
                    {op.quantity !== undefined &&
                      ` de ${op.quantity.toLocaleString('es-ES', { maximumFractionDigits: 8 })}`}{' '}
                    · {getDayLabel(op.date).toLowerCase()}
                  </span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">
                    {formatMoney(op.amount, op.currency)}
                  </span>
                </li>
              ))}
            </ul>
            {!showsAll && trades.length > MAX_OPERATIONS && (
              <button
                type="button"
                onClick={() => setShowsAll(true)}
                className="min-h-11 text-[15px] font-semibold text-accent hover:underline"
              >
                Ver las {trades.length}
              </button>
            )}
          </section>
        )}
        {income && income.records.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-[15px] font-semibold">Lo que te ha dado</h3>
            <ul className="grid gap-1.5 text-[15px]">
              {income.records.slice(0, MAX_INCOME).map((record) => (
                <li key={record._id} className="flex justify-between gap-4">
                  <span className="text-ink-2">
                    {record.type === 'staking' ? 'Staking' : 'Dividendo'} ·{' '}
                    {getDayLabel(record.date).toLowerCase()}
                    {record.notes && ` · ${record.notes}`}
                  </span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">
                    {formatMoney(record.amount, record.currency)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Button variant="outline" onClick={onEdit}>
            Editar
          </Button>
          <Button variant="outline" onClick={onAlerts}>
            Alertas de precio
          </Button>
          <Button variant="outline" onClick={onIncome}>
            Apuntar ingreso
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
