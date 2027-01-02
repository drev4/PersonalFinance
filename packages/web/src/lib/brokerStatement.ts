import type { ImportedOperationDTO, OperationType } from '../types/api';
import { StatementError } from './santander';

/** What is taken from the files a broker gives. */
export interface BrokerStatement {
  broker: 'DEGIRO' | 'MyInvestor';
  /** Oldest first */
  operations: ImportedOperationDTO[];
  currency: string;
  /** Cents not invested after the last movement, when the files say so */
  cash?: number;
  from: string;
  to: string;
  /** Securities the files only identify by their ISIN */
  unnamed: string[];
  /** What the user should know before importing */
  notes: string[];
}

interface ParsedFile {
  kind: 'trades' | 'account' | 'orders';
  operations: ImportedOperationDTO[];
  cash?: number;
  notes: string[];
}

const MAX_OPERATIONS = 5000;

const normalise = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

/** Cells of a CSV file, where a quoted cell may contain separators, quotes and line breaks. */
export function parseCsv(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let isQuoted = false;
  const endRow = (): void => {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (isQuoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else isQuoted = false;
    } else if (char === '"') isQuoted = true;
    else if (char === separator) {
      row.push(cell.trim());
      cell = '';
    } else if (char === '\n') endRow();
    else cell += char;
  }
  endRow();
  return rows;
}

/** "-1.234,56" → -1234.56; null when it is anything else. */
function parseNumber(text: string): number | null {
  if (!/^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(text)) return null;
  return Number(text.replace(/\./g, '').replace(',', '.'));
}

const toCents = (value: number): number => Math.round(value * 100) || 0;

