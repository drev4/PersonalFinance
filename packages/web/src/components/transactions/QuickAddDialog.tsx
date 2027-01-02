import * as DialogPrimitive from '@radix-ui/react-dialog';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { Link } from 'react-router-dom';
import { useAccounts } from '../../hooks/useAccounts';
import { useMonthlyBudgetItems } from '../../hooks/useBudgets';
import { useCategories } from '../../hooks/useCategories';
import {
  useCreateTransaction,
  useCreateTransfer,
  useTransactions,
} from '../../hooks/useTransactions';
import { amountToCents, cleanAmount } from '../../lib/amountInput';
import { getApiErrorMessage } from '../../lib/apiError';
import { formatMoney, isLiabilityType } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { useUiStore, type AddKind } from '../../stores/uiStore';
import type { Account, BudgetItemProgress } from '../../types/api';
import { Button } from '../ui/button';
import { Chip } from '../ui/chip';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

const KINDS: { id: AddKind; label: string; save: string }[] = [
  { id: 'expense', label: 'Gasto', save: 'Guardar gasto' },
  { id: 'income', label: 'Ingreso', save: 'Guardar ingreso' },
  { id: 'transfer', label: 'Traspaso', save: 'Guardar traspaso' },
];

const SUGGESTED_CATEGORIES = 5;

function currencySymbol(currency: string): string {
  return (
    new Intl.NumberFormat('es-ES', { style: 'currency', currency })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? currency
  );
}

interface BudgetHintProps {
  item: BudgetItemProgress;
  amount: number;
  currency: string;
}

/** What the category's budget looks like once this expense is saved. */
function BudgetHint({ item, amount, currency }: BudgetHintProps): React.ReactElement {
  const left = item.remaining - amount;
  const money = formatMoney(Math.abs(left), currency, { decimals: 'auto' });
  const tone =
    left < 0
      ? 'bg-danger-soft text-danger'
      : left < item.budgeted * 0.2
        ? 'bg-warn-soft text-warn'
        : 'bg-accent-soft text-accent';

  return (
    <p role="status" className={cn('rounded-[14px] px-4 py-3 text-[15px] font-semibold', tone)}>
      {left < 0
        ? `Te pasarás ${money} en ${item.categoryName} este mes`
        : `Te quedarán ${money} en ${item.categoryName} este mes`}
    </p>
  );
}

interface AccountChipsProps {
  label: string;
  accounts: Account[];
  value: string;
  onChange: (id: string) => void;
}

