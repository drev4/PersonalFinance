import { format } from 'date-fns';
import { useState } from 'react';
import type React from 'react';
import type { RecurringFrequency, RecurringTransaction } from '../../api/recurring.api';
import { useCategories } from '../../hooks/useCategories';
import {
  useCreateRecurring,
  useDeleteRecurring,
  useUpdateRecurring,
} from '../../hooks/useRecurring';
import { amountToCents, cleanAmount } from '../../lib/amountInput';
import { getApiErrorMessage } from '../../lib/apiError';
import { formatMoney } from '../../lib/formatters';
import type { Account } from '../../types/api';
import { Button } from '../ui/button';
import { Chip } from '../ui/chip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

const UNITS: { id: RecurringFrequency; one: string; many: string }[] = [
  { id: 'daily', one: 'día', many: 'días' },
  { id: 'weekly', one: 'semana', many: 'semanas' },
  { id: 'monthly', one: 'mes', many: 'meses' },
  { id: 'yearly', one: 'año', many: 'años' },
];

/** "Cada mes", "Cada 3 meses" */
export function getFrequencyLabel(frequency: RecurringFrequency, interval: number): string {
  const unit = UNITS.find((u) => u.id === frequency);
  return interval === 1 ? `Cada ${unit?.one}` : `Cada ${interval} ${unit?.many}`;
}

