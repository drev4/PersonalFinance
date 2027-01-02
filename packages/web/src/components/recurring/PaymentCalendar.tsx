import { addMonths, format, getDay, getDaysInMonth, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import type { RecurringTransaction } from '../../api/recurring.api';
import { capitalise, getDayLabel } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import { getMonthPayments } from '../../lib/monthPlan';
import { cn } from '../../lib/utils';
import type { Transaction } from '../../types/api';
import { Button } from '../ui/button';
import { SectionCard } from '../ui/section-card';

const WEEK = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

interface DayPayment {
  id: string;
  name: string;
  amount: number;
  currency: string;
  isPaid: boolean;
}

interface PaymentCalendarProps {
  recurring: RecurringTransaction[];
  /** This month's movements */
  transactions: Transaction[];
}

/** The fixed payments on a month calendar, from this month on. */
export function PaymentCalendar({
  recurring,
  transactions,
}: PaymentCalendarProps): React.ReactElement {
  const now = new Date();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  const first = addMonths(startOfMonth(now), offset);
  const month = format(first, 'yyyy-MM');
  const today = format(now, 'yyyy-MM-dd');

  const byDay = new Map<string, DayPayment[]>();
  const add = (day: string, payment: DayPayment): void =>
    void byDay.set(day, [...(byDay.get(day) ?? []), payment]);
  const { pending, paid } = getMonthPayments(month, recurring, offset === 0 ? transactions : []);
  for (const { transaction: tx } of paid) {
    add(tx.date.slice(0, 10), {
      id: tx._id,
      name: tx.description,
      amount: tx.amount,
      currency: tx.currency,
      isPaid: true,
    });
  }
  for (const { id, date, template } of pending) {
    add(date, {
      id,
      name: template.description,
      amount: template.amount,
      currency: template.currency,
      isPaid: false,
    });
  }

  const blanks = (getDay(first) + 6) % 7;
  const days = Array.from(
    { length: getDaysInMonth(first) },
    (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`,
  );
  const weeks = Array.from({ length: Math.ceil((blanks + days.length) / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => days[w * 7 + d - blanks]),
  );
  const move = (step: number): void => {
    setOffset((o) => o + step);
    setSelected(null);
  };
  const detail = selected ? (byDay.get(selected) ?? []) : [];

  return (
    <SectionCard title={capitalise(format(first, "MMMM 'de' yyyy", { locale: es }))}>
      <div className="-mt-11 mb-2 flex justify-end">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Mes anterior"
          disabled={offset === 0}
          onClick={() => move(-1)}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Mes siguiente" onClick={() => move(1)}>
          <ChevronRight size={20} aria-hidden="true" />
        </Button>
      </div>
      <table className="w-full table-fixed text-center text-[15px] tabular-nums">
        <thead>
          <tr className="text-[13px] text-ink-2">
            {WEEK.map((day) => (
              <th key={day} scope="col" className="pb-2 font-medium">
                <abbr title={day} className="no-underline">
                  {day === 'miércoles' ? 'X' : day.charAt(0).toUpperCase()}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((day, d) => {
                if (!day) return <td key={d} />;
                const payments = byDay.get(day);
                const isPending = payments?.some((p) => !p.isPaid);
                const circle = cn(
                  'mx-auto grid aspect-square w-full max-w-[42px] place-items-center rounded-full',
                  isPending && 'bg-accent font-semibold text-on-accent',
                  payments && !isPending && 'bg-sunken font-semibold',
                  day === today && 'border-2 border-accent',
                );
                const number = Number(day.slice(8));
                return (
                  <td key={d} className="p-0.5" aria-current={day === today ? 'date' : undefined}>
                    {payments ? (
                      <button
                        type="button"
                        aria-pressed={day === selected}
                        aria-label={`${number}: ${payments
                          .map((p) => `${p.name}, ${p.isPaid ? 'pagado' : 'por pagar'}`)
                          .join('; ')}`}
                        onClick={() => setSelected(day === selected ? null : day)}
                        className={cn(
                          circle,
                          'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-accent',
                          day === selected && 'ring-2 ring-ink ring-offset-2',
                        )}
                      >
                        {number}
                      </button>
                    ) : (
                      <span className={circle}>{number}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {selected && detail.length > 0 && (
        <div aria-live="polite" className="mt-4 rounded-[14px] bg-sunken px-4 py-3 text-[15px]">
          <p className="mb-1 font-semibold">{getDayLabel(selected, { weekday: true })}</p>
          <ul className="grid gap-1">
            {detail.map((p) => (
              <li key={p.id} className="flex justify-between gap-4">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {p.name}
                  {p.isPaid && <span className="text-ink-2">, pagado</span>}
                </span>
                <span className="whitespace-nowrap tabular-nums">
                  {formatMoney(p.amount, p.currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-2">
        {[
          { label: 'Por pagar', dot: 'bg-accent' },
          ...(offset === 0
            ? [
                { label: 'Pagado', dot: 'border border-line bg-sunken' },
                { label: 'Hoy', dot: 'border-2 border-accent' },
              ]
            : []),
        ].map(({ label, dot }) => (
          <li key={label} className="flex items-center gap-2">
            <span className={cn('h-3 w-3 rounded-full', dot)} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
