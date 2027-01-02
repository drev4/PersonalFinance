import type React from 'react';
import { useDepositGoal } from '../../hooks/useGoals';
import { formatMoney } from '../../lib/formatters';
import { monthlyGoalAmount } from '../../lib/monthPlan';
import type { Goal } from '../../types/api';
import { ContributionDialog } from '../plan/ContributionDialog';

interface GoalDepositDialogProps {
  goal: Goal;
  currency: string;
  onClose: () => void;
}

export function GoalDepositDialog({
  goal,
  currency,
  onClose,
}: GoalDepositDialogProps): React.ReactElement {
  const deposit = useDepositGoal();
  const money = (cents: number): string => formatMoney(cents, currency, { decimals: 'auto' });

  return (
    <ContributionDialog
      title={`Aportar a ${goal.name}`}
      description={`Llevas ${money(goal.currentAmount)} de ${money(goal.targetAmount)}.`}
      currency={currency}
      suggested={monthlyGoalAmount(goal, new Date())}
      getResult={(amount) => {
        const left = goal.targetAmount - goal.currentAmount - amount;
        return left > 0 ? `Te faltarán ${money(left)}.` : 'Con esto completas la meta.';
      }}
      submitLabel="Aportar"
      isPending={deposit.isPending}
      error={deposit.error}
      onSubmit={(amount) => deposit.mutate({ id: goal._id, amount }, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}
