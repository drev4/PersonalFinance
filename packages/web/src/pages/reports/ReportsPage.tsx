import { format, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarRange, Download, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { Link } from 'react-router-dom';
import { ReportDialog } from '../../components/reports/ReportDialog';
import { Button } from '../../components/ui/button';
import { Chip } from '../../components/ui/chip';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import { Skeleton } from '../../components/ui/skeleton';
import { TopBar } from '../../components/ui/TopBar';
import { useDashboardCashflow, useSpending } from '../../hooks/useDashboard';
import { useDownloadReport, useExportCsv } from '../../hooks/useReports';
import { capitalise, toLocalDay } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import type { Period } from '../../lib/period';
import {
  compareCategories,
  getComparison,
  getHeadline,
  getSavedByMonth,
  type CategoryComparison,
  type SpendingView,
} from '../../lib/spending';
import { cn } from '../../lib/utils';
import { useAuthStore } from '../../stores/authStore';

const SAVED_MONTHS = 5;
const MAX_BAR = 160;

const sumOf = (items: { total: number }[]): number =>
  items.reduce((sum, item) => sum + item.total, 0);

interface CategoryBarProps {
  item: CategoryComparison;
  max: number;
  period: Period;
  currency: string;
}

/** Opens the movements behind the amount. */
function CategoryBar({ item, max, period, currency }: CategoryBarProps): React.ReactElement {
  const filter = item.categoryId ? `categoria=${item.categoryId}` : 'sinCategoria=1';
  return (
    <Link
      to={`/transactions?${filter}&desde=${period.from}&hasta=${period.to}`}
      className="group block rounded-[10px] py-3 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent"
    >
      <span className="flex justify-between gap-4 text-[15px] font-semibold">
        <span className="min-w-0 [overflow-wrap:anywhere] group-hover:underline">{item.name}</span>
        <span className={cn('whitespace-nowrap tabular-nums', item.isHigher && 'text-warn')}>
          {formatMoney(item.total, currency)}
        </span>
      </span>
      <span className="my-2 block h-2.5 overflow-hidden rounded-pill bg-sunken" aria-hidden="true">
        <span
          className={cn('block h-full rounded-pill', item.isHigher ? 'bg-warn' : 'bg-accent')}
          style={{ width: `${(item.total / max) * 100}%` }}
        />
      </span>
      {item.detail && <span className="block text-[13px] text-ink-2">{item.detail}</span>}
    </Link>
  );
}

function SavedByMonth({
  months,
  currency,
}: {
  months: { month: string; saved: number }[];
  currency: string;
}): React.ReactElement {
  const max = Math.max(...months.map((m) => Math.abs(m.saved)), 1);
  return (
    <ul
      className="grid items-end gap-2 text-center text-[13px] sm:gap-3.5 sm:text-[15px]"
      style={{ gridTemplateColumns: `repeat(${SAVED_MONTHS}, minmax(0, 1fr))` }}
    >
      {months.map(({ month, saved }) => {
        const date = toLocalDay(`${month}-01`);
        return (
          <li key={month} className="flex flex-col-reverse gap-1.5">
            <span className="text-ink-2">
              <span aria-hidden="true">{capitalise(format(date, 'MMM', { locale: es }))}</span>
              <span className="sr-only">{format(date, 'MMMM yyyy', { locale: es })}</span>
            </span>
            <span
              aria-hidden="true"
              className={cn('block rounded-t-lg', saved < 0 ? 'bg-warn' : 'bg-accent')}
              style={{ height: Math.max(3, (Math.abs(saved) / max) * MAX_BAR) }}
            />
            <b className={cn('font-semibold tabular-nums', saved < 0 && 'text-warn')}>
              {formatMoney(saved, currency, { decimals: 'never' })}
            </b>
          </li>
        );
      })}
    </ul>
  );
}

function ReportsCard(): React.ReactElement {
  const [isChoosing, setIsChoosing] = useState(false);
  const report = useDownloadReport();
  const csv = useExportCsv();
  const now = new Date();
  const lastMonth = subMonths(now, 1);
  const year = lastMonth.getFullYear();
  const isPending = report.isPending || csv.isPending;
  const close = { onSuccess: () => setIsChoosing(false) };

  return (
    <SectionCard title="Informes">
      <ListRow
        icon={Download}
        name={`Resumen de ${format(lastMonth, 'MMMM', { locale: es })}`}
        meta="PDF"
        value={report.isPending ? 'Descargando…' : 'Descargar'}
        tone="action"
        onClick={() =>
          !isPending && report.mutate({ type: 'monthly', year, month: lastMonth.getMonth() + 1 })
        }
      />
      <ListRow
        icon={FileSpreadsheet}
        name={`Movimientos de ${year}`}
        meta="CSV para hoja de cálculo"
        value={csv.isPending ? 'Descargando…' : 'Descargar'}
        tone="action"
        onClick={() => !isPending && csv.mutate({ from: `${year}-01-01`, to: `${year}-12-31` })}
      />
      <ListRow
        icon={CalendarRange}
        name="Otro periodo"
        meta="Cualquier mes o año"
        value="Elegir"
        tone="action"
        onClick={() => setIsChoosing(true)}
      />
      {(report.isError || csv.isError) && (
        <p role="alert" className="mt-2 text-[15px] font-semibold text-danger">
          No se pudo descargar. Vuelve a intentarlo en un momento.
        </p>
      )}
      {isChoosing && (
        <ReportDialog
          isPending={isPending}
          onClose={() => setIsChoosing(false)}
          onPdf={(y, month) =>
            report.mutate({ type: month ? 'monthly' : 'yearly', year: y, month }, close)
          }
          onCsv={(from, to) => csv.mutate({ from, to }, close)}
        />
      )}
    </SectionCard>
  );
}

export default function ReportsPage(): React.ReactElement {
  const currency = useAuthStore((s) => s.user?.baseCurrency) ?? 'EUR';
  const [view, setView] = useState<SpendingView>('month');
  const now = new Date();
  const comparison = getComparison(view, now);
  const { current, previous, previousName } = comparison;

  const spending = useSpending(current.from, current.to);
  const before = useSpending(previous.from, previous.to);
  const { data: cashflow } = useDashboardCashflow(SAVED_MONTHS + 1);

  const isReady = spending.isSuccess && before.isSuccess;
  const items = isReady
    ? compareCategories(spending.data, before.data, previousName, currency)
    : [];
  const max = Math.max(...items.map((item) => item.total), 1);
  const saved = getSavedByMonth(cashflow ?? [], now, SAVED_MONTHS);

  return (
    <div className="animate-fade-in">
      <TopBar />
      <div className="px-4 pb-10 lg:px-11">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h2 className="max-w-[620px] font-display text-[22px] font-semibold leading-[1.3] tracking-[-0.02em] lg:text-[26px]">
            {isReady ? (
              getHeadline(sumOf(spending.data), sumOf(before.data), comparison, currency)
            ) : spending.isError || before.isError ? (
              'No se pudo calcular tu gasto.'
            ) : (
              <span className="block h-8 w-80 max-w-full animate-pulse rounded bg-sunken" />
            )}
          </h2>
          <div role="group" aria-label="Periodo" className="flex gap-2">
            <Chip active={view === 'month'} onClick={() => setView('month')}>
              Mes
            </Chip>
            <Chip active={view === 'year'} onClick={() => setView('year')}>
              Año
            </Chip>
          </div>
        </div>

        <div className="grid items-start gap-5 min-[980px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <SectionCard title="Por categoría">
            {spending.isError || before.isError ? (
              <div role="alert" className="py-4">
                <p className="mb-4 text-[15px] text-ink-2">No se pudieron cargar los gastos.</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    void spending.refetch();
                    void before.refetch();
                  }}
                >
                  Reintentar
                </Button>
              </div>
            ) : !isReady ? (
              <div role="status" aria-label="Cargando gastos" className="grid gap-6 py-3">
                {Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <p className="py-3 text-[15px] text-ink-2">
                Cuando apuntes un gasto verás aquí en qué se va.
              </p>
            ) : (
              items.map((item) => (
                <CategoryBar
                  key={item.categoryId}
                  item={item}
                  max={max}
                  period={current}
                  currency={currency}
                />
              ))
            )}
          </SectionCard>

          <div className="grid gap-5">
            {saved.length > 0 && (
              <SectionCard title="Lo que apartaste cada mes">
                <p className="mb-[18px] text-[15px] text-ink-2">Ingresos menos todos tus gastos</p>
                <SavedByMonth months={saved} currency={currency} />
              </SectionCard>
            )}
            <ReportsCard />
          </div>
        </div>
      </div>
    </div>
  );
}
