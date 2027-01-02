import { useState } from 'react';
import type React from 'react';
import { Link } from 'react-router-dom';
import { useAccounts } from '../../hooks/useAccounts';
import { useCategories } from '../../hooks/useCategories';
import { useCategoryRules, useCreateCategoryRule } from '../../hooks/useCategoryRules';
import { useRecurring } from '../../hooks/useRecurring';
import { useDeleteTransaction, useUpdateTransaction } from '../../hooks/useTransactions';
import { getApiErrorMessage } from '../../lib/apiError';
import { getDayLabel } from '../../lib/days';
import { formatMoney, getSignedAmount, getTransactionTypeLabel } from '../../lib/formatters';
import type { Transaction } from '../../types/api';
import { Button } from '../ui/button';
import { CategoryChips } from './CategoryChips';
import { DeleteConfirmDialog } from './DeleteConfirmDialog';
import { RepeatDialog } from './RepeatDialog';
import { TransactionFormDialog } from './TransactionFormDialog';

type Classifiable = Transaction & { type: 'income' | 'expense' };

/** Transfers and adjustments are neither spending nor income, so they have no category. */
export function isClassifiable(tx: Transaction): tx is Classifiable {
  return (tx.type === 'income' || tx.type === 'expense') && !tx.transferToAccountId;
}

const MAX_KEYWORD = 100;

interface ClassifierProps {
  tx: Classifiable;
  hasNext: boolean;
  onSaved: () => void;
}

