import { Repeat, Tag } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import type { CategoryRule } from '../../api/categoryRules.api';
import { PlanPage } from '../../components/plan/PlanPage';
import { RuleFormDialog } from '../../components/settings/RuleFormDialog';
import { EmptyState } from '../../components/ui/empty-state';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import { Switch } from '../../components/ui/switch';
import { useCategories } from '../../hooks/useCategories';
import { useCategoryRules, useUpdateCategoryRule } from '../../hooks/useCategoryRules';
import { getApiErrorMessage } from '../../lib/apiError';
import { getIcon } from '../../lib/icons';

export default function CategoryRulesPage(): React.ReactElement {
  const rules = useCategoryRules();
  const categories = useCategories();
  const update = useUpdateCategoryRule();
  const [form, setForm] = useState<CategoryRule | 'new' | null>(null);

  const all = rules.data ?? [];
  const sections = [
    { title: 'Activas', rules: all.filter((r) => r.isActive) },
    { title: 'En pausa', rules: all.filter((r) => !r.isActive) },
  ].filter((section) => section.rules.length > 0);

  function renderRule(rule: CategoryRule): React.ReactElement {
    const category = categories.data?.find((c) => c._id === rule.categoryId);
    const name = category?.name ?? 'Categoría eliminada';
    return (
      <li key={rule._id} className="flex items-center gap-4">
        <ListRow
          icon={getIcon(category?.icon, Tag)}
          name={name}
          meta={`${rule.keywords.join(', ')}${rule.priority > 0 ? ` · Prioridad ${rule.priority}` : ''}`}
          fullMeta
          muted={!rule.isActive}
          onClick={() => setForm(rule)}
        />
        <Switch
          checked={rule.isActive}
          disabled={update.isPending}
          aria-label={`Clasificar en ${name}: ${rule.keywords.join(', ')}`}
          onCheckedChange={(isActive) => update.mutate({ id: rule._id, data: { isActive } })}
        />
      </li>
    );
  }

  return (
    <PlanPage
      title="Categorías automáticas"
      subtitle="Clasifica solos los comercios que se repiten"
      back={{ to: '/settings', label: 'Ajustes' }}
      action={{ label: 'Nueva regla', onClick: () => setForm('new') }}
      hideMobileAction={all.length === 0}
      isLoading={rules.isPending || categories.isPending}
      isError={rules.isError || categories.isError}
      onRetry={() => {
        void rules.refetch();
        void categories.refetch();
      }}
    >
      {update.isError && (
        <p role="alert" className="mb-4 text-[15px] font-semibold text-danger">
          {getApiErrorMessage(update.error)}
        </p>
      )}
      {all.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-8 w-8" aria-hidden="true" />}
          title="Todavía no hay reglas"
          description="Di qué palabras lleva un comercio y sus movimientos tendrán categoría sin que hagas nada."
          action={{ label: 'Nueva regla', onClick: () => setForm('new') }}
        />
      ) : (
        <div className="grid max-w-3xl gap-3 sm:gap-5">
          {sections.map((section) => (
            <SectionCard key={section.title} title={section.title}>
              <ul>{section.rules.map(renderRule)}</ul>
            </SectionCard>
          ))}
        </div>
      )}
      {form && (
        <RuleFormDialog
          rule={form === 'new' ? undefined : form}
          categories={categories.data ?? []}
          onClose={() => setForm(null)}
        />
      )}
    </PlanPage>
  );
}
