import { CURRENCIES } from '@finanzas/shared';
import { format } from 'date-fns';
import { useState } from 'react';
import type React from 'react';
import { useAddDividend } from '../../hooks/useHoldings';
import { amountToCents, cleanAmount } from '../../lib/amountInput';
import { getApiErrorMessage } from '../../lib/apiError';
import { getHoldingName } from '../../lib/portfolio';
import type { HoldingWithValue, IncomeType } from '../../types/api';
import { Button } from '../ui/button';
import { Chip } from '../ui/chip';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

interface IncomeDialogProps {
  holdings: HoldingWithValue[];
  /** The one it starts with */
  holding?: HoldingWithValue;
  onClose: () => void;
}

const LABEL = 'mb-1.5 block text-[15px] font-semibold';

/** Records a dividend or staking reward of a holding. */
export function IncomeDialog({
  holdings,
  holding = holdings[0],
  onClose,
}: IncomeDialogProps): React.ReactElement {
  const addDividend = useAddDividend();
  const [holdingId, setHoldingId] = useState(holding?._id ?? '');
  const [type, setType] = useState<IncomeType>(
    holding?.assetType === 'crypto' ? 'staking' : 'dividend',
  );
  const [typed, setTyped] = useState('');
  const [currency, setCurrency] = useState(holding?.currency ?? 'EUR');
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [notes, setNotes] = useState('');
  const amount = amountToCents(typed);
  const canSave = holdingId !== '' && amount > 0 && date !== '' && !addDividend.isPending;

  function chooseHolding(id: string): void {
    setHoldingId(id);
    const chosen = holdings.find((h) => h._id === id);
    if (!chosen) return;
    setCurrency(chosen.currency);
    setType(chosen.assetType === 'crypto' ? 'staking' : 'dividend');
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Apuntar ingreso</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSave) return;
            addDividend.mutate(
              {
                holdingId,
                data: { type, amount, currency, date, notes: notes.trim() || undefined },
              },
              { onSuccess: onClose },
            );
          }}
        >
          <div>
            <label htmlFor="income-holding" className={LABEL}>
              Inversión
            </label>
            <Select
              id="income-holding"
              value={holdingId}
              onChange={(e) => chooseHolding(e.target.value)}
            >
              {holdings.map((h) => (
                <option key={h._id} value={h._id}>
                  {getHoldingName(h)}
                </option>
              ))}
            </Select>
          </div>
          <div role="group" aria-label="Tipo de ingreso" className="flex gap-2">
            <Chip active={type === 'dividend'} onClick={() => setType('dividend')}>
              Dividendo
            </Chip>
            <Chip active={type === 'staking'} onClick={() => setType('staking')}>
              Staking
            </Chip>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
            <div>
              <label htmlFor="income-amount" className={LABEL}>
                Importe
              </label>
              <Input
                id="income-amount"
                inputMode="decimal"
                placeholder="0"
                autoFocus
                value={typed}
                onChange={(e) => setTyped(cleanAmount(e.target.value))}
              />
            </div>
            <div>
              <label htmlFor="income-currency" className={LABEL}>
                Divisa
              </label>
              <Select
                id="income-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label htmlFor="income-date" className={LABEL}>
              Fecha
            </label>
            <Input
              id="income-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="income-notes" className={LABEL}>
              Notas (opcional)
            </label>
            <Input
              id="income-notes"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {addDividend.isError && (
            <p role="alert" className="text-[15px] font-semibold text-danger">
              {getApiErrorMessage(addDividend.error)}
            </p>
          )}
          <Button type="submit" size="lg" disabled={!canSave}>
            {addDividend.isPending ? 'Guardando…' : 'Guardar ingreso'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
