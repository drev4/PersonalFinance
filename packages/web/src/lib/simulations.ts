import type { AmortizationRow, YearlyProjection } from '../types/api';
import { formatMoney } from './formatters';
import { amortize, getMonthlyPayment, sumInterest } from './loans';

// Same formulas and rounding as packages/api/src/modules/simulators/calculators, run here so the
// result follows the sliders. Amounts of the form are in euros; everything else is in cents.

export type SimulationType = 'mortgage' | 'loan' | 'early_repayment' | 'investment' | 'retirement';
export type FormValues = Record<string, number>;
export type FieldUnit = 'money' | 'percent' | 'years' | 'months' | 'age';

export interface SimulationField {
  key: string;
  label: string;
  unit: FieldUnit;
  min: number;
  max: number;
  step: number;
  initial: number;
}

export interface Simulation {
  type: SimulationType;
  /** Last part of the address */
  slug: string;
  label: string;
  fields: SimulationField[];
  extra?: {
    /** "optional" fields only count once added; "more" ones always do */
    mode: 'optional' | 'more';
    show: string;
    hide: string;
    fields: SimulationField[];
  };
}

const RATE = { label: 'Interés anual', unit: 'percent', step: 0.1 } as const;

export const SIMULATIONS: [Simulation, ...Simulation[]] = [
  {
    type: 'mortgage',
    slug: 'mortgage',
    label: 'Comprar una casa',
    fields: [
      // prettier-ignore
      { key: 'principal', label: 'Cuánto pides', unit: 'money', min: 50000, max: 500000, step: 5000, initial: 200000 },
      // prettier-ignore
      { key: 'years', label: 'En cuántos años', unit: 'years', min: 5, max: 40, step: 1, initial: 25 },
      { key: 'annualRate', ...RATE, min: 0.5, max: 8, initial: 3 },
    ],
    extra: {
      mode: 'optional',
      show: 'Añadir tramo variable',
      hide: 'Quitar tramo variable',
      fields: [
        // prettier-ignore
        { key: 'fixedYears', label: 'Años a interés fijo', unit: 'years', min: 1, max: 30, step: 1, initial: 10 },
        { ...RATE, key: 'variableRate', label: 'Interés después', min: 0.5, max: 8, initial: 3.5 },
      ],
    },
  },
  {
    type: 'loan',
    slug: 'loan',
    label: 'Pedir un préstamo',
    fields: [
      // prettier-ignore
      { key: 'principal', label: 'Cuánto pides', unit: 'money', min: 1000, max: 60000, step: 500, initial: 10000 },
      // prettier-ignore
      { key: 'months', label: 'En cuántos meses', unit: 'months', min: 6, max: 120, step: 6, initial: 36 },
      { key: 'annualRate', ...RATE, min: 0, max: 20, initial: 8 },
    ],
    extra: {
      mode: 'optional',
      show: 'Añadir comisiones',
      hide: 'Quitar comisiones',
      fields: [
        // prettier-ignore
        { key: 'openingFee', label: 'Comisión de apertura', unit: 'money', min: 0, max: 1000, step: 10, initial: 100 },
        // prettier-ignore
        { key: 'otherFees', label: 'Otros gastos', unit: 'money', min: 0, max: 1000, step: 10, initial: 0 },
      ],
    },
  },
  {
    type: 'early_repayment',
    slug: 'early-repayment',
    label: 'Adelantar una deuda',
    fields: [
      // prettier-ignore
      { key: 'remainingPrincipal', label: 'Cuánto debes', unit: 'money', min: 1000, max: 400000, step: 1000, initial: 150000 },
      // prettier-ignore
      { key: 'remainingMonths', label: 'Meses que te quedan', unit: 'months', min: 6, max: 480, step: 6, initial: 240 },
      { key: 'currentRate', ...RATE, min: 0, max: 20, initial: 3.5 },
      // prettier-ignore
      { key: 'extraPayment', label: 'Cuánto adelantas', unit: 'money', min: 500, max: 100000, step: 500, initial: 10000 },
    ],
  },
  {
    type: 'investment',
    slug: 'investment',
    label: 'Invertir cada mes',
    fields: [
      // prettier-ignore
      { key: 'monthlyContribution', label: 'Cuánto pones al mes', unit: 'money', min: 0, max: 2000, step: 10, initial: 200 },
      // prettier-ignore
      { key: 'initialAmount', label: 'Con cuánto empiezas', unit: 'money', min: 0, max: 100000, step: 500, initial: 10000 },
      // prettier-ignore
      { key: 'years', label: 'Durante cuántos años', unit: 'years', min: 1, max: 50, step: 1, initial: 20 },
      // prettier-ignore
      { key: 'annualReturn', label: 'Rentabilidad anual', unit: 'percent', min: 0, max: 12, step: 0.1, initial: 5 },
    ],
    extra: {
      mode: 'more',
      show: 'Cambiar la inflación',
      hide: 'Ocultar la inflación',
      fields: [
        // prettier-ignore
        { key: 'inflationRate', label: 'Inflación anual', unit: 'percent', min: 0, max: 10, step: 0.1, initial: 2 },
      ],
    },
  },
  {
    type: 'retirement',
    slug: 'retirement',
    label: 'Jubilarme',
    fields: [
      // prettier-ignore
      { key: 'currentAge', label: 'Tu edad', unit: 'age', min: 18, max: 69, step: 1, initial: 35 },
      // prettier-ignore
      { key: 'retirementAge', label: 'Edad para jubilarte', unit: 'age', min: 55, max: 75, step: 1, initial: 65 },
      // prettier-ignore
      { key: 'targetMonthlyIncome', label: 'Cuánto quieres al mes', unit: 'money', min: 100, max: 6000, step: 50, initial: 1000 },
      // prettier-ignore
      { key: 'currentSavings', label: 'Lo que ya tienes ahorrado', unit: 'money', min: 0, max: 500000, step: 1000, initial: 20000 },
    ],
    extra: {
      mode: 'more',
      show: 'Más ajustes',
      hide: 'Menos ajustes',
      fields: [
        // prettier-ignore
        { key: 'expectedReturn', label: 'Rentabilidad anual', unit: 'percent', min: 0, max: 12, step: 0.1, initial: 5 },
        // prettier-ignore
        { key: 'inflationRate', label: 'Inflación anual', unit: 'percent', min: 0, max: 10, step: 0.1, initial: 2 },
        // prettier-ignore
        { key: 'lifeExpectancy', label: 'Hasta qué edad', unit: 'age', min: 76, max: 110, step: 1, initial: 90 },
      ],
    },
  },
];

