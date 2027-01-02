import { useState } from 'react';
import type React from 'react';
import { useCreateRecurring } from '../../hooks/useRecurring';
import { getApiErrorMessage } from '../../lib/apiError';
import { getDayLabel } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import { nextRepeat, type RepeatFrequency } from '../../lib/period';
import type { Transaction } from '../../types/api';
import { Button } from '../ui/button';
import { Chip } from '../ui/chip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

const FREQUENCIES: { id: RepeatFrequency; label: string }[] = [
  { id: 'weekly', label: 'Cada semana' },
  { id: 'monthly', label: 'Cada mes' },
  { id: 'yearly', label: 'Cada año' },
];

interface RepeatDialogProps {
  transaction: Transaction & { type: 'income' | 'expense' };
  onClose: () => void;
}

/** Turns a movement that already happened into a fixed payment. */
export function RepeatDialog({ transaction: tx, onClose }: RepeatDialogProps): React.ReactElement {
  const [frequency, setFrequency] = useState<RepeatFrequency>('monthly');
  const createRecurring = useCreateRecurring();
  const nextDate = nextRepeat(tx.date, frequency);

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>¿Cada cuánto se repite?</DialogTitle>
          <DialogDescription>
            {tx.description}, {formatMoney(tx.amount, tx.currency)}
          </DialogDescription>
        </DialogHeader>
        <div role="group" aria-label="Frecuencia" className="flex flex-wrap gap-2">
          {FREQUENCIES.map(({ id, label }) => (
            <Chip key={id} active={id === frequency} onClick={() => setFrequency(id)}>
              {label}
            </Chip>
          ))}
        </div>
        <p className="my-5 text-[15px] text-ink-2">
          La próxima vez se apuntará solo: {getDayLabel(nextDate, { weekday: true }).toLowerCase()}.
        </p>
        {createRecurring.isError && (
          <p role="alert" className="mb-4 text-[15px] font-semibold text-danger">
            {getApiErrorMessage(createRecurring.error)}
          </p>
        )}
        <Button
          size="lg"
          className="w-full"
          disabled={createRecurring.isPending}
          onClick={() =>
            createRecurring.mutate(
              {
                accountId: tx.accountId,
                type: tx.type,
                amount: tx.amount,
                currency: tx.currency,
                description: tx.description,
                categoryId: tx.categoryId,
                tags: tx.tags,
                frequency,
                nextDate,
              },
              { onSuccess: onClose },
            )
          }
        >
          {createRecurring.isPending
            ? 'Guardando…'
            : tx.type === 'expense'
              ? 'Guardar pago fijo'
              : 'Guardar ingreso fijo'}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
