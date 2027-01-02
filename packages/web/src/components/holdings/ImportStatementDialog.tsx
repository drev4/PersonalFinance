import { useState } from 'react';
import type React from 'react';
import { useAccounts } from '../../hooks/useAccounts';
import { useHoldings, useImportOperations } from '../../hooks/useHoldings';
import { amountToCents, cleanAmount } from '../../lib/amountInput';
import { getApiErrorMessage } from '../../lib/apiError';
import { parseBrokerFiles, type BrokerStatement } from '../../lib/brokerStatement';
import { getDayLabel } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import { StatementError } from '../../lib/santander';
import type { Account, HoldingWithValue, OperationType } from '../../types/api';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { Field } from '../ui/field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

const count = (n: number, one: string, many: string): string =>
  `${n.toLocaleString('es-ES')} ${n === 1 ? one : many}`;

const GROUPS: { types: OperationType[]; label: string }[] = [
  { types: ['buy'], label: 'Compras' },
  { types: ['sell'], label: 'Ventas' },
  { types: ['dividend'], label: 'Dividendos, ya sin retención' },
  { types: ['fee', 'interest', 'adjustment'], label: 'Comisiones, intereses y ajustes' },
  { types: ['deposit', 'withdrawal'], label: 'Ingresos y retiradas' },
];

/** Cents not invested of an account that was imported before; its balance includes the holdings. */
function getKnownCash(account: Account, holdings: HoldingWithValue[]): number | undefined {
  const isKnown =
    holdings.some((h) => h.isin) && holdings.every((h) => h.currency === account.currency);
  return isKnown
    ? account.currentBalance - holdings.reduce((sum, h) => sum + h.currentValue, 0)
    : undefined;
}

