import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useState } from 'react';
import type React from 'react';
import { useUpdateDebt } from '../../hooks/useDebts';
import { amountToCents, cleanAmount } from '../../lib/amountInput';
import { getApiErrorMessage } from '../../lib/apiError';
import { getPayoff, sortByInterest } from '../../lib/debts';
import { formatMoney } from '../../lib/formatters';
import type { Debt } from '../../types/api';
import { Button } from '../ui/button';
import { Chip } from '../ui/chip';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

const EXTRAS = [2500, 5000, 10000];

function monthName(date: Date): string {
  return format(date, "MMMM 'de' yyyy", { locale: es });
}

function countMonths(months: number): string {
  return months === 1 ? '1 mes' : `${months} meses`;
}

/** "What if I pay a bit more?": how much earlier a debt ends, and the interest it saves. */
export function ExtraPaymentPanel({ debts }: { debts: Debt[] }): React.ReactElement | null {
  const [debtId, setDebtId] = useState('');
  const [extra, setExtra] = useState(5000);
  const [typed, setTyped] = useState<string | null>(null);
  const update = useUpdateDebt();

  const sorted = sortByInterest(debts);
  const debt = sorted.find((d) => d._id === debtId) ?? sorted[0];
  if (!debt) return null;

  const now = new Date();
  const amount = typed === null ? extra : amountToCents(typed);
  const money = (cents: number): string => formatMoney(cents, debt.currency, { decimals: 'auto' });
  const base = getPayoff(debt, now);
  const faster = getPayoff(debt, now, amount);

  const withInterest = sorted.filter((d) => d.interestRate > 0).length;
  const reason =
    debt._id !== sorted[0]?._id || debt.interestRate === 0
      ? ''
      : withInterest === 1
        ? ', la única con intereses'
        : ', la que más intereses te cobra';

  let result = 'No cubre los intereses';
  let detail = 'Con esa cuota la deuda seguiría creciendo. Prueba con más.';
  if (faster && base) {
    const months = base.rows.length - faster.rows.length;
    const saved = base.interest - faster.interest;
    result = months > 0 ? `${countMonths(months)} antes` : 'El mismo mes';
    detail = `Terminas en ${monthName(faster.end)}${
      saved >= 100
        ? ` y ahorras unos ${formatMoney(saved, debt.currency, { decimals: 'never' })} en intereses`
        : ''
    }.`;
  } else if (faster) {
    result = `En ${countMonths(faster.rows.length)}`;
    detail = `Terminas en ${monthName(faster.end)}. Con la cuota actual no acabarías nunca.`;
  }

  return (
    <section
      aria-labelledby="extra-payment"
      className="rounded-card bg-accent-soft p-[18px] text-ink sm:p-6"
    >
      <h2 id="extra-payment" className="text-lg font-semibold leading-[1.3]">
        ¿Y si pagas algo más al mes?
      </h2>
      <p className="mt-2 text-[15px] leading-normal max-sm:hidden">
        Todo lo extra va a «{debt.name}»{reason}.
      </p>
      {sorted.length > 1 && (
        <Select
          aria-label="Deuda a la que va lo extra"
          className="mt-3"
          value={debt._id}
          onChange={(e) => setDebtId(e.target.value)}
        >
          {sorted.map((d) => (
            <option key={d._id} value={d._id}>
              {d.name}
            </option>
          ))}
        </Select>
      )}
      <div role="group" aria-label="Importe extra" className="my-4 flex flex-wrap gap-2">
        {EXTRAS.map((option) => (
          <Chip
            key={option}
            active={typed === null && option === extra}
            onClick={() => {
              setTyped(null);
              setExtra(option);
            }}
          >
            +{money(option)}
          </Chip>
        ))}
        <Chip active={typed !== null} onClick={() => setTyped('')}>
          Otro
        </Chip>
      </div>
      {typed !== null && (
        <Input
          aria-label="Cuánto más al mes"
          inputMode="decimal"
          placeholder="Cuánto más al mes"
          className="mb-4"
          autoFocus
          value={typed}
          onChange={(e) => setTyped(cleanAmount(e.target.value))}
        />
      )}
      {amount > 0 && (
        <div aria-live="polite">
          <p className="font-display text-[28px] font-bold leading-[1.2] tracking-[-0.02em] sm:text-[32px]">
            {result}
          </p>
          <p className="mt-1 text-[15px] leading-normal">{detail}</p>
        </div>
      )}
      {update.isError && (
        <p role="alert" className="mt-3 text-[15px] font-semibold text-danger">
          {getApiErrorMessage(update.error)}
        </p>
      )}
      <Button
        className="mt-5 max-sm:min-h-[52px] max-sm:w-full"
        disabled={amount <= 0 || !faster || update.isPending}
        onClick={() =>
          update.mutate({
            id: debt._id,
            data: { minimumPayment: debt.minimumPayment + amount },
          })
        }
      >
        {update.isPending
          ? 'Guardando…'
          : `Subir la cuota a ${money(debt.minimumPayment + amount)}`}
      </Button>
      <p className="mt-3 text-[13px] leading-normal">
        {update.isSuccess ? 'Cuota guardada. ' : 'Cambia la cuota en tu plan. '}
        Recuerda pedirlo también a tu banco.
      </p>
    </section>
  );
}
