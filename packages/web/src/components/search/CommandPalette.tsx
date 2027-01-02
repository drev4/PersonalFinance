import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type React from 'react';
import { useNavigate } from 'react-router-dom';
import { getTransactions } from '../../api/transactions.api';
import { useAccounts } from '../../hooks/useAccounts';
import { useCategories } from '../../hooks/useCategories';
import { useGoals } from '../../hooks/useGoals';
import { useHoldings } from '../../hooks/useHoldings';
import { useRecurring } from '../../hooks/useRecurring';
import { getSearchResults, MAIN_PAGES, type SearchResult } from '../../lib/search';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';
import { ListRow } from '../ui/list-row';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

/** Finds movements, accounts, investments, payments, goals and pages. Opens with ⌘K. */
export function CommandPalette({ open, onClose }: CommandPaletteProps): React.ReactElement {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        hideClose
        aria-describedby={undefined}
        className="top-4 flex max-h-[calc(100dvh-2rem)] max-w-[600px] translate-y-0 flex-col overflow-hidden px-[18px] pb-3 pt-2 data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2 sm:top-24 sm:max-h-[min(600px,calc(100dvh-8rem))] sm:px-6"
      >
        <DialogTitle className="sr-only">Buscar</DialogTitle>
        <Palette onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function Palette({ onClose }: { onClose: () => void }): React.ReactElement {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const hasQuery = query.length >= 2;
  const search = useQuery({
    queryKey: ['cmd-search-transactions', query],
    queryFn: () => getTransactions({ search: query, limit: 5 }),
    enabled: hasQuery,
    staleTime: 1000 * 30,
  });
  const { data: accounts } = useAccounts();
  const { data: categories } = useCategories();
  const { data: holdings } = useHoldings();
  const { data: recurring } = useRecurring();
  const { data: goals } = useGoals();

  const results = useMemo(
    () =>
      hasQuery
        ? getSearchResults({
            query,
            transactions: search.data?.data ?? [],
            accounts: accounts ?? [],
            categories: categories ?? [],
            holdings: holdings ?? [],
            recurring: recurring ?? [],
            goals: goals ?? [],
          })
        : MAIN_PAGES,
    [hasQuery, query, search.data, accounts, categories, holdings, recurring, goals],
  );
  const isSearching = hasQuery && search.isPending;
  const visible = isSearching ? [] : results;
  const active = visible[activeIndex];
  const groups = [...new Set(visible.map((result) => result.group))];

  useEffect(() => setActiveIndex(0), [results]);

  useEffect(() => {
    if (active)
      document.getElementById(`search-${active.id}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  function select(result: SearchResult): void {
    onClose();
    navigate(result.to);
  }

  function handleKeyDown(e: React.KeyboardEvent): void {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, visible.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      // While the text and the results do not match yet, Enter would open something else
      if (active && text.trim() === query) select(active);
    }
  }

  return (
    <>
      <div className="flex min-h-[60px] shrink-0 items-center gap-3 border-b border-line">
        <Search size={20} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          role="combobox"
          aria-label="Buscar"
          aria-expanded={visible.length > 0}
          aria-autocomplete="list"
          aria-controls="search-results"
          aria-activedescendant={active && `search-${active.id}`}
          placeholder="Comercio, cuenta o meta"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-ink-2"
        />
        <Button variant="quiet" size="inline" className="-mr-2" onClick={onClose}>
          Cerrar
        </Button>
      </div>

      <div role="status" className={visible.length > 0 ? 'sr-only' : 'py-8 text-[15px] text-ink-2'}>
        {isSearching
          ? 'Buscando…'
          : hasQuery && visible.length === 0
            ? search.isError
              ? 'No se pudieron buscar los movimientos. Inténtalo de nuevo.'
              : `Nada coincide con «${query}».`
            : ''}
      </div>
      {visible.length > 0 && hasQuery && search.isError && (
        <p role="alert" className="pt-4 text-[15px] text-danger">
          No se pudieron buscar los movimientos.
        </p>
      )}

      <div
        id="search-results"
        role="listbox"
        aria-label="Resultados"
        className="-mx-3 min-h-0 overflow-y-auto px-3 pb-2"
      >
        {groups.map((group) => (
          <div key={group} role="group" aria-label={group}>
            <p aria-hidden="true" className="pb-1 pt-4 text-[15px] font-semibold text-ink-2">
              {group}
            </p>
            {visible.map(
              (result, index) =>
                result.group === group && (
                  <div
                    key={result.id}
                    id={`search-${result.id}`}
                    role="option"
                    tabIndex={-1}
                    aria-selected={result === active}
                    className={cn(
                      '-mx-3 cursor-pointer rounded-[14px] px-3',
                      result === active && 'bg-accent-soft',
                    )}
                    // mousemove, not mouseenter: scrolling with the keyboard must not select
                    onMouseMove={() => setActiveIndex(index)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => select(result)}
                    onKeyDown={(e) => e.key === 'Enter' && select(result)}
                  >
                    <ListRow
                      icon={result.icon}
                      name={result.name}
                      meta={result.meta}
                      value={result.value ?? 'Abrir'}
                      tone={result.value ? (result.isIncome ? 'income' : 'default') : 'action'}
                    />
                  </div>
                ),
            )}
          </div>
        ))}
      </div>
    </>
  );
}
