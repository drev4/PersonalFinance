import type React from 'react';
import { usePayDebt } from '../../hooks/useDebts';
import { formatMoney } from '../../lib/formatters';
import type { Debt } from '../../types/api';
import { ContributionDialog } from '../plan/ContributionDialog';

interface DebtPaymentDialogProps {
  debt: Debt;
  onClose: () => void;
}

export function DebtPaymentDialog({ debt, onClose }: DebtPaymentDialogProps): React.ReactElement {
  const pay = usePayDebt();
  const money = (cents: number): string => formatMoney(cents, debt.currency, { decimals: 'auto' });

  return (
    <ContributionDialog
      title={`Registrar un pago de ${debt.name}`}
      description={`Faltan ${money(debt.currentBalance)} de ${money(debt.originalAmount)}.`}
      currency={debt.currency}
      suggested={Math.min(debt.minimumPayment, debt.currentBalance)}
      getResult={(amount) => {
        const left = debt.currentBalance - amount;
        return left > 0 ? `Faltarán ${money(left)}.` : 'Con esto terminas la deuda.';
      }}
      submitLabel="Registrar pago"
      isPending={pay.isPending}
      error={pay.error}
      onSubmit={(amount) => pay.mutate({ id: debt._id, amount }, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}