function AccountChips({ label, accounts, value, onChange }: AccountChipsProps): React.ReactElement {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2.5 text-[15px] font-semibold">{label}</p>
      <div className="flex flex-wrap gap-2">
        {accounts.map((a) => (
          <Chip key={a._id} active={a._id === value} onClick={() => onChange(a._id)}>
            {a.name}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function QuickAddForm({ initialKind }: { initialKind: AddKind }): React.ReactElement {
  const close = useUiStore((s) => s.closeAdd);
  const { data: allAccounts } = useAccounts();
  const { data: categories = [] } = useCategories();
  const { data: recent } = useTransactions({ page: 1, limit: 100 });
  const budgetItems = useMonthlyBudgetItems();
  const createTransaction = useCreateTransaction();
  const createTransfer = useCreateTransfer();

  const today = format(new Date(), 'yyyy-MM-dd');
  const [kind, setKind] = useState(initialKind);
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [chosenAccountId, setAccountId] = useState('');
  const [chosenToAccountId, setToAccountId] = useState('');
  const [rate, setRate] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [open, setOpen] = useState<'date' | 'account' | null>(null);
  const [showNote, setShowNote] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => amountRef.current?.focus(), []);

  const accounts = useMemo(() => (allAccounts ?? []).filter((a) => a.isActive), [allAccounts]);
  const history = useMemo(() => recent?.data ?? [], [recent]);

  // The account used last, as most movements repeat it
  const account =
    accounts.find((a) => a._id === chosenAccountId) ??
    accounts.find((a) => a._id === history[0]?.accountId) ??
    accounts.find((a) => !isLiabilityType(a.type)) ??
    accounts[0];
  const destinations = accounts.filter((a) => a._id !== account?._id);
  const toAccount = destinations.find((a) => a._id === chosenToAccountId) ?? destinations[0];
  const needsRate =
    kind === 'transfer' && !!account && !!toAccount && account.currency !== toAccount.currency;

  // Most used first
  const kindCategories = useMemo(() => {
    const uses = new Map<string, number>();
    for (const tx of history) {
      if (tx.categoryId) uses.set(tx.categoryId, (uses.get(tx.categoryId) ?? 0) + 1);
    }
    return categories
      .filter((c) => c.type === kind && c.isActive)
      .sort((a, b) => (uses.get(b._id) ?? 0) - (uses.get(a._id) ?? 0));
  }, [categories, history, kind]);
  const category = kindCategories.find((c) => c._id === categoryId);
  const visibleCategories = showAllCategories
    ? kindCategories
    : kindCategories.filter((c, i) => i < SUGGESTED_CATEGORIES || c === category);

  const cents = amountToCents(amount);
  const currency = account?.currency ?? 'EUR';
  const budgetItem =
    kind === 'expense' && date.slice(0, 7) === today.slice(0, 7)
      ? budgetItems.find((item) => item.categoryId === category?._id)
      : undefined;
  const isPending = createTransaction.isPending || createTransfer.isPending;
  const current = KINDS.find((k) => k.id === kind) ?? KINDS[0]!;

  function handleSubmit(e: React.FormEvent): void {
    e.preventDefault();
    if (isPending || !account) return;
    if (cents <= 0) {
      setError('Escribe el importe.');
      amountRef.current?.focus();
      return;
    }
    if (!date) {
      setError('Elige la fecha.');
      return;
    }

    setError(null);
    const callbacks = {
      onSuccess: close,
      onError: (err: Error) => setError(getApiErrorMessage(err)),
    };
    const description = note.trim();

    if (kind === 'transfer') {
      const exchangeRate = Number(rate.replace(',', '.'));
      if (!toAccount) return;
      if (needsRate && !(exchangeRate > 0)) {
        setError('Escribe el tipo de cambio.');
        return;
      }
      createTransfer.mutate(
        {
          fromAccountId: account._id,
          toAccountId: toAccount._id,
          amount: cents,
          date,
          description: description || 'Traspaso',
          ...(needsRate && { exchangeRate }),
        },
        callbacks,
      );
      return;
    }

    createTransaction.mutate(
      {
        accountId: account._id,
        type: kind,
        amount: cents,
        currency,
        date,
        description: description || category?.name || current.label,
        categoryId: category?._id,
      },
      callbacks,
    );
  }

  const missing = !allAccounts
    ? null
    : accounts.length === 0
      ? 'Para apuntar un movimiento necesitas una cuenta.'
      : kind === 'transfer' && accounts.length < 2
        ? 'Para hacer un traspaso necesitas dos cuentas.'
        : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Tipo de movimiento"
          className="flex rounded-pill bg-sunken p-1 text-[15px] font-semibold"
        >
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={k.id === kind}
              onClick={() => {
                setKind(k.id);
                setError(null);
              }}
              className={cn(
                'min-h-10 rounded-pill px-3 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent sm:px-[18px]',
                k.id === kind ? 'bg-surface text-ink' : 'text-ink-2',
              )}
            >
              {k.label}
            </button>
          ))}
        </div>
        <DialogPrimitive.Close asChild>
          <Button variant="quiet" size="inline">
            Cerrar
          </Button>
        </DialogPrimitive.Close>
      </div>

      {missing ? (
        <div className="py-6 text-center">
          <p className="mb-4 text-lg">{missing}</p>
          <Button asChild>
            <Link to="/accounts" onClick={close}>
              Ir a Cuentas
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <label className="flex cursor-text items-center justify-center gap-3 py-2 font-display text-[52px] font-bold leading-[1.05] tracking-[-0.035em] sm:text-[64px]">
            {/* The hidden copy gives the field the width of what is typed */}
            <span className="grid min-w-0">
              <span
                aria-hidden="true"
                className="invisible col-start-1 row-start-1 whitespace-pre pr-1"
              >
                {amount || '0'}
              </span>
              <input
                ref={amountRef}
                value={amount}
                onChange={(e) => setAmount(cleanAmount(e.target.value).slice(0, 12))}
                inputMode="decimal"
                autoComplete="off"
                size={1}
                aria-label="Importe"
                placeholder="0"
                aria-invalid={error !== null && cents <= 0}
                className="col-start-1 row-start-1 w-full min-w-0 bg-transparent caret-accent outline-none placeholder:text-ink-2 placeholder:opacity-60"
              />
            </span>
            <span className="text-ink-2">{currencySymbol(currency)}</span>
          </label>

          {kind === 'transfer' ? (
            <>
              <AccountChips
                label="Desde"
                accounts={accounts}
                value={account?._id ?? ''}
                onChange={setAccountId}
              />
              <AccountChips
                label="A"
                accounts={destinations}
                value={toAccount?._id ?? ''}
                onChange={setToAccountId}
              />
              {needsRate && (
                <div>
                  <Label htmlFor="quick-add-rate" className="mb-2 block">
                    Cuántos {toAccount.currency} es 1 {account.currency}
                  </Label>
                  <Input
                    id="quick-add-rate"
                    value={rate}
                    inputMode="decimal"
                    onChange={(e) => setRate(e.target.value.replace(/[^\d.,]/g, ''))}
                  />
                </div>
              )}
            </>
          ) : (
            kindCategories.length > 0 && (
              <div role="group" aria-label="Categoría">
                <p className="mb-2.5 text-[15px] font-semibold">
                  {kind === 'expense' ? '¿En qué?' : '¿De dónde viene?'}
                </p>
                <div className="flex max-h-60 flex-wrap gap-2 overflow-y-auto">
                  {visibleCategories.map((c) => (
                    <Chip
                      key={c._id}
                      active={c === category}
                      onClick={() => setCategoryId(c === category ? '' : c._id)}
                    >
                      {c.name}
                    </Chip>
                  ))}
                  {visibleCategories.length < kindCategories.length && (
                    <Chip onClick={() => setShowAllCategories(true)}>Ver todas</Chip>
                  )}
                </div>
              </div>
            )
          )}

          {budgetItem && cents > 0 && (
            <BudgetHint item={budgetItem} amount={cents} currency={currency} />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Chip
              aria-expanded={open === 'date'}
              onClick={() => setOpen(open === 'date' ? null : 'date')}
            >
              {date === today || !date
                ? 'Hoy'
                : format(new Date(`${date}T12:00:00`), "d 'de' MMMM", { locale: es })}
            </Chip>
            {kind !== 'transfer' && account && (
              <Chip
                aria-expanded={open === 'account'}
                onClick={() => setOpen(open === 'account' ? null : 'account')}
              >
                {account.name}
              </Chip>
            )}
            {!showNote && (
              <Button
                type="button"
                variant="quiet"
                size="inline"
                className="ml-auto"
                onClick={() => setShowNote(true)}
              >
                Añadir nota
              </Button>
            )}
          </div>

          {open === 'date' && (
            <Input
              type="date"
              aria-label="Fecha"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          )}
          {open === 'account' && kind !== 'transfer' && (
            <AccountChips
              label="Cuenta"
              accounts={accounts}
              value={account?._id ?? ''}
              onChange={(id) => {
                setAccountId(id);
                setOpen(null);
              }}
            />
          )}
          {showNote && (
            <Input
              autoFocus
              aria-label="Nota"
              placeholder="Comercio o nota"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          )}

          {error && (
            <p role="alert" className="text-[15px] font-semibold text-danger">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={isPending || !account}>
            {isPending ? 'Guardando…' : current.save}
          </Button>
        </>
      )}
    </form>
  );
}

/** "Añadir": amount and category, the rest is filled in. Opened from anywhere with `openAdd`. */
export function QuickAddDialog(): React.ReactElement {
  const addKind = useUiStore((s) => s.addKind);
  const close = useUiStore((s) => s.closeAdd);

  return (
    <Dialog open={addKind !== null} onOpenChange={(isOpen) => !isOpen && close()}>
      <DialogContent hideClose aria-describedby={undefined} className="max-w-[520px] p-5 sm:px-7">
        <DialogTitle className="sr-only">Añadir movimiento</DialogTitle>
        {addKind && <QuickAddForm initialKind={addKind} />}
      </DialogContent>
    </Dialog>
  );
}