export function allFields(simulation: Simulation): SimulationField[] {
  return [...simulation.fields, ...(simulation.extra?.fields ?? [])];
}

export function getInitialValues(simulation: Simulation): FormValues {
  return Object.fromEntries(allFields(simulation).map((field) => [field.key, field.initial]));
}

/** Keeps together values that depend on each other, changing the ones the person did not touch. */
export function reconcile(type: SimulationType, values: FormValues, changed: string): FormValues {
  const v = { ...values };
  const num = (key: string): number => v[key] ?? 0;
  if (type === 'mortgage' && num('fixedYears') >= num('years')) {
    if (changed === 'fixedYears') v['years'] = num('fixedYears') + 1;
    else v['fixedYears'] = num('years') - 1;
  }
  if (type === 'early_repayment' && num('extraPayment') > num('remainingPrincipal')) {
    if (changed === 'extraPayment') v['remainingPrincipal'] = num('extraPayment');
    else v['extraPayment'] = num('remainingPrincipal');
  }
  if (type === 'retirement' && num('currentAge') >= num('retirementAge')) {
    if (changed === 'retirementAge') v['currentAge'] = num('retirementAge') - 1;
    else v['retirementAge'] = num('currentAge') + 1;
  }
  return v;
}

// ─── Saved simulations ────────────────────────────────────────────────────────