function Classifier({ tx, hasNext, onSaved }: ClassifierProps): React.ReactElement {
  const [categoryId, setCategoryId] = useState(tx.categoryId ?? '');
  const [always, setAlways] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const { data: categories = [] } = useCategories();
  const { data: rules = [] } = useCategoryRules();
  const updateTransaction = useUpdateTransaction();
  const createRule = useCreateCategoryRule();

  const category = categories.find((c) => c._id === categoryId);
  const keyword = tx.description.trim().slice(0, MAX_KEYWORD);
  // The API sorts the rules by priority and applies the first that matches
  const matching = rules.filter(
    (rule) =>
      rule.isActive &&
      rule.keywords.some((k) => tx.description.toLowerCase().includes(k.toLowerCase())),
  );
  const isCovered = matching[0]?.categoryId === categoryId;
  const isChanged = categoryId !== '' && categoryId !== tx.categoryId;
  const needsRule = always && category !== undefined && !isCovered;

  async function handleSave(): Promise<void> {
    setError(null);
    setIsSaving(true);
    try {
      // The rule goes first: once the movement is saved, the panel moves on to the next one
      if (needsRule) {
        await createRule.mutateAsync({
          categoryId,
          keywords: [keyword],
          priority: matching[0] ? matching[0].priority + 1 : 0,
        });
      }
      if (isChanged) await updateTransaction.mutateAsync({ id: tx._id, data: { categoryId } });
      setAlways(false);
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div>
      <CategoryChips
        type={tx.type}
        value={categoryId}
        // A category can be changed but not removed, so a second tap keeps it
        onChange={(id) => setCategoryId(id || (tx.categoryId ?? ''))}
        expenseLabel="¿En qué lo gastaste?"
      />

      {category && !isCovered && (
        <label className="mt-[18px] flex cursor-pointer items-start gap-3 rounded-[14px] bg-ground p-3.5 text-[15px]">
          <input
            type="checkbox"
            checked={always}
            onChange={(e) => setAlways(e.target.checked)}
            className="h-[22px] w-[22px] shrink-0 accent-[var(--color-accent)]"
          />
          Poner siempre «{category.name}» a los {tx.type === 'expense' ? 'cobros' : 'ingresos'} de «
          {keyword}»
        </label>
      )}

      {error && (
        <p role="alert" className="mt-4 text-[15px] font-semibold text-danger">
          {error}
        </p>
      )}

      {(!tx.categoryId || isChanged || needsRule) && (
        <Button
          size="lg"
          className="mt-[18px] w-full"
          disabled={isSaving || (!isChanged && !needsRule)}
          onClick={() => void handleSave()}
        >
          {isSaving ? 'Guardando…' : hasNext ? 'Guardar y ver el siguiente' : 'Guardar'}
        </Button>
      )}
    </div>
  );
}

interface TransactionPanelProps {
  transaction: Transaction;
  /** Another movement without a category comes after this one */
  hasNext: boolean;
  onSaved: () => void;
  onDeleted: () => void;
}

/** Detail of a movement: classify it, edit it, make it repeat or delete it. */
export function TransactionPanel({
  transaction: tx,
  hasNext,
  onSaved,
  onDeleted,
}: TransactionPanelProps): React.ReactElement {
  const [dialog, setDialog] = useState<'edit' | 'repeat' | 'delete' | null>(null);
  const { data: accounts = [] } = useAccounts();
  const { data: recurring = [] } = useRecurring();
  const deleteTransaction = useDeleteTransaction();

  const accountName = (id: string | undefined): string =>
    accounts.find((a) => a._id === id)?.name ?? '—';
  const repeats = recurring.some(
    (t) =>
      t.accountId === tx.accountId && t.amount === tx.amount && t.description === tx.description,
  );

  const details: [string, string][] = [
    ['Fecha', getDayLabel(tx.date, { weekday: true })],
    ['Cuenta', accountName(tx.accountId)],
  ];
  if (!isClassifiable(tx)) details.unshift(['Tipo', getTransactionTypeLabel(tx)]);
  if (tx.transferToAccountId) {
    details.push([tx.type === 'transfer' ? 'Hacia' : 'Desde', accountName(tx.transferToAccountId)]);
  }
  if (tx.tags.length > 0) details.push(['Etiquetas', tx.tags.join(', ')]);

  return (
    <div>
      <h2 className="text-lg font-semibold leading-snug [overflow-wrap:anywhere] lg:text-[15px]">
        {tx.description}
      </h2>
      <p className="mb-[18px] font-display text-[52px] font-bold leading-[1.15] tracking-[-0.035em] lg:text-[40px] lg:leading-[1.2] lg:tracking-[-0.03em]">
        {formatMoney(getSignedAmount(tx), tx.currency, { sign: true })}
      </p>

      {isClassifiable(tx) && <Classifier tx={tx} hasNext={hasNext} onSaved={onSaved} />}

      <dl className="mb-3 mt-[22px] grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 border-t border-line pt-[18px] text-[15px]">
        {details.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-ink-2">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="-mx-2 flex justify-between">
        {isClassifiable(tx) && (
          <>
            <Button variant="quiet" size="inline" onClick={() => setDialog('edit')}>
              Editar
            </Button>
            {repeats ? (
              <Button variant="quiet" size="inline" asChild>
                <Link to="/transactions/recurring">Ver pago fijo</Link>
              </Button>
            ) : (
              <Button variant="quiet" size="inline" onClick={() => setDialog('repeat')}>
                Se repite
              </Button>
            )}
          </>
        )}
        <Button
          variant="quiet"
          size="inline"
          className="text-danger"
          onClick={() => setDialog('delete')}
        >
          Borrar
        </Button>
      </div>

      {isClassifiable(tx) && (
        <TransactionFormDialog
          type={tx.type}
          transaction={tx}
          open={dialog === 'edit'}
          onOpenChange={(isOpen) => setDialog(isOpen ? 'edit' : null)}
        />
      )}
      {dialog === 'repeat' && isClassifiable(tx) && (
        <RepeatDialog transaction={tx} onClose={() => setDialog(null)} />
      )}
      <DeleteConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(isOpen) => setDialog(isOpen ? 'delete' : null)}
        onConfirm={() => deleteTransaction.mutate(tx._id, { onSuccess: onDeleted })}
        title="Borrar movimiento"
        description={
          deleteTransaction.isError
            ? getApiErrorMessage(deleteTransaction.error)
            : `Se borrará «${tx.description}» y se ajustará el saldo de la cuenta. No se puede deshacer.`
        }
        isLoading={deleteTransaction.isPending}
      />
    </div>
  );
}
