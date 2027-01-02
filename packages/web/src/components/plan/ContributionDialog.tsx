import { useState } from 'react';
import type React from 'react';
import { amountToCents, cleanAmount } from '../../lib/amountInput';
import { getApiErrorMessage } from '../../lib/apiError';
import { formatMoney } from '../../lib/formatters';
import { Button } from '../ui/button';
import { Chip } from '../ui/chip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';

interface ContributionDialogProps {
  title: string;
  description: string;
  currency: string;
  /** What the goal or debt needs each month, offered as a shortcut */
  suggested?: number;
  /** What is left after adding the amount */
  getResult: (amount: number) => string;
  submitLabel: string;
  isPending: boolean;
  error: Error | null;
  onSubmit: (amount: number) => void;
  onClose: () => void;
}

/** Asks for one amount: a deposit in a goal or a payment of a debt. */
export function ContributionDialog({
  title,
  description,
  currency,
  suggested = 0,
  getResult,
  submitLabel,
  isPending,
  error,
  onSubmit,
  onClose,
}: ContributionDialogProps): React.ReactElement {
  const [typed, setTyped] = useState('');
  const amount = amountToCents(typed);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (amount > 0 && !isPending) onSubmit(amount);
          }}
        >
          <label htmlFor="contribution" className="mb-1.5 block text-[15px] font-semibold">
            Importe ({currency})
          </label>
          <Input
            id="contribution"
            inputMode="decimal"
            placeholder="0"
            autoFocus
            value={typed}
            onChange={(e) => setTyped(cleanAmount(e.target.value))}
          />
          {suggested > 0 && (
            <Chip
              className="mt-3"
              active={amount === suggested}
              onClick={() => setTyped(cleanAmount((suggested / 100).toFixed(2).replace('.', ',')))}
            >
              {formatMoney(suggested, currency, { decimals: 'auto' })}, lo que toca al mes
            </Chip>
          )}
          <p className="my-4 min-h-6 text-[15px] text-ink-2" aria-live="polite">
            {amount > 0 && getResult(amount)}
          </p>
          {error && (
            <p role="alert" className="mb-4 text-[15px] font-semibold text-danger">
              {getApiErrorMessage(error)}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={amount <= 0 || isPending}>
            {isPending ? 'Guardando…' : submitLabel}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