export type Strategy = 'reduce_term' | 'reduce_quota';

export interface SimulationForm {
  values: FormValues;
  /** The optional fields count */
  hasExtra: boolean;
  strategy: Strategy;
}

/** What the API stores and prints in its PDF: amounts in cents. */
export function toApiInputs(simulation: Simulation, form: SimulationForm): Record<string, unknown> {
  const isExtraUsed = simulation.extra?.mode === 'more' || form.hasExtra;
  const fields = isExtraUsed ? allFields(simulation) : simulation.fields;
  return {
    ...Object.fromEntries(
      fields.map(({ key, unit }) => {
        const value = form.values[key] ?? 0;
        return [key, unit === 'money' ? Math.round(value * 100) : value];
      }),
    ),
    ...(simulation.type === 'early_repayment' && { strategy: form.strategy }),
    // Older ones were saved in euros, without this mark
    unit: 'cents',
  };
}

export function fromApiInputs(simulation: Simulation, saved: unknown): SimulationForm {
  const inputs = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const divisor = inputs['unit'] === 'cents' ? 100 : 1;
  const values = getInitialValues(simulation);
  for (const { key, unit } of allFields(simulation)) {
    const value = inputs[key];
    if (typeof value === 'number') values[key] = unit === 'money' ? value / divisor : value;
  }
  const extra = simulation.extra;
  const isOff = inputs['isMixed'] === false || inputs['includeOpeningFee'] === false;
  return {
    values,
    hasExtra:
      extra?.mode === 'optional' &&
      !isOff &&
      extra.fields.some(({ key }) => typeof inputs[key] === 'number'),
    strategy: inputs['strategy'] === 'reduce_quota' ? 'reduce_quota' : 'reduce_term',
  };
}

// ─── Results ──────────────────────────────────────────────────────────────────

export interface SimulationResult {
  label: string;
  figure: string;
  /** Payment to compare with the person's income */
  payment?: number;
  notes: string[];
  /** Two parts of a whole, such as what you borrow and its interest */
  split?: { value: number; label: string }[];
  schedule?: AmortizationRow[];
  projection?: YearlyProjection[];
}

const whole = (cents: number): string => formatMoney(cents, 'EUR', { decimals: 'never' });
const percent = (value: number, digits = 1): string =>
  `${value.toLocaleString('es-ES', { maximumFractionDigits: digits })} %`;

function loanSplit(principal: number, interest: number): SimulationResult['split'] {
  return [
    { value: principal, label: 'que devuelves' },
    { value: interest, label: 'en intereses' },
  ];
}

function amortizeTerm(balance: number, annualRate: number, months: number): AmortizationRow[] {
  const payment = getMonthlyPayment(balance, annualRate, months);
  return amortize({ balance, annualRate, payment, months }) ?? [];
}

function simulateMortgage(v: FormValues, isMixed: boolean): SimulationResult {
  const principal = (v['principal'] ?? 0) * 100;
  const months = (v['years'] ?? 0) * 12;
  const fixedYears = v['fixedYears'] ?? 0;
  const payment = getMonthlyPayment(principal, v['annualRate'] ?? 0, months);
  const fixed = amortizeTerm(principal, v['annualRate'] ?? 0, months);
  if (!isMixed) {
    return {
      label: 'Pagarías al mes',
      figure: whole(payment),
      payment,
      notes: [],
      split: loanSplit(principal, sumInterest(fixed)),
      schedule: fixed,
    };
  }

  const first = fixed.slice(0, fixedYears * 12);
  const left = first[first.length - 1]?.balance ?? 0;
  const second = amortizeTerm(left, v['variableRate'] ?? 0, months - first.length);
  const schedule = [
    ...first,
    ...second.map((row) => ({ ...row, month: row.month + first.length })),
  ];
  const after = getMonthlyPayment(left, v['variableRate'] ?? 0, months - first.length);
  return {
    label:
      fixedYears === 1
        ? 'El primer año pagarías al mes'
        : `Los primeros ${fixedYears} años pagarías al mes`,
    figure: whole(payment),
    payment,
    notes: [
      `Después pagarías ${whole(after)} al mes, si el interés es del ${percent(v['variableRate'] ?? 0)}.`,
    ],
    split: loanSplit(principal, sumInterest(schedule)),
    schedule,
  };
}

