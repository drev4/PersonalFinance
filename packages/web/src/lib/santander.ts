import type { ImportedTransactionDTO } from '../types/api';
import { readXlsx } from './xlsx';

export interface StatementMovement {
  /** yyyy-MM-dd */
  date: string;
  description: string;
  /** Signed cents */
  amount: number;
  /** Identifies the movement in any statement that contains it */
  key: string;
}

export interface Statement {
  /** Newest first */
  movements: StatementMovement[];
  currency: string;
  /** Cents in the account after the newest movement */
  balance: number;
  from: string;
  to: string;
}

/** Its message is shown to the user as is. */
export class StatementError extends Error {}

const COLUMNS = ['fecha operacion', 'fecha valor', 'concepto', 'importe', 'saldo', 'divisa'];
const MAX_MOVEMENTS = 5000;

const normalise = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

/** "−1.234,56" → -123456; null when it is anything else. */
function parseCents(text: string): number | null {
  const match = /^([-−+]?)(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[2]!.replace(/\./g, '') + match[3]!);
  return match[1] === '-' || match[1] === '−' ? -cents : cents;
}

/** "31/12/2026" → "2026-12-31"; null when there is no such day. */
function parseDay(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const day = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(`${day}T00:00:00.000Z`);
  return !isNaN(date.getTime()) && date.toISOString().startsWith(day) ? day : null;
}

/** Reads the rows of the Excel that Santander gives for the movements of an account. */
export function parseSantanderRows(rows: string[][]): Statement {
  const headerAt = rows.findIndex((row) => {
    const titles = row.map(normalise);
    return COLUMNS.every((column) => titles.includes(column));
  });
  if (headerAt === -1) {
    throw new StatementError(
      'Este archivo no parece un extracto del Santander. Descarga los movimientos de la cuenta en Excel y vuelve a probar.',
    );
  }
  const titles = rows[headerAt]!.map(normalise);
  const columns = COLUMNS.map((column) => titles.indexOf(column));

  const parsed = rows.flatMap((row, i) => {
    if (i <= headerAt || row.every((cell) => !cell.trim())) return [];
    const [operation, valueDate, concept, amountText, balanceText, currency] = columns.map((c) =>
      (row[c] ?? '').trim(),
    ) as [string, string, string, string, string, string];
    const date = parseDay(operation);
    const amount = parseCents(amountText);
    const balance = parseCents(balanceText);
    if (!date || amount === null || balance === null || !/^[A-Z]{3}$/.test(currency)) {
      // Importing the rest would leave a gap nobody notices
      throw new StatementError(
        `No se entiende el movimiento número ${i - headerAt} del archivo. No se ha importado nada.`,
      );
    }
    return [{ date, valueDate, concept, amount, balance, currency }];
  });

  if (parsed.length === 0) throw new StatementError('El archivo no tiene movimientos.');
  if (parsed.length > MAX_MOVEMENTS) {
    throw new StatementError(
      'El archivo tiene más de 5.000 movimientos. Descárgalo en periodos más cortos.',
    );
  }
  const currency = parsed[0]!.currency;
  if (parsed.some((row) => row.currency !== currency)) {
    throw new StatementError('El archivo mezcla movimientos en varias monedas.');
  }

  // Oldest first, so that the count of identical rows does not change when newer ones appear
  if (parsed[0]!.date >= parsed[parsed.length - 1]!.date) parsed.reverse();
  const seen = new Map<string, number>();
  const movements = parsed.map(({ date, valueDate, concept, amount, balance }) => {
    // A charge, its refund and the same charge again are identical, balance included
    const base = [date, valueDate, concept, amount, balance].join('|');
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return {
      date,
      description: concept.slice(0, 500) || 'Movimiento del Santander',
      amount,
      key: `${base}|${count}`,
    };
  });
  const last = parsed[parsed.length - 1]!;

  return {
    // The API has no movements of zero
    movements: movements.filter((m) => m.amount !== 0).reverse(),
    currency,
    balance: last.balance,
    from: parsed[0]!.date,
    to: last.date,
  };
}

export async function readSantanderFile(file: File): Promise<Statement> {
  let rows: string[][];
  try {
    rows = readXlsx(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new StatementError('No se pudo leer el archivo. Tiene que ser un Excel (.xlsx).');
  }
  return parseSantanderRows(rows);
}

export function toTransactions(
  statement: Statement,
  accountId: string,
  skipsBalance: boolean,
): ImportedTransactionDTO[] {
  return statement.movements.map(({ date, description, amount, key }) => ({
    accountId,
    type: amount < 0 ? 'expense' : 'income',
    amount: Math.abs(amount),
    currency: statement.currency,
    date,
    description,
    source: 'csv_import',
    // With the account, so a file imported into the wrong one can go to the right one
    externalId: `santander|${accountId}|${key}`,
    ...(skipsBalance && { skipsBalance }),
  }));
}