function ImportForm({ onClose }: { onClose: () => void }): React.ReactElement {
  const { data: allAccounts = [] } = useAccounts();
  const { data: allHoldings = [] } = useHoldings();
  const importOperations = useImportOperations();
  const [accountId, setAccountId] = useState('');
  const [statement, setStatement] = useState<BrokerStatement | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  /** Null until the user changes what was worked out */
  const [typedCash, setTypedCash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accounts = allAccounts.filter((a) => a.isActive && a.type === 'investment');
  const account = accounts.find((a) => a._id === accountId);
  const holdings = allHoldings.filter((h) => h.accountId === accountId);
  const typedByHand = holdings.filter((h) => !h.isin).length;
  const wrongCurrency = statement && account && account.currency !== statement.currency;
  const unnamed = (statement?.unnamed ?? []).filter(
    (isin) => !holdings.some((h) => h.isin === isin && h.name),
  );

  const knownCash = statement?.cash ?? (account && getKnownCash(account, holdings));
  const cashText =
    typedCash ?? (knownCash === undefined ? '' : (knownCash / 100).toFixed(2).replace('.', ','));
  const cashBalance = typedCash === null ? knownCash : amountToCents(typedCash);
  const canImport =
    statement && account && !wrongCurrency && cashText !== '' && !importOperations.isPending;
  const result = importOperations.data;

  async function handleFiles(files: File[]): Promise<void> {
    setStatement(null);
    setError(null);
    setTypedCash(null);
    if (files.length === 0) return;
    try {
      setStatement(
        parseBrokerFiles(
          await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() }))),
        ),
      );
    } catch (err) {
      setError(err instanceof StatementError ? err.message : 'No se pudo leer el archivo.');
    }
  }

  function handleSubmit(e: React.FormEvent): void {
    e.preventDefault();
    if (!canImport || cashBalance === undefined) return;
    setError(null);
    importOperations.mutate(
      {
        accountId,
        currency: statement.currency,
        operations: statement.operations.map((op) => {
          const name = op.name ?? names[op.isin ?? '']?.trim();
          return name ? { ...op, name } : op;
        }),
        cashBalance,
      },
      { onError: (err) => setError(getApiErrorMessage(err)) },
    );
  }

  if (result) {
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
          <p className="text-ink-2">
            {count(result.positions, 'inversión', 'inversiones')} en {account?.name}
          </p>
        </div>
        {result.incomplete.length > 0 && (
          <p role="alert" className="rounded-[14px] bg-warn-soft px-4 py-3 text-[15px]">
            Se vendió más de lo que consta comprado de {result.incomplete.join(', ')}. Importa
            también los archivos desde el principio para que las cuentas salgan bien.
          </p>
        )}
        <Button onClick={onClose}>Ver inversiones</Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <Field id="statement-account" label="Cuenta">
        <Select
          id="statement-account"
          value={accountId}
          onChange={(e) => {
            setAccountId(e.target.value);
            setTypedCash(null);
          }}
        >
          <option value="">Elige una cuenta</option>
          {accounts.map((a) => (
            <option key={a._id} value={a._id}>
              {a.name}
            </option>
          ))}
        </Select>
        {accounts.length === 0 && (
          <p className="mt-1.5 text-[13px] text-ink-2">
            Antes tienes que crear una cuenta de tipo Inversión en Patrimonio.
          </p>
        )}
      </Field>

      <Field
        id="statement-files"
        label="Archivos"
        hint="De DEGIRO, Transactions y Account a la vez. De MyInvestor, Órdenes."
      >
        <input
          id="statement-files"
          type="file"
          accept=".csv"
          multiple
          onChange={(e) => void handleFiles([...(e.target.files ?? [])])}
          className="w-full text-[15px] file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-pill file:border file:border-solid file:border-line file:bg-surface file:px-5 file:font-semibold file:text-ink"
        />
      </Field>

      {statement && (
        <section aria-label="Vista previa" className="rounded-[14px] bg-sunken px-4 py-3">
          <p className="text-[15px] font-semibold">
            {statement.broker}: {count(statement.operations.length, 'movimiento', 'movimientos')}
          </p>
          <p className="mb-2 text-[13px] text-ink-2">
            {getDayLabel(statement.from)} – {getDayLabel(statement.to)}
          </p>
          <ul className="text-[13px]">
            {GROUPS.map(({ types, label }) => {
              const group = statement.operations.filter((op) => types.includes(op.type));
              if (group.length === 0) return null;
              return (
                <li key={label} className="flex justify-between gap-4 border-t border-line py-2">
                  <span>
                    {label} ({group.length})
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatMoney(
                      group.reduce((sum, op) => sum + op.amount, 0),
                      statement.currency,
                      { sign: true },
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {statement.notes.map((note) => (
            <p key={note} className="border-t border-line py-2 text-[13px]">
              {note}
            </p>
          ))}
        </section>
      )}

      {account &&
        unnamed.map((isin) => (
          <Field
            key={isin}
            id={`name-${isin}`}
            label={`Nombre de ${isin}`}
            hint="Opcional. El archivo solo trae el código."
          >
            <Input
              id={`name-${isin}`}
              maxLength={200}
              value={names[isin] ?? ''}
              onChange={(e) => setNames({ ...names, [isin]: e.target.value })}
            />
          </Field>
        ))}

      {statement && account && !wrongCurrency && (
        <Field
          id="statement-cash"
          label={`Dinero sin invertir en ${account.name} (${account.currency})`}
          hint={
            statement.cash !== undefined
              ? 'Es el saldo del archivo. La cuenta valdrá esto más tus inversiones.'
              : 'Pon 0 si está todo invertido. La cuenta valdrá esto más tus inversiones.'
          }
        >
          <Input
            id="statement-cash"
            inputMode="decimal"
            value={cashText}
            onChange={(e) => setTypedCash(cleanAmount(e.target.value))}
          />
        </Field>
      )}

      {statement && typedByHand > 0 && (
        <p className="rounded-[14px] bg-warn-soft px-4 py-3 text-[15px]">
          Esta cuenta ya tiene {count(typedByHand, 'inversión', 'inversiones')} que no{' '}
          {typedByHand === 1 ? 'viene' : 'vienen'} de estos archivos. Si son las mismas, elimínalas
          o contarán dos veces.
        </p>
      )}

      {(error || wrongCurrency) && (
        <p role="alert" className="text-[15px] font-semibold text-danger">
          {error ??
            `El archivo está en ${statement?.currency} y la cuenta en ${account?.currency}.`}
        </p>
      )}

      <Button type="submit" size="lg" disabled={!canImport}>
        {importOperations.isPending ? 'Importando…' : 'Importar'}
      </Button>
    </form>
  );
}

/** Brings the dated movements of DEGIRO or MyInvestor into an investment account. */
export function ImportStatementDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[520px]">
        <DialogTitle className="mb-1">Importar de DEGIRO o MyInvestor</DialogTitle>
        <DialogDescription className="mb-5">
          Cada movimiento conserva su fecha. Si ya importaste alguno antes, no se repite.
        </DialogDescription>
        <ImportForm onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}