/** Yearly cost with the fees included: the rate that makes the payments worth what you receive. */
export function getTae(received: number, payment: number, months: number): number {
  const worth = (rate: number): number =>
    rate === 0 ? payment * months : (payment * (1 - Math.pow(1 + rate, -months))) / rate;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (worth(middle) > received) low = middle;
    else high = middle;
  }
  return (Math.pow(1 + low, 12) - 1) * 100;
}

function simulateLoan(v: FormValues, hasFees: boolean): SimulationResult {
  const principal = (v['principal'] ?? 0) * 100;
  const months = v['months'] ?? 0;
  const payment = getMonthlyPayment(principal, v['annualRate'] ?? 0, months);
  const schedule = amortizeTerm(principal, v['annualRate'] ?? 0, months);
  const fees = hasFees ? ((v['openingFee'] ?? 0) + (v['otherFees'] ?? 0)) * 100 : 0;
  const tae = getTae(Math.max(1, principal - fees), payment, months);
  return {
    label: 'Pagarías al mes',
    figure: whole(payment),
    payment,
    notes: [
      fees > 0
        ? `Con ${whole(fees)} de comisiones, la TAE es del ${percent(tae, 2)}.`
        : `La TAE es del ${percent(tae, 2)}.`,
    ],
    split: loanSplit(principal, sumInterest(schedule)),
    schedule,
  };
}

function simulateEarlyRepayment(v: FormValues, strategy: Strategy): SimulationResult {
  const balance = (v['remainingPrincipal'] ?? 0) * 100;
  const rate = v['currentRate'] ?? 0;
  const months = v['remainingMonths'] ?? 0;
  const left = Math.max(0, balance - (v['extraPayment'] ?? 0) * 100);
  const payment = getMonthlyPayment(balance, rate, months);
  const before = sumInterest(amortizeTerm(balance, rate, months));
  const newPayment = strategy === 'reduce_term' ? payment : getMonthlyPayment(left, rate, months);
  const schedule = amortize({ balance: left, annualRate: rate, payment: newPayment, months }) ?? [];
  const after = sumInterest(schedule);
  const saved = Math.max(0, before - after);
  const savedNote = `Ahorras ${whole(saved)} en intereses.`;
  const split = [
    { value: after, label: 'en intereses que aún pagas' },
    { value: saved, label: 'que ahorras' },
  ];
  if (left === 0) return { label: 'Con eso', figure: 'Terminas ya', notes: [savedNote], split };

  if (strategy === 'reduce_term') {
    const earlier = months - schedule.length;
    return {
      label: 'Terminarías',
      figure:
        earlier === 0 ? 'El mismo mes' : earlier === 1 ? '1 mes antes' : `${earlier} meses antes`,
      notes: [savedNote, `Sigues pagando ${whole(payment)} al mes.`],
      split,
      schedule,
    };
  }
  return {
    label: 'Cada mes pagarías',
    figure: `${whole(payment - newPayment)} menos`,
    notes: [savedNote, `La cuota baja de ${whole(payment)} a ${whole(newPayment)}.`],
    split,
    schedule,
  };
}

interface GrowthInput {
  initial: number;
  monthly: number;
  annualReturn: number;
  years: number;
}

/** Value at the end of each year, contributing at the end of each month. */
export function projectGrowth({
  initial,
  monthly,
  annualReturn,
  years,
}: GrowthInput): YearlyProjection[] {
  const rate = annualReturn / 12 / 100;
  return Array.from({ length: years }, (_, i) => {
    const months = (i + 1) * 12;
    const factor = Math.pow(1 + rate, months);
    const contributions = rate === 0 ? monthly * months : (monthly * (factor - 1)) / rate;
    const total = Math.round(initial * factor) + Math.round(contributions);
    const contributed = initial + monthly * months;
    return { year: i + 1, contributed, returns: total - contributed, total };
  });
}

