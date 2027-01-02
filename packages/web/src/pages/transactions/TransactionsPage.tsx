import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type React from 'react';
import { flushSync } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { ImportDialog } from '../../components/transactions/ImportDialog';
import { isClassifiable, TransactionPanel } from '../../components/transactions/TransactionPanel';
import { Button } from '../../components/ui/button';
import { Chip } from '../../components/ui/chip';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '../../components/ui/dialog';
import { FilterMenu, type FilterGroup } from '../../components/ui/filter-menu';
import { Input } from '../../components/ui/input';
import { ListRow } from '../../components/ui/list-row';
import { Skeleton } from '../../components/ui/skeleton';
import { TopBar } from '../../components/ui/TopBar';
import { useAccounts } from '../../hooks/useAccounts';
import { useCategories } from '../../hooks/useCategories';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useExportCsv } from '../../hooks/useReports';
import {
  useTransactionPages,
  useTransactions,
  useTransactionTags,
} from '../../hooks/useTransactions';
import { getDayLabel, groupByDay } from '../../lib/days';
import { formatMoney, getSignedAmount, getTransactionTypeLabel } from '../../lib/formatters';
import { getTransactionIcon } from '../../lib/icons';
import { ALL_TIME, getPeriodLabel, monthPeriod, recentMonths, type Period } from '../../lib/period';
import type { Transaction } from '../../types/api';

const PAGE_SIZE = 50;
const ALL = 'all';