/** "31-12-2026" or "31/12/2026" and "09:30" → "2026-12-31T09:30:00.000Z"; null if impossible. */
function parseDate(day: string, time = '00:00'): string | null {
  const match = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(day);
  if (!match || !/^\d{2}:\d{2}$/.test(time)) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}T${time}:00.000Z`;
  const date = new Date(iso);
  return !isNaN(date.getTime()) && date.toISOString() === iso ? iso : null;
}

const isIsin = (text: string): boolean => /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(text);

/** Importing the rest would leave a gap nobody notices. */
function unreadable(row: number): StatementError {
  return new StatementError(`No se entiende la fila ${row} del archivo. No se ha importado nada.`);
}

/** Tells apart rows that are identical because the same thing happened more than once. */
function makeCounter(): (base: string) => string {
  const seen = new Map<string, number>();
  return (base) => {
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return `${base}|${count}`;
  };
}

type Row = (column: string, offset?: number) => string;

/** Reads cells by title; `offset` reaches the untitled ones on the right, such as the currency. */
function withTitles(rows: string[][]): Row[] {
  const titles = rows[0]!.map(normalise);
  return rows.slice(1).map(
    (cells) =>
      (column, offset = 0) =>
        cells[titles.indexOf(column) + offset] ?? '',
  );
}

// ─── DEGIRO: Transactions.csv ────────────────────────────────────────────────

const TRADE_COLUMNS = [
  'fecha',
  'hora',
  'producto',
  'isin',
  'bolsa de referencia',
  'numero',
  'precio',
  'valor eur',
  'comision autofx',
  'costes de transaccion y/o externos eur',
  'total eur',
  'id orden',
];

function parseDegiroTrades(rows: string[][]): ParsedFile {
  const trades = withTitles(rows).map((get, i) => {
    const date = parseDate(get('fecha'), get('hora'));
    const quantity = parseNumber(get('numero'));
    const total = parseNumber(get('total eur'));
    const [fxFee, fee] = ['comision autofx', 'costes de transaccion y/o externos eur'].map((c) =>
      parseNumber(get(c) || '0'),
    );
    const isin = get('isin');
    if (!date || !quantity || total === null || fxFee == null || fee == null || !isIsin(isin)) {
      throw unreadable(i + 2);
    }
    return {
      date,
      quantity,
      amount: toCents(total),
      costs: toCents(Math.abs(fxFee)) + toCents(Math.abs(fee)),
      isin,
      // How it is called for the days between a split and being able to sell
      name: get('producto').replace(/ - non tradable$/i, ''),
      exchange: get('bolsa de referencia'),
      order: get('id orden'),
    };
  });

  // A change of product takes the shares out and puts them back at the same time, for nothing
  const isSwap = (t: (typeof trades)[number]): boolean => !t.order && t.amount === 0;
  const swapped = new Set<(typeof trades)[number]>();
  for (const out of trades.filter((t) => isSwap(t) && t.quantity < 0)) {
    const back = trades.find(
      (t) =>
        isSwap(t) &&
        !swapped.has(t) &&
        t.isin === out.isin &&
        t.date === out.date &&
        t.quantity === -out.quantity,
    );
    if (back) swapped.add(out).add(back);
  }

  const getId = makeCounter();
  return {
    kind: 'trades',
    notes: [],
    operations: trades
      .filter((t) => !swapped.has(t))
      .map(({ date, quantity, amount, costs, isin, name, exchange, order }) => ({
        externalId: getId(['degiro', order, date, isin, quantity, amount].join('|')),
        type: quantity > 0 ? 'buy' : 'sell',
        date,
        isin,
        ...(name && { name }),
        ...(exchange && { exchange }),
        assetType: /\b(ETF|ETC|ETN|UCITS)\b/i.test(name) ? 'etf' : 'stock',
        quantity: Math.abs(quantity),
        amount,
        costs,
      })),
  };
}

// ─── DEGIRO: Account.csv ─────────────────────────────────────────────────────

const ACCOUNT_COLUMNS = [
  'fecha',
  'hora',
  'fecha valor',
  'producto',
  'isin',
  'descripcion',
  'tipo',
  'variacion',
  'saldo',
  'id orden',
];

/** Moves between the two pockets of the same account, and the money market fund it used to have */
const INTERNAL = /^(degiro cash sweep|transferir (a|desde) su cuenta|conversion fondos)/;
/** Already in the file of transactions */
const TRADE = /^(([a-z ]+): )?(compra|venta) [\d.,]+ /;
const CURRENCY_EXCHANGE = /^(ingreso|retirada) cambio de divisa$/;
const INCOME = /^(dividendo|retencion del dividendo)$/;
const ADJUSTMENT = /^coste de la accion$/;
const OTHER_TYPES: [RegExp, OperationType][] = [
  [/^comision /, 'fee'],
  [/^(flatex interest|interes|fondos del mercado monetario cambio de precio)/, 'interest'],
  [/^(ingreso|retirada|reservation ideal|(processed )?flatex .*(deposit|withdrawal))$/, 'deposit'],
];

const formatAmount = (value: number, currency: string): string =>
  `${value.toLocaleString('es-ES', { minimumFractionDigits: 2 })} ${currency}`;

function parseDegiroAccount(rows: string[][]): ParsedFile {
  const lines = withTitles(rows).map((get, i) => {
    const date = parseDate(get('fecha'), get('hora'));
    const amount = parseNumber(get('variacion', 1) || '0');
    const balance = parseNumber(get('saldo', 1) || '0');
    const rate = parseNumber(get('tipo') || '0');
    if (!date || amount === null || balance === null || rate === null) throw unreadable(i + 2);
    return {
      date,
      description: get('descripcion'),
      kind: normalise(get('descripcion')),
      isin: get('isin'),
      rate,
      amount,
      currency: get('variacion'),
      balance,
      balanceCurrency: get('saldo'),
      order: get('id orden'),
    };
  });
  // Oldest first. The file comes the other way round, also within the same minute
  if (lines[0]!.date >= lines[lines.length - 1]!.date) lines.reverse();

  const getId = makeCounter();
  const operations: ImportedOperationDTO[] = [];
  const unknown = new Set<string>();

  /** Payments in another currency, until the broker changes them into euros */
  interface Payment {
    type: 'dividend' | 'adjustment';
    date: string;
    isin: string;
    currency: string;
    gross: number;
    tax: number;
  }
  let pending: Payment[] = [];
  const addPayment = ({ type, date, isin, currency, gross, tax }: Payment, rate: number): void => {
    const amount = toCents((gross + tax) / rate);
    if (amount === 0) return;
    operations.push({
      externalId: getId(['degiro', type, date, isin, currency, gross, tax].join('|')),
      type,
      date,
      isin,
      amount,
      ...((tax !== 0 || currency !== 'EUR') && {
        notes: `${formatAmount(gross, currency)}${
          tax === 0 ? '' : ` menos ${formatAmount(-tax, currency)} de retención`
        }`,
      }),
    });
  };
  const flushEuros = (): void => {
    pending.filter((p) => p.currency === 'EUR').forEach((p) => addPayment(p, 1));
    pending = pending.filter((p) => p.currency !== 'EUR');
  };

  for (const { date, description, kind, isin, rate, amount, currency, order } of lines) {
    if (order || amount === 0 || INTERNAL.test(kind) || TRADE.test(kind)) continue;

    if (CURRENCY_EXCHANGE.test(kind)) {
      // The side in the other currency is the one that carries the rate
      if (currency === 'EUR' || rate === 0) continue;
      pending.filter((p) => p.currency === currency).forEach((p) => addPayment(p, rate));
      pending = pending.filter((p) => p.currency !== currency);
    } else if ((INCOME.test(kind) || ADJUSTMENT.test(kind)) && isIsin(isin)) {
      const type = ADJUSTMENT.test(kind) ? 'adjustment' : 'dividend';
      const isTax = kind.startsWith('retencion');
      // The dividend and its tax are two lines of the same minute, in any order
      let payment = pending.find(
        (p) =>
          p.type === type &&
          p.date === date &&
          p.isin === isin &&
          p.currency === currency &&
          (isTax ? p.tax : p.gross) === 0,
      );
      if (!payment) {
        payment = { type, date, isin, currency, gross: 0, tax: 0 };
        pending.push(payment);
      }
      if (isTax) payment.tax = amount;
      else payment.gross = amount;
    } else {
      const type = OTHER_TYPES.find(([pattern]) => pattern.test(kind))?.[1];
      if (!type || currency !== 'EUR') {
        unknown.add(description);
        continue;
      }
      const cents = toCents(amount);
      const base = ['degiro', kind, date, cents].join('|');
      if (type === 'deposit') {
        // A reservation is undone in the same minute the actual deposit arrives
        const undone = operations.findIndex(
          (op) =>
            (op.type === 'deposit' || op.type === 'withdrawal') &&
            op.date === date &&
            op.amount === -cents,
        );
        if (undone !== -1) {
          operations.splice(undone, 1);
          continue;
        }
      }
      operations.push({
        externalId: getId(base),
        type: type === 'deposit' && cents < 0 ? 'withdrawal' : type,
        date,
        amount: cents,
        notes: description.slice(0, 200),
      });
    }
  }
  flushEuros();

  const notes: string[] = [];
  if (pending.length > 0) {
    notes.push(
      `${pending.length === 1 ? 'Un cobro' : `${pending.length} cobros`} en otra moneda sin cambiar a euros todavía. Entrará con el próximo archivo.`,
    );
  }
  if (unknown.size > 0) {
    notes.push(`No sé qué son y no se importan: ${[...unknown].join(', ')}.`);
  }
  const last = [...lines].reverse().find((line) => line.balanceCurrency === 'EUR');
  return { kind: 'account', operations, notes, ...(last && { cash: toCents(last.balance) }) };
}

// ─── MyInvestor: Órdenes.csv ─────────────────────────────────────────────────

const ORDER_COLUMNS = [
  'fecha de la orden',
  'isin',
  'importe estimado',
  'nº de participaciones',
  'estado',
];

function parseMyInvestorOrders(rows: string[][]): ParsedFile {
  const getId = makeCounter();
  const left = new Map<string, number>();
  const operations = withTitles(rows).flatMap((get, i): ImportedOperationDTO[] => {
    const status = get('estado');
    if (normalise(status) !== 'finalizada') {
      left.set(status.toLowerCase(), (left.get(status.toLowerCase()) ?? 0) + 1);
      return [];
    }
    const date = parseDate(get('fecha de la orden'));
    const isin = get('isin');
    const [amountText = '', currency] = get('importe estimado').split(/\s+/);
    const amount = parseNumber(amountText);
    const quantity = parseNumber(get('nº de participaciones'));
    if (!date || !isIsin(isin) || !amount || amount < 0 || !quantity || quantity < 0) {
      throw unreadable(i + 2);
    }
    if (currency !== 'EUR') {
      throw new StatementError('El archivo de MyInvestor tiene órdenes que no están en euros.');
    }
    return [
      {
        externalId: getId(['myinvestor', date, isin, amount, quantity].join('|')),
        type: 'buy',
        date,
        isin,
        assetType: 'etf',
        quantity,
        amount: -toCents(amount),
      },
    ];
  });

  return {
    kind: 'orders',
    operations,
    notes: [
      'El archivo no dice si cada orden es compra o venta: todas entran como compras. Si has vendido o traspasado algo, no lo importes.',
      'El importe de las órdenes es el estimado, así que el precio de compra es aproximado.',
      ...[...left].map(
        ([status, count]) =>
          `${count === 1 ? 'Una orden' : `${count} órdenes`} sin importar por su estado: ${status}.`,
      ),
    ],
  };
}

// ─── Any of them ─────────────────────────────────────────────────────────────

const FORMATS = [
  { separator: ',', columns: TRADE_COLUMNS, parse: parseDegiroTrades },
  { separator: ',', columns: ACCOUNT_COLUMNS, parse: parseDegiroAccount },
  { separator: ';', columns: ORDER_COLUMNS, parse: parseMyInvestorOrders },
];

function parseFile({ name, text }: { name: string; text: string }): ParsedFile {
  for (const { separator, columns, parse } of FORMATS) {
    const rows = parseCsv(text.replace(/^\uFEFF/, ''), separator);
    const titles = (rows[0] ?? []).map(normalise);
    if (!columns.every((column) => titles.includes(normalise(column)))) continue;
    if (rows.length === 1) throw new StatementError(`«${name}» no tiene movimientos.`);
    return parse(rows);
  }
  throw new StatementError(
    `«${name}» no parece un archivo de DEGIRO (Transactions y Account) ni de MyInvestor (Órdenes).`,
  );
}

/** Joins the files of one broker. */
export function parseBrokerFiles(files: { name: string; text: string }[]): BrokerStatement {
  const parsed = files.map(parseFile);
  const kinds = parsed.map((file) => file.kind);
  if (new Set(kinds).size !== kinds.length) {
    throw new StatementError('Hay dos archivos del mismo tipo. Impórtalos de uno en uno.');
  }
  if (kinds.includes('orders') && kinds.length > 1) {
    throw new StatementError(
      'Hay archivos de DEGIRO y de MyInvestor. Impórtalos por separado, cada uno en su cuenta.',
    );
  }
  const operations = parsed
    .flatMap((file) => file.operations)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (operations.length === 0) throw new StatementError('No hay nada que importar.');
  if (operations.length > MAX_OPERATIONS) {
    throw new StatementError(
      'Hay más de 5.000 movimientos. Descarga los archivos en periodos más cortos.',
    );
  }

  const notes = parsed.flatMap((file) => file.notes);
  if (kinds.includes('account') && !kinds.includes('trades')) {
    notes.unshift('Falta el archivo Transactions: sin él no entran tus compras ni ventas.');
  }
  if (kinds.includes('trades') && !kinds.includes('account')) {
    notes.unshift('Falta el archivo Account: sin él no entran dividendos, comisiones ni ingresos.');
  }
  const cash = parsed.find((file) => file.cash !== undefined)?.cash;
  return {
    broker: kinds.includes('orders') ? 'MyInvestor' : 'DEGIRO',
    operations,
    currency: 'EUR',
    ...(cash !== undefined && { cash }),
    from: operations[0]!.date,
    to: operations[operations.length - 1]!.date,
    unnamed: [
      ...new Set(
        operations.flatMap((op) => (op.type === 'buy' && op.isin && !op.name ? [op.isin] : [])),
      ),
    ],
    notes,
  };
}