function Field({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}

interface PaymentFormDialogProps {
  /** Without it the dialog creates a new one */
  payment?: RecurringTransaction;
  accounts: Account[];
  onClose: () => void;
}

/** Creates a fixed payment or income, or changes when an existing one repeats. */
export function PaymentFormDialog({
  payment,
  accounts,
  onClose,
}: PaymentFormDialogProps): React.ReactElement {
  const { data: categories = [] } = useCategories();
  const create = useCreateRecurring();
  const update = useUpdateRecurring();
  const remove = useDeleteRecurring();
  const [isStopping, setIsStopping] = useState(false);
  const [form, setForm] = useState({
    type: 'expense' as 'income' | 'expense',
    description: '',
    amount: '',
    accountId: accounts[0]?._id ?? '',
    categoryId: '',
    frequency: payment?.recurring.frequency ?? ('monthly' as RecurringFrequency),
    interval: String(payment?.recurring.interval ?? 1),
    nextDate: payment?.recurring.nextDate.slice(0, 10) ?? format(new Date(), 'yyyy-MM-dd'),
    endDate: payment?.recurring.endDate?.slice(0, 10) ?? '',
  });
  const set = (data: Partial<typeof form>): void => setForm((f) => ({ ...f, ...data }));

  const interval = Number.parseInt(form.interval, 10) || 0;
  const amount = amountToCents(form.amount);
  const account = accounts.find((a) => a._id === form.accountId);
  // The API can change the end date but not remove it
  const needsEndDate = !!payment?.recurring.endDate && !form.endDate;
  const isEndBeforeStart = !!form.endDate && form.endDate < form.nextDate;
  const isValid =
    interval >= 1 &&
    form.nextDate !== '' &&
    !needsEndDate &&
    !isEndBeforeStart &&
    (!!payment || (!!account && amount > 0 && form.description.trim() !== ''));
  const isPending = create.isPending || update.isPending || remove.isPending;
  const error = create.error ?? update.error ?? remove.error;

  function submit(): void {
    if (!isValid || isPending) return;
    const repeat = {
      frequency: form.frequency,
      interval,
      nextDate: form.nextDate,
      endDate: form.endDate || undefined,
    };
    if (payment) {
      update.mutate({ id: payment._id, data: repeat }, { onSuccess: onClose });
    } else if (account) {
      create.mutate(
        {
          ...repeat,
          accountId: account._id,
          type: form.type,
          amount,
          currency: account.currency,
          description: form.description.trim(),
          categoryId: form.categoryId || undefined,
        },
        { onSuccess: onClose },
      );
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{payment ? payment.description : 'Nuevo pago fijo'}</DialogTitle>
          <DialogDescription>
            {payment
              ? formatMoney(payment.amount, payment.currency)
              : 'Se apuntará solo en la fecha que elijas.'}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {!payment && (
            <>
              <div role="group" aria-label="Tipo" className="flex gap-2">
                <Chip
                  active={form.type === 'expense'}
                  onClick={() => set({ type: 'expense', categoryId: '' })}
                >
                  Pago
                </Chip>
                <Chip
                  active={form.type === 'income'}
                  onClick={() => set({ type: 'income', categoryId: '' })}
                >
                  Ingreso
                </Chip>
              </div>
              <Field id="payment-name" label="Nombre">
                <Input
                  id="payment-name"
                  placeholder={form.type === 'expense' ? 'Alquiler, luz, gimnasio…' : 'Nómina…'}
                  autoFocus
                  maxLength={500}
                  value={form.description}
                  onChange={(e) => set({ description: e.target.value })}
                />
              </Field>
              <Field id="payment-amount" label={`Importe (${account?.currency ?? 'EUR'})`}>
                <Input
                  id="payment-amount"
                  inputMode="decimal"
                  placeholder="0"
                  value={form.amount}
                  onChange={(e) => set({ amount: cleanAmount(e.target.value) })}
                />
              </Field>
              <Field id="payment-account" label="Cuenta">
                <Select
                  id="payment-account"
                  value={form.accountId}
                  onChange={(e) => set({ accountId: e.target.value })}
                >
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="payment-category" label="Categoría">
                <Select
                  id="payment-category"
                  value={form.categoryId}
                  onChange={(e) => set({ categoryId: e.target.value })}
                >
                  <option value="">La elige la app</option>
                  {categories
                    .filter((c) => c.type === form.type && c.isActive)
                    .map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                </Select>
              </Field>
            </>
          )}

          <div className="flex gap-3">
            <Field id="payment-interval" label="Cada" className="w-24">
              <Input
                id="payment-interval"
                inputMode="numeric"
                value={form.interval}
                onChange={(e) => set({ interval: e.target.value.replace(/\D/g, '').slice(0, 3) })}
              />
            </Field>
            <div className="flex flex-1 items-end">
              <Select
                aria-label="Unidad"
                value={form.frequency}
                onChange={(e) => set({ frequency: e.target.value as RecurringFrequency })}
              >
                {UNITS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {interval === 1 ? u.one : u.many}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="payment-next" label={payment ? 'Próxima fecha' : 'Primera fecha'}>
              <Input
                id="payment-next"
                type="date"
                value={form.nextDate}
                onChange={(e) => set({ nextDate: e.target.value })}
              />
            </Field>
            <Field id="payment-end" label="Termina (opcional)">
              <Input
                id="payment-end"
                type="date"
                value={form.endDate}
                onChange={(e) => set({ endDate: e.target.value })}
              />
            </Field>
          </div>
          {(needsEndDate || isEndBeforeStart) && (
            <p className="text-[15px] text-danger">
              {needsEndDate
                ? 'La fecha final no se puede quitar. Elige otra más lejana.'
                : 'La fecha final tiene que ser posterior a la próxima.'}
            </p>
          )}
          {payment && (
            <p className="text-[13px] leading-normal text-ink-2">
              Para cambiar el importe, deja de repetirlo y crea uno nuevo.
            </p>
          )}
          {error && (
            <p role="alert" className="text-[15px] font-semibold text-danger">
              {getApiErrorMessage(error)}
            </p>
          )}

          {isStopping && payment ? (
            <div className="rounded-[14px] bg-sunken p-4">
              <p className="mb-3 text-[15px]">
                No se volverá a apuntar. Lo que ya está apuntado se queda.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isPending}
                  onClick={() => remove.mutate(payment._id, { onSuccess: onClose })}
                >
                  Dejar de repetir
                </Button>
                <Button type="button" variant="outline" onClick={() => setIsStopping(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-1">
              <Button type="submit" size="lg" disabled={!isValid || isPending}>
                {isPending ? 'Guardando…' : 'Guardar'}
              </Button>
              {payment && (
                <Button
                  type="button"
                  variant="quiet"
                  className="text-danger"
                  onClick={() => setIsStopping(true)}
                >
                  Dejar de repetir
                </Button>
              )}
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