function ListSkeleton(): React.ReactElement {
  return (
    <div role="status" aria-label="Cargando movimientos">
      <Skeleton className="mb-2 h-5 w-24" />
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex min-h-16 items-center gap-3.5">
          <Skeleton className="h-[42px] w-[42px] rounded-[14px]" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

export default function TransactionsPage(): React.ReactElement {
  const [searchParams] = useSearchParams();
  // A movement opened from the search brings its own dates, so the page starts again
  return <Transactions key={searchParams.get('movimiento')} />;
}

function Transactions(): React.ReactElement {
  const [searchParams, setSearchParams] = useSearchParams();
  const uncategorized = searchParams.get('sinCategoria') === '1';
  // Below this width the detail does not fit next to the list
  const hasSidePanel = useMediaQuery('(min-width: 1180px)');

  const [period, setPeriod] = useState<Period>(() => {
    const from = searchParams.get('desde');
    const to = searchParams.get('hasta');
    return from || to ? { from: from ?? '', to: to ?? '' } : monthPeriod(new Date());
  });
  const [accountId, setAccountId] = useState(searchParams.get('accountId') ?? '');
  /** A category id, or "income" / "expense" for all of them */
  const [category, setCategory] = useState(searchParams.get('categoria') ?? '');
  const [tags, setTags] = useState<string[]>([]);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(searchParams.get('movimiento'));
  /** Movements classified in a row, for "2 de 3" */
  const [reviewed, setReviewed] = useState(0);

  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories();
  const { data: allTags = [] } = useTransactionTags();
  const exportCsv = useExportCsv();

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const scope = {
    ...(period.from && { from: period.from }),
    // Some imported movements carry a time: take in the whole last day
    ...(period.to && { to: `${period.to}T23:59:59.999Z` }),
    ...(accountId && { accountId }),
  };
  const type = category === 'income' || category === 'expense' ? category : undefined;
  const categoryId = type ? undefined : category || undefined;

  const list = useTransactionPages({
    ...scope,
    ...(uncategorized ? { uncategorized } : categoryId && { categoryId }),
    ...(type && { type }),
    ...(search && { search }),
    ...(tags.length > 0 && { tags }),
    limit: PAGE_SIZE,
  });
  const pending = useTransactions({ ...scope, uncategorized: true, limit: PAGE_SIZE });
  const pendingCount = pending.data?.meta.total ?? 0;

  const transactions = useMemo(() => list.data?.pages.flatMap((p) => p.data) ?? [], [list.data]);
  const days = useMemo(() => groupByDay(transactions), [transactions]);
  const queue = uncategorized ? transactions : (pending.data?.data ?? []);

  const selected =
    [...transactions, ...queue].find((tx) => tx._id === selectedId) ??
    (uncategorized && hasSidePanel ? queue[0] : undefined);
  const isPending = selected !== undefined && !selected.categoryId && isClassifiable(selected);
  const position = queue.findIndex((tx) => tx._id === selected?._id);
  const next = isPending
    ? (queue[position + 1] ?? queue.find((tx) => tx._id !== selected._id))
    : undefined;

  function setUncategorized(on: boolean): void {
    setSelectedId(null);
    setReviewed(0);
    setSearchParams(
      (params) => {
        if (on) params.set('sinCategoria', '1');
        else params.delete('sinCategoria');
        return params;
      },
      { replace: true },
    );
  }

  function closePanel(): void {
    setSelectedId(null);
    setReviewed(0);
  }

  function handleSaved(): void {
    // At once: if the refreshed list, without this movement, came first, the detail would close
    flushSync(() => {
      if (isPending) setReviewed((count) => count + 1);
      if (next) setSelectedId(next._id);
      else if (isPending || !hasSidePanel) closePanel();
    });
  }

  function clearFilters(): void {
    setPeriod(monthPeriod(new Date()));
    setAccountId('');
    setCategory('');
    setTags([]);
    setSearchText('');
    setSearch('');
    setUncategorized(false);
  }

  const accountFilter: FilterGroup = {
    name: 'Cuenta',
    options: [
      { id: ALL, label: 'Todas las cuentas', active: !accountId },
      ...accounts.map((a) => ({ id: a._id, label: a.name, active: a._id === accountId })),
    ],
    onToggle: (id) => setAccountId(id === ALL ? '' : id),
  };
  const categoryFilter: FilterGroup = {
    name: 'Categoría',
    options: [
      { id: ALL, label: 'Todas las categorías', active: !category },
      { id: 'expense', label: 'Solo gastos', active: category === 'expense' },
      { id: 'income', label: 'Solo ingresos', active: category === 'income' },
      ...categories
        .filter((c) => c.isActive)
        .map((c) => ({ id: c._id, label: c.name, active: c._id === category })),
    ],
    onToggle: (id) => {
      setCategory(id === ALL ? '' : id);
      // A category and "without category" exclude each other
      if (uncategorized && !['income', 'expense'].includes(id)) setUncategorized(false);
    },
  };
  const tagFilter: FilterGroup = {
    name: 'Etiquetas',
    multiple: true,
    options: allTags.map((tag) => ({ id: tag, label: tag, active: tags.includes(tag) })),
    onToggle: (tag) =>
      setTags((current) =>
        current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag],
      ),
  };
  const groups = [accountFilter, categoryFilter, ...(allTags.length > 0 ? [tagFilter] : [])];
  const activeCount = [accountId, category, tags.length > 0].filter(Boolean).length;

  const labelOf = (group: FilterGroup): string | undefined => {
    const active = group.options.filter((o) => o.active && o.id !== ALL);
    return active.length > 0 ? active.map((o) => o.label).join(', ') : undefined;
  };

  function describe(tx: Transaction): React.ReactNode {
    const detail = isClassifiable(tx)
      ? (categories.find((c) => c._id === tx.categoryId)?.name ?? 'Sin categoría')
      : getTransactionTypeLabel(tx);
    const extra = [
      accounts.find((a) => a._id === tx.accountId)?.name,
      ...tx.tags.map((tag) => `#${tag}`),
    ].filter(Boolean);
    return (
      <>
        {detail}
        {extra.length > 0 && <span className="max-sm:hidden"> · {extra.join(' · ')}</span>}
      </>
    );
  }

  const panel = selected && (
    <TransactionPanel
      key={selected._id}
      transaction={selected}
      hasNext={next !== undefined}
      onSaved={handleSaved}
      onDeleted={closePanel}
    />
  );
  const progress =
    isPending && pendingCount + reviewed > 1 ? `${reviewed + 1} de ${pendingCount + reviewed}` : '';

  function renderEmpty(): React.ReactElement {
    if (uncategorized && !search && activeCount === 0) {
      return (
        <div className="py-10 text-center">
          <p className="mb-1 text-lg font-semibold">Todo clasificado</p>
          <p className="mb-5 text-[15px] text-ink-2">
            No queda ningún movimiento sin categoría en este periodo.
          </p>
          <Button variant="outline" onClick={() => setUncategorized(false)}>
            Ver todos los movimientos
          </Button>
        </div>
      );
    }
    const isFiltered = search !== '' || activeCount > 0 || uncategorized;
    return (
      <div className="py-10 text-center">
        <p className="mb-1 text-lg font-semibold">
          {isFiltered ? 'Nada coincide con tu búsqueda' : 'No hay movimientos'}
        </p>
        <p className="mb-5 text-[15px] text-ink-2">
          {period.from || period.to
            ? `Solo se muestra: ${getPeriodLabel(period).toLowerCase()}.`
            : isFiltered
              ? 'Prueba con otro texto o quita algún filtro.'
              : 'Apunta tu primer gasto con Añadir.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2.5">
          {(period.from || period.to) && (
            <Button variant="outline" onClick={() => setPeriod(ALL_TIME)}>
              Buscar en todas las fechas
            </Button>
          )}
          {isFiltered && (
            <Button variant="outline" onClick={clearFilters}>
              Quitar filtros
            </Button>
          )}
        </div>
      </div>
    );
  }

  const download = (
    <Button
      variant="quiet"
      size="inline"
      disabled={exportCsv.isPending}
      onClick={() =>
        exportCsv.mutate({
          from: period.from || undefined,
          to: period.to || undefined,
          accountId: accountId || undefined,
          categoryId,
          type,
        })
      }
    >
      {exportCsv.isPending ? 'Descargando…' : 'Descargar'}
    </Button>
  );

  return (
    <div className="animate-fade-in">
      <TopBar
        action={
          <>
            {hasSidePanel && download}
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              Importar
            </Button>
          </>
        }
      />
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        initialAccountId={accountId}
        onShow={(imported) => {
          clearFilters();
          setPeriod(imported.period);
          setAccountId(imported.accountId);
        }}
      />

      <div className="px-4 pb-10 lg:px-11">
        <div className="mb-3 flex flex-wrap items-center gap-2.5 lg:mb-5">
          <div className="relative min-w-[280px] flex-1 max-lg:basis-full">
            <Search
              size={18}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 opacity-70"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Buscar movimientos"
              placeholder="Comercio o importe"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="h-11 rounded-pill pl-11"
            />
          </div>

          <FilterMenu
            name="Fechas"
            label={getPeriodLabel(period)}
            active={period.from !== '' || period.to !== ''}
            options={[
              { ...ALL_TIME, label: 'Todas las fechas' },
              ...recentMonths(new Date(), 12).map((p) => ({ ...p, label: getPeriodLabel(p) })),
            ].map(({ from, to, label }) => ({
              id: `${from}|${to}`,
              label,
              active: from === period.from && to === period.to,
            }))}
            onToggle={(id) => {
              const [from = '', to = ''] = id.split('|');
              setPeriod({ from, to });
            }}
          >
            <div className="grid gap-2.5 text-[13px] font-semibold">
              <label>
                Desde
                <Input
                  type="date"
                  max={period.to || undefined}
                  value={period.from}
                  onChange={(e) => setPeriod((p) => ({ ...p, from: e.target.value }))}
                  className="mt-1 h-11 font-normal"
                />
              </label>
              <label>
                Hasta
                <Input
                  type="date"
                  min={period.from || undefined}
                  value={period.to}
                  onChange={(e) => setPeriod((p) => ({ ...p, to: e.target.value }))}
                  className="mt-1 h-11 font-normal"
                />
              </label>
            </div>
          </FilterMenu>

          {hasSidePanel &&
            groups.map((group) => {
              const label = labelOf(group);
              return (
                <FilterMenu
                  key={group.name}
                  {...group}
                  label={label}
                  active={label !== undefined}
                />
              );
            })}
          {(pendingCount > 0 || uncategorized) && (
            <Chip
              active={uncategorized}
              onClick={() => {
                if (!uncategorized && categoryId) setCategory('');
                setUncategorized(!uncategorized);
              }}
            >
              Sin categoría ({pendingCount})
            </Chip>
          )}
          {!hasSidePanel && (
            <Chip active={activeCount > 0} onClick={() => setFiltersOpen(true)}>
              {activeCount > 0 ? `Filtrar (${activeCount})` : 'Filtrar'}
            </Chip>
          )}
        </div>

        {exportCsv.isError && (
          <p role="alert" className="mb-4 text-[15px] font-semibold text-danger">
            {exportCsv.error.message}
          </p>
        )}

        <div className="grid items-start gap-5 min-[1180px]:grid-cols-[minmax(0,1fr)_356px]">
          <section
            aria-label="Movimientos"
            className="min-w-0 rounded-card bg-surface px-[18px] py-4 lg:px-6 lg:py-5"
          >
            {list.isPending ? (
              <ListSkeleton />
            ) : list.isError && transactions.length === 0 ? (
              <div role="alert" className="py-10 text-center">
                <p className="mb-5 text-lg font-semibold">No se pudieron cargar los movimientos</p>
                <Button variant="outline" onClick={() => void list.refetch()}>
                  Reintentar
                </Button>
              </div>
            ) : transactions.length === 0 ? (
              renderEmpty()
            ) : (
              days.map(({ day, transactions: items, total }, i) => {
                // The last day may go on in the next page
                const isComplete = i < days.length - 1 || !list.hasNextPage;
                return (
                  <section
                    key={day}
                    aria-label={getDayLabel(day, { weekday: true })}
                    className={i > 0 ? 'mt-2.5 border-t border-line pt-4' : undefined}
                  >
                    <h2 className="flex justify-between gap-4 text-[15px] font-semibold tabular-nums text-ink-2">
                      {getDayLabel(day, { weekday: true })}
                      {total && isComplete && (
                        <span>{formatMoney(total.amount, total.currency, { sign: true })}</span>
                      )}
                    </h2>
                    {items.map((tx) => (
                      <ListRow
                        key={tx._id}
                        icon={getTransactionIcon(tx, categories)}
                        name={tx.description}
                        meta={describe(tx)}
                        value={formatMoney(getSignedAmount(tx), tx.currency, { sign: true })}
                        tone={tx.type === 'income' && isClassifiable(tx) ? 'income' : 'default'}
                        selected={tx._id === selected?._id}
                        onClick={() => {
                          setReviewed(0);
                          setSelectedId(tx._id);
                        }}
                      />
                    ))}
                  </section>
                );
              })
            )}

            {list.hasNextPage && (
              <div className="pt-4 text-center">
                <Button
                  variant="outline"
                  disabled={list.isFetchingNextPage}
                  onClick={() => void list.fetchNextPage()}
                >
                  {list.isFetchingNextPage ? 'Cargando…' : 'Mostrar más'}
                </Button>
              </div>
            )}
          </section>

          {hasSidePanel && (
            <aside
              aria-label="Detalle del movimiento"
              className="sticky top-5 max-h-[calc(100dvh-2.5rem)] overflow-y-auto rounded-card bg-surface p-6"
            >
              {panel ?? (
                <div className="text-[15px]">
                  <p className="text-ink-2">Elige un movimiento para ver su detalle.</p>
                  {pendingCount > 0 && !uncategorized && (
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={() => {
                        setCategory('');
                        setUncategorized(true);
                      }}
                    >
                      {pendingCount === 1
                        ? 'Clasificar el que falta'
                        : `Clasificar los ${pendingCount} que faltan`}
                    </Button>
                  )}
                </div>
              )}
            </aside>
          )}
        </div>
      </div>

      {/* Small screens: the detail takes the whole screen */}
      <Dialog
        open={!hasSidePanel && selected !== undefined}
        onOpenChange={(isOpen) => !isOpen && closePanel()}
      >
        <DialogContent
          hideClose
          aria-describedby={undefined}
          className="h-dvh max-h-none w-full max-w-none rounded-none px-5 pb-8 pt-4"
        >
          <DialogTitle className="sr-only">Detalle del movimiento</DialogTitle>
          <div className="mx-auto max-w-lg">
            <div className="-mx-2 mb-5 flex items-center justify-between">
              <DialogClose asChild>
                <Button variant="quiet" size="inline">
                  Volver
                </Button>
              </DialogClose>
              <span className="pr-2 text-[15px] text-ink-2">{progress}</span>
            </div>
            {panel}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle className="mb-5">Filtrar</DialogTitle>
          <div className="grid gap-5">
            {groups.map((group) => (
              <div key={group.name} role="group" aria-label={group.name}>
                <p className="mb-2.5 text-[15px] font-semibold">{group.name}</p>
                <div className="flex flex-wrap gap-2">
                  {group.options.map((option) => (
                    <Chip
                      key={option.id}
                      active={option.active}
                      onClick={() => group.onToggle(option.id)}
                    >
                      {option.label}
                    </Chip>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3">
              {download}
              <DialogClose asChild>
                <Button>Ver movimientos</Button>
              </DialogClose>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
