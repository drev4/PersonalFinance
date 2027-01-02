import { useMemo, useState } from 'react';
import type React from 'react';
import { useCategories } from '../../hooks/useCategories';
import { useTransactions } from '../../hooks/useTransactions';
import { Chip } from '../ui/chip';

const SUGGESTED_CATEGORIES = 5;

interface CategoryChipsProps {
  type: 'income' | 'expense';
  value: string;
  /** Receives an empty string when the chosen category is tapped again */
  onChange: (categoryId: string) => void;
  /** Wording of the question for an expense */
  expenseLabel?: string;
}

/** Picks a category: the most used ones first, the rest behind "Ver todas". */
export function CategoryChips({
  type,
  value,
  onChange,
  expenseLabel = '¿En qué?',
}: CategoryChipsProps): React.ReactElement | null {
  const { data: categories = [] } = useCategories();
  const { data: recent } = useTransactions({ page: 1, limit: 100 });
  const [showAll, setShowAll] = useState(false);

  const options = useMemo(() => {
    const uses = new Map<string, number>();
    for (const tx of recent?.data ?? []) {
      if (tx.categoryId) uses.set(tx.categoryId, (uses.get(tx.categoryId) ?? 0) + 1);
    }
    return categories
      .filter((c) => c.type === type && c.isActive)
      .sort((a, b) => (uses.get(b._id) ?? 0) - (uses.get(a._id) ?? 0));
  }, [categories, recent, type]);
  const visible = showAll
    ? options
    : options.filter((c, i) => i < SUGGESTED_CATEGORIES || c._id === value);

  if (options.length === 0) return null;
  return (
    <div role="group" aria-label="Categoría">
      <p className="mb-2.5 text-[15px] font-semibold">
        {type === 'expense' ? expenseLabel : '¿De dónde viene?'}
      </p>
      <div className="flex max-h-60 flex-wrap gap-2 overflow-y-auto">
        {visible.map((c) => (
          <Chip
            key={c._id}
            active={c._id === value}
            onClick={() => onChange(c._id === value ? '' : c._id)}
          >
            {c.name}
          </Chip>
        ))}
        {visible.length < options.length && <Chip onClick={() => setShowAll(true)}>Ver todas</Chip>}
      </div>
    </div>
  );
}
