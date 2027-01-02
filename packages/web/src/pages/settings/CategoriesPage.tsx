import { Tag } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { PlanPage } from '../../components/plan/PlanPage';
import { CategoryFormDialog } from '../../components/settings/CategoryFormDialog';
import { Chip } from '../../components/ui/chip';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import { useCategoryTree, type CategoryNode } from '../../hooks/useCategories';
import { getIcon } from '../../lib/icons';
import type { Category } from '../../types/api';

const SECTIONS: { type: Category['type']; title: string; empty: string }[] = [
  { type: 'expense', title: 'Gastos', empty: 'No tienes categorías de gasto.' },
  { type: 'income', title: 'Ingresos', empty: 'No tienes categorías de ingreso.' },
];

interface FormState {
  category?: Category;
  type: Category['type'];
  parentId?: string;
}

export default function CategoriesPage(): React.ReactElement {
  const { data: tree = [], isPending, isError, refetch } = useCategoryTree();
  const [form, setForm] = useState<FormState | null>(null);
  const edit = (category: Category): void => setForm({ category, type: category.type });

  function renderCategory(category: CategoryNode): React.ReactElement {
    return (
      <li key={category._id}>
        <ListRow
          icon={getIcon(category.icon, Tag)}
          name={category.name}
          value="Editar"
          tone="action"
          onClick={() => edit(category)}
        />
        <div
          role="group"
          aria-label={`Subcategorías de ${category.name}`}
          className="-mt-1 flex flex-wrap gap-2 pb-3 pl-14"
        >
          {category.children?.map((child) => (
            <Chip
              key={child._id}
              aria-pressed={undefined}
              aria-label={`Editar ${child.name}`}
              className="min-h-9 px-3.5"
              onClick={() => edit(child)}
            >
              {child.name}
            </Chip>
          ))}
          <button
            type="button"
            aria-label={`Añadir subcategoría a ${category.name}`}
            onClick={() => setForm({ type: category.type, parentId: category._id })}
            className="min-h-9 rounded-pill px-1 text-[13px] font-semibold text-accent hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent"
          >
            Añadir subcategoría
          </button>
        </div>
      </li>
    );
  }

  return (
    <PlanPage
      title="Tus categorías"
      subtitle="Para saber en qué se va el dinero"
      back={{ to: '/settings', label: 'Ajustes' }}
      isLoading={isPending}
      isError={isError}
      onRetry={() => void refetch()}
    >
      <div className="grid items-start gap-3 lg:grid-cols-2 lg:gap-5">
        {SECTIONS.map(({ type, title, empty }) => {
          const categories = tree.filter((c) => c.type === type);
          return (
            <SectionCard
              key={type}
              title={title}
              action={{ label: 'Nueva', onClick: () => setForm({ type }) }}
            >
              {categories.length > 0 ? (
                <ul>{categories.map(renderCategory)}</ul>
              ) : (
                <p className="py-2 text-[15px] text-ink-2">{empty}</p>
              )}
            </SectionCard>
          );
        })}
      </div>
      {form && <CategoryFormDialog {...form} tree={tree} onClose={() => setForm(null)} />}
    </PlanPage>
  );
}
