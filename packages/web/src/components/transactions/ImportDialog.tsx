import { useState } from 'react';
import type React from 'react';
import { useAccounts } from '../../hooks/useAccounts';
import { useImportTransactions } from '../../hooks/useTransactions';
import { getApiErrorMessage } from '../../lib/apiError';
import { getDayLabel } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import type { Period } from '../../lib/period';
import {
  readSantanderFile,
  StatementError,
  toTransactions,
  type Statement,
} from '../../lib/santander';
import type { Account } from '../../types/api';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { Field } from '../ui/field';
import { Select } from '../ui/select';

const PREVIEW_ROWS = 5;
const BANK_ACCOUNTS: Account['type'][] = ['checking', 'savings', 'other'];

const count = (n: number, one: string, many: string): string =>
  `${n.toLocaleString('es-ES')} ${n === 1 ? one : many}`;

interface ImportFormProps {
  initialAccountId: string;
  onShow: (imported: { period: Period; accountId: string }) => void;
  onClose: () => void;
}

function ImportForm({ initialAccountId, onShow, onClose }: ImportFormProps): React.ReactElement {
  const { data: allAccounts = [] } = useAccounts();
  const importTransactions = useImportTransactions();
  const [chosenAccountId, setAccountId] = useState(initialAccountId);
  const [statement, setStatement] = useState<Statement | null>(null);
  const [balanceMode, setBalanceMode] = useState<'set' | 'keep' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accounts = allAccounts.filter((a) => a.isActive && BANK_ACCOUNTS.includes(a.type));
  const account =
    accounts.find((a) => a._id === chosenAccountId) ??
    (accounts.length === 1 ? accounts[0] : undefined);
  const wrongCurrency = statement && account && account.currency !== statement.currency;
  const result = importTransactions.data;

  async function handleFile(file: File | undefined): Promise<void> {
    setStatement(null);
    setError(null);
    if (!file) return;
    try {
      setStatement(await readSantanderFile(file));
    } catch (err) {
      setError(err instanceof StatementError ? err.message : 'No se pudo leer el archivo.');
    }
  }

  function handleSubmit(e: React.FormEvent): void {
    e.preventDefault();
    if (!statement || !account || !balanceMode || wrongCurrency || importTransactions.isPending) {
      return;
    }
    setError(null);
    importTransactions.mutate(
      {
        transactions: toTransactions(statement, account._id),
        ...(balanceMode === 'set' && { finalBalance: statement.balance }),
      },
      { onError: (err) => setError(getApiErrorMessage(err)) },
    );
  }

  if (result && statement && account) {
    return (
      <div className="flex flex-col gap-5">
        <div role="status" className="text-[15px]">
          <p className="text-lg font-semibold">
            {result.created === 0
              ? 'No había movimientos nuevos'
              : count(result.created, 'movimiento importado', 'movimientos importados')}
          </p>
          {result.duplicates > 0 && (
            <p className="text-ink-2">
              {count(result.duplicates, 'ya estaba y se ha saltado', 'ya estaban y se han saltado')}
            </p>
          )}
          {balanceMode === 'set' && (
            <p className="text-ink-2">
              Saldo de {account.name}: {formatMoney(statement.balance, statement.currency)}
            </p>
          )}
        </div>
        <Button
          onClick={() => {
            onShow({
              period: { from: statement.from, to: statement.to },
              accountId: account._id,
            });
            onClose();
          }}
        >
          Ver movimientos
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <Field id="import-account" label="Cuenta">
        <Select
          id="import-account"
          value={account?._id ?? ''}
          onChange={(e) => {
            setAccountId(e.target.value);
            setBalanceMode(null);
          }}
        >
          <option value="">Elige una cuenta</option>
          {accounts.map((a) => (
            <option key={a._id} value={a._id}>
              {a.name}
            </option>
          ))}
        </Select>
      </Field>

      <Field id="import-file" label="Archivo" hint="El Excel (.xlsx) de movimientos del Santander.">
        <input
          id="import-file"
          type="file"
          accept=".xlsx"
          onChange={(e) => void handleFile(e.target.files?.[0])}
          className="w-full text-[15px] file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-pill file:border file:border-solid file:border-line file:bg-surface file:px-5 file:font-semibold file:text-ink"
        />
      </Field>

      {statement && (
        <section aria-label="Vista previa" className="rounded-[14px] bg-sunken px-4 py-3">
          <p className="text-[15px] font-semibold">
            {count(statement.movements.length, 'movimiento', 'movimientos')}
          </p>
          <p className="mb-2 text-[13px] text-ink-2">
            {getDayLabel(statement.from)} – {getDayLabel(statement.to)}
          </p>
          <ul className="text-[13px]">
            {statement.movements.slice(0, PREVIEW_ROWS).map((m) => (
              <li key={m.key} className="flex justify-between gap-4 border-t border-line py-2">
                <span className="min-w-0 truncate">{m.description}</span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatMoney(m.amount, statement.currency, { sign: true })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {statement && account && !wrongCurrency && (
        <fieldset className="text-[15px]">
          <legend className="mb-1 font-semibold">Saldo de {account.name}</legend>
          <p className="mb-2 text-[13px] text-ink-2">
            Último movimiento del extracto: {getDayLabel(statement.to)}. Su saldo no cuenta lo que
            hayas apuntado después.
          </p>
          {(
            [
              [
                'set',
                `Poner el del extracto: ${formatMoney(statement.balance, statement.currency)}`,
              ],
              [
                'keep',
                `Dejar el que tiene: ${formatMoney(account.currentBalance, account.currency)}`,
              ],
            ] as const
          ).map(([mode, label]) => (
            <label key={mode} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="import-balance"
                checked={balanceMode === mode}
                onChange={() => setBalanceMode(mode)}
                className="h-5 w-5 accent-accent"
              />
              {label}
            </label>
          ))}
        </fieldset>
      )}

      {(error || wrongCurrency) && (
        <p role="alert" className="text-[15px] font-semibold text-danger">
          {error ??
            `El extracto está en ${statement?.currency} y la cuenta en ${account?.currency}.`}
        </p>
      )}

      <Button
        type="submit"
        size="lg"
        disabled={
          !statement || !account || !balanceMode || !!wrongCurrency || importTransactions.isPending
        }
      >
        {importTransactions.isPending ? 'Importando…' : 'Importar'}
      </Button>
    </form>
  );
}

interface ImportDialogProps extends Omit<ImportFormProps, 'onClose'> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Brings the movements of a bank statement into an account. */
export function ImportDialog({
  open,
  onOpenChange,
  ...props
}: ImportDialogProps): React.ReactElement {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <DialogTitle className="mb-1">Importar movimientos</DialogTitle>
        <DialogDescription className="mb-5">
          Si ya importaste alguno antes, no se repite.
        </DialogDescription>
        <ImportForm {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