function simulateInvestment(v: FormValues): SimulationResult {
  const years = v['years'] ?? 0;
  const annualReturn = v['annualReturn'] ?? 0;
  const inflation = v['inflationRate'] ?? 0;
  const input = {
    initial: (v['initialAmount'] ?? 0) * 100,
    monthly: (v['monthlyContribution'] ?? 0) * 100,
    years,
  };
  const finalOf = (rate: number): number =>
    projectGrowth({ ...input, annualReturn: rate })[years - 1]?.total ?? 0;
  const projection = projectGrowth({ ...input, annualReturn });
  const last = projection[projection.length - 1];
  const total = last?.total ?? 0;
  const real = total / Math.pow(1 + inflation / 100, years);
  return {
    label: years === 1 ? 'En un año tendrías' : `En ${years} años tendrías`,
    figure: whole(total),
    notes: [
      `Como ${whole(real)} de hoy, si los precios suben un ${percent(inflation)} al año.`,
      `Nadie asegura esa rentabilidad: con dos puntos menos o más serían ${whole(finalOf(Math.max(0, annualReturn - 2)))} o ${whole(finalOf(annualReturn + 2))}.`,
    ],
    split: [
      { value: last?.contributed ?? 0, label: 'que pones tú' },
      { value: last?.returns ?? 0, label: 'de rendimiento' },
    ],
    projection,
  };
}

function simulateRetirement(v: FormValues): SimulationResult {
  const retirementAge = v['retirementAge'] ?? 0;
  const lifeExpectancy = v['lifeExpectancy'] ?? 0;
  const years = retirementAge - (v['currentAge'] ?? 0);
  const annualReturn = v['expectedReturn'] ?? 0;
  const inflation = v['inflationRate'] ?? 0;
  const target = (v['targetMonthlyIncome'] ?? 0) * 100;
  const savings = (v['currentSavings'] ?? 0) * 100;

  // What the savings must pay: the income with the prices of that year, growing with them
  const income = Math.round(target * Math.pow(1 + inflation / 100, years));
  const payments = (lifeExpectancy - retirementAge) * 12;
  const realRate = ((1 + annualReturn / 100) / (1 + inflation / 100) - 1) / 12;
  const needed =
    realRate <= 0
      ? income * payments
      : Math.round((income * (1 - Math.pow(1 + realRate, -payments))) / realRate);

  const rate = annualReturn / 12 / 100;
  const factor = Math.pow(1 + rate, years * 12);
  const gap = needed - Math.round(savings * factor);
  const monthly =
    gap <= 0 ? 0 : Math.ceil(rate === 0 ? gap / (years * 12) : (gap * rate) / (factor - 1));
  const goal = `cobrar ${whole(target)} de hoy al mes hasta los ${lifeExpectancy} años`;
  return {
    label: 'Tendrías que apartar al mes',
    figure: whole(monthly),
    notes: [
      monthly > 0
        ? `Así llegas a los ${retirementAge} con ${whole(needed)} y puedes ${goal}.`
        : `Con lo que ya tienes ahorrado puedes ${goal}.`,
      'Es aparte de tu pensión pública.',
    ],
    projection: projectGrowth({ initial: savings, monthly, annualReturn, years }),
  };
}

export function simulate(type: SimulationType, form: SimulationForm): SimulationResult {
  switch (type) {
    case 'mortgage':
      return simulateMortgage(form.values, form.hasExtra);
    case 'loan':
      return simulateLoan(form.values, form.hasExtra);
    case 'early_repayment':
      return simulateEarlyRepayment(form.values, form.strategy);
    case 'investment':
      return simulateInvestment(form.values);
    case 'retirement':
      return simulateRetirement(form.values);
  }
}
