import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { PiggyBank } from 'lucide-react';
import { useState } from 'react';
import type React from 'react';
import { GoalCard } from '../../components/goals/GoalCard';
import { GoalDepositDialog } from '../../components/goals/GoalDepositDialog';
import { GoalFormDialog } from '../../components/goals/GoalFormDialog';
import { PlanPage } from '../../components/plan/PlanPage';
import { EmptyState } from '../../components/ui/empty-state';
import { ListRow } from '../../components/ui/list-row';
import { SectionCard } from '../../components/ui/section-card';
import { useGoals } from '../../hooks/useGoals';
import { formatMoney } from '../../lib/formatters';
import { getFreedAmount, sortByDeadline } from '../../lib/goals';
import { getIcon } from '../../lib/icons';
import { monthlyGoalAmount } from '../../lib/monthPlan';
import { useAuthStore } from '../../stores/authStore';
import type { Goal } from '../../types/api';

const COUNT = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];

function getSummary(goals: Goal[], now: Date, currency: string): string {
  const monthly = goals.reduce((sum, goal) => sum + monthlyGoalAmount(goal, now), 0);
  const count = goals.length === 1 ? 'una meta' : `${COUNT[goals.length] ?? goals.length} metas`;
  const preposition = goals.length === 1 ? 'en' : 'entre';
  if (monthly === 0) return `ahorrados ${preposition} ${count}.`;
  const amount = formatMoney(monthly, currency, { decimals: 'never' });
  return `ahorrados. Te tocan ${amount} al mes ${preposition} ${count}.`;
}

export default function GoalsPage(): React.ReactElement {
  const currency = useAuthStore((s) => s.user?.baseCurrency) ?? 'EUR';
  const goals = useGoals();
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [deposit, setDeposit] = useState<Goal | null>(null);

  const now = new Date();
  const all = (goals.data ?? []).filter((goal) => goal.isActive);
  const current = sortByDeadline(all.filter((goal) => !goal.isCompleted));
  const completed = all.filter((goal) => goal.isCompleted);
  const freed = getFreedAmount(current, now);

  return (
    <PlanPage
      action={{ label: 'Nueva meta', onClick: () => setIsCreating(true) }}
      headline={
        current.length > 0
          ? {
              value: formatMoney(
                current.reduce((sum, goal) => sum + goal.currentAmount, 0),
                currency,
                { decimals: 'auto' },
              ),
              text: getSummary(current, now, currency),
            }
          : undefined
      }
      isLoading={goals.isPending}
      isError={goals.isError}
      onRetry={() => void goals.refetch()}
    >
      <div className="grid gap-3 sm:gap-5">
        {current.length > 0 ? (
          <ul className="grid gap-3">
            {current.map((goal) => (
              <GoalCard
                key={goal._id}
                goal={goal}
                currency={currency}
                onDeposit={() => setDeposit(goal)}
                onEdit={() => setEditing(goal)}
              />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<PiggyBank className="h-8 w-8" aria-hidden="true" />}
            title={
              completed.length > 0 ? 'Has completado todas tus metas' : 'Todavía no tienes metas'
            }
            description="Ponle importe y fecha a lo que quieres y verás cuánto apartar cada mes."
            action={{ label: 'Crear meta', onClick: () => setIsCreating(true) }}
          />
        )}

        {freed && (
          <p className="rounded-card bg-accent-soft p-[18px] text-[15px] leading-normal sm:px-6 sm:py-5">
            <b className="font-semibold">
              Cuando completes «{freed.first.name}», quedarán libres{' '}
              {formatMoney(freed.amount, currency, { decimals: 'never' })} al mes.
            </b>{' '}
            Si los pasas a «{freed.next.name}», lo tendrás en{' '}
            {format(freed.nextEnd, "MMMM 'de' yyyy", { locale: es })}.
          </p>
        )}

        {completed.length > 0 && (
          <SectionCard title="Completadas">
            {completed.map((goal) => (
              <ListRow
                key={goal._id}
                icon={getIcon(goal.icon, PiggyBank)}
                name={goal.name}
                value={formatMoney(goal.currentAmount, currency, { decimals: 'auto' })}
                muted
                onClick={() => setEditing(goal)}
              />
            ))}
          </SectionCard>
        )}
      </div>

      <GoalFormDialog open={isCreating} onOpenChange={setIsCreating} />
      {editing && (
        <GoalFormDialog goal={editing} open onOpenChange={(open) => !open && setEditing(null)} />
      )}
      {deposit && (
        <GoalDepositDialog goal={deposit} currency={currency} onClose={() => setDeposit(null)} />
      )}
    </PlanPage>
  );
}
