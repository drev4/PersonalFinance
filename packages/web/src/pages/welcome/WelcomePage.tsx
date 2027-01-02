import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addMonths, format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { createAccount } from '../../api/accounts.api';
import { updateMe } from '../../api/auth.api';
import { createGoal } from '../../api/goals.api';
import { createRecurring } from '../../api/recurring.api';
import { Button } from '../../components/ui/button';
import { Chip } from '../../components/ui/chip';
import { CurrencySelect } from '../../components/ui/currency-select';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { useAccounts } from '../../hooks/useAccounts';
import { useCategories } from '../../hooks/useCategories';
import { amountToCents, cleanAmount } from '../../lib/amountInput';
import { COMMON_PAYMENTS, GOAL_IDEAS, goalFromMonthly, monthlyPayment } from '../../lib/firstDay';
import { currencySymbol, formatMoney } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { useAuthStore } from '../../stores/authStore';

const OTHER = 'Otro';
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const TERMS = [
  { months: 6, label: '6 meses' },
  { months: 12, label: '1 año' },
  { months: 24, label: '2 años' },
  { months: 60, label: '5 años' },
];
const TITLES = [
  '¿Cuánto ingresas al mes?',
  '¿Qué pagas todos los meses?',
  '¿Cuánto quieres apartar?',
];

interface AmountFieldProps {
  id: string;
  label: string;
  value: string;
  currency: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  /** Day of the month, when it repeats */
  day?: number;
  onDayChange?: (day: number) => void;
}

function AmountField({
  id,
  label,
  value,
  currency,
  onChange,
  autoFocus,
  day,
  onDayChange,
}: AmountFieldProps): React.ReactElement {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-semibold">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          placeholder="0"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(cleanAmount(e.target.value))}
          className="pr-12"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[15px] text-ink-2"
        >
          {currencySymbol(currency)}
        </span>
      </div>
      {onDayChange && (
        <Select
          aria-label={`Día de ${label}`}
          value={day}
          onChange={(e) => onDayChange(Number(e.target.value))}
          className="mt-1 h-11 w-auto border-transparent bg-transparent pl-0 text-[13px] text-ink-2"
        >
          {DAYS.map((d) => (
            <option key={d} value={d}>
              Día {d}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}

interface SummaryProps {
  step: number;
  currency: string;
  income: number;
  fixed: number;
  goal: number;
}

/** What the month looks like with what has been typed so far. */
function Summary({ step, currency, income, fixed, goal }: SummaryProps): React.ReactElement {
  const money = (cents: number): string => formatMoney(cents, currency, { decimals: 'auto' });
  const free = income - fixed - goal;
  const parts = [
    { id: 'fixed', value: fixed, bar: 'bg-ink' },
    { id: 'goal', value: goal, bar: 'bg-ink opacity-60' },
    { id: 'free', value: Math.max(0, free), bar: 'bg-accent' },
  ].filter((part) => part.value > 0);
  const rows = [
    ['Ingresos', money(income)],
    ...(step > 0 ? [['Pagos fijos', money(-fixed)]] : []),
    ...(step > 1 ? [['Metas', money(-goal)]] : []),
  ];
  const next = ['Después: qué pagas todos los meses.', 'Después: cuánto quieres apartar.'][step];

  return (
    <aside aria-label="Así va quedando tu mes" className="rounded-card bg-accent-soft p-5 lg:p-7">
      <p className="text-lg font-semibold">Así va quedando tu mes</p>
      <p aria-live="polite">
        <strong className="block font-display text-[40px] font-bold leading-[1.2] tracking-[-0.035em] tabular-nums lg:text-5xl lg:leading-[1.2]">
          {money(free)}
        </strong>
        <span className="text-[15px]">
          {free < 0
            ? 'Tus pagos superan tus ingresos'
            : ['para empezar', 'libres después de tus pagos fijos', 'libres para gastar'][step]}
        </span>
      </p>
      <div
        aria-hidden="true"
        className="mb-4 mt-5 flex h-[18px] gap-[3px] overflow-hidden rounded-full"
      >
        {parts.length === 0 && <div className="w-full bg-ink opacity-10" />}
        {parts.map((part) => (
          <div
            key={part.id}
            style={{ flexGrow: part.value }}
            className={cn('basis-0 rounded-[3px]', part.bar)}
          />
        ))}
      </div>
      <dl className="text-[15px]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-1.5">
            <dt>{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {next && <p className="mt-3.5 border-t border-ink pt-4 text-[15px]">{next}</p>}
    </aside>
  );
}

interface Payment {
  amount: string;
  day: number;
}

function FirstDay(): React.ReactElement {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { data: categories = [] } = useCategories();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const [step, setStep] = useState(0);
  const [currency, setCurrency] = useState(user?.baseCurrency ?? 'EUR');
  const [income, setIncome] = useState<Payment>({ amount: '', day: 1 });
  const [accountName, setAccountName] = useState('Cuenta principal');
  const [balance, setBalance] = useState('');
  /** By name, in the order they were ticked */
  const [payments, setPayments] = useState<Record<string, Payment>>({});
  const [otherName, setOtherName] = useState('');
  const [goalAmount, setGoalAmount] = useState('');
  const [goalIdea, setGoalIdea] = useState(GOAL_IDEAS[0]);
  const [months, setMonths] = useState(12);
  const [hasTried, setHasTried] = useState(false);

  /** What is already saved, so that a second try does not save it twice */
  const saved = useRef({ accountId: '', entries: new Set<string>() });

  useEffect(() => {
    if (step > 0) headingRef.current?.focus();
  }, [step]);

  const incomeCents = amountToCents(income.amount);
  const goalCents = amountToCents(goalAmount);
  const selected = Object.entries(payments);
  const fixedCents = selected.reduce((sum, [, p]) => sum + amountToCents(p.amount), 0);
  const isIncomplete =
    step === 0
      ? accountName.trim() === ''
      : step === 1 &&
        selected.some(
          ([name, p]) =>
            amountToCents(p.amount) === 0 || (name === OTHER && otherName.trim() === ''),
        );

  function togglePayment(name: string): void {
    setPayments(({ [name]: current, ...rest }) =>
      current ? rest : { ...rest, [name]: { amount: '', day: 1 } },
    );
  }
  function editPayment(name: string, data: Partial<Payment>): void {
    setPayments((all) => ({ ...all, [name]: { amount: '', day: 1, ...all[name], ...data } }));
  }

  const save = useMutation({
    mutationFn: async () => {
      const now = new Date();
      if (currency !== user?.baseCurrency) {
        const updated = await updateMe({ baseCurrency: currency });
        const { accessToken, setAuth } = useAuthStore.getState();
        if (accessToken) setAuth(updated, accessToken);
      }

      saved.current.accountId ||= (
        await createAccount({
          name: accountName.trim(),
          type: 'checking',
          currency,
          initialBalance: amountToCents(balance),
        })
      )._id;
      const account = { accountId: saved.current.accountId, currency };

      const entries = [
        {
          type: 'income' as const,
          name: 'Ingresos del mes',
          category: 'Salario',
          amount: incomeCents,
          day: income.day,
        },
        ...selected.map(([name, p]) => ({
          type: 'expense' as const,
          name: name === OTHER ? otherName.trim() : name,
          category: COMMON_PAYMENTS.find((c) => c.name === name)?.category,
          amount: amountToCents(p.amount),
          day: p.day,
        })),
      ].filter((entry) => entry.amount > 0);
      for (const entry of entries) {
        const key = `${entry.type}-${entry.name}`;
        if (saved.current.entries.has(key)) continue;
        await createRecurring(monthlyPayment(entry, account, categories, now));
        saved.current.entries.add(key);
      }

      // The last one: if it fails, there is nothing after it to repeat
      if (goalCents > 0 && goalIdea) {
        const { name, icon } = goalIdea;
        await createGoal(goalFromMonthly({ name, icon }, goalCents, months, now));
      }
    },
    onSuccess: () => {
      navigate('/dashboard', { replace: true });
      void queryClient.invalidateQueries();
    },
  });

  function next(): void {
    if (isIncomplete) {
      setHasTried(true);
      return;
    }
    setHasTried(false);
    if (step < 2) setStep(step + 1);
    else save.mutate();
  }

  const ideaChips = GOAL_IDEAS.map((idea) => (
    <Chip key={idea.label} active={idea === goalIdea} onClick={() => setGoalIdea(idea)}>
      {idea.label}
    </Chip>
  ));

  return (
    <div className="min-h-dvh bg-ground px-4 pb-10 pt-6 text-ink lg:px-14 lg:pt-10">
      <header className="flex items-center justify-between gap-4">
        <p className="font-display text-xl font-bold leading-normal tracking-[-0.02em] lg:text-2xl">
          Finanzas
        </p>
        <Button asChild variant="quiet" size="inline">
          <Link to="/dashboard">Hacerlo luego</Link>
        </Button>
      </header>

      <main className="mx-auto mt-6 grid max-w-[1060px] items-start gap-8 lg:mt-11 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-[72px]">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            next();
          }}
        >
          <p className="text-[15px] font-semibold text-ink-2">Paso {step + 1} de 3</p>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-2 font-display text-[32px] font-semibold leading-[1.15] tracking-[-0.03em] outline-none lg:text-[40px]"
          >
            {TITLES[step]}
          </h1>
          <p className="mb-6 mt-2.5 text-[15px] leading-normal lg:text-lg">
            {
              [
                'Con una cifra aproximada basta. Podrás corregirla cuando quieras.',
                'Marca lo que reconozcas y pon un importe aproximado. Podrás corregirlo cuando quieras.',
                'Lo que apartas deja de contar como dinero para gastar. Si no lo tienes claro, déjalo en blanco.',
              ][step]
            }
          </p>

          {step === 0 && (
            <div className="grid gap-x-3.5 gap-y-5 sm:grid-cols-2">
              <AmountField
                id="income"
                label="Ingresos al mes"
                autoFocus
                currency={currency}
                value={income.amount}
                onChange={(amount) => setIncome((i) => ({ ...i, amount }))}
                day={income.day}
                onDayChange={(day) => setIncome((i) => ({ ...i, day }))}
              />
              <div>
                <label htmlFor="currency" className="mb-1.5 block text-[15px] font-semibold">
                  Moneda
                </label>
                <CurrencySelect
                  id="currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="account" className="mb-1.5 block text-[15px] font-semibold">
                  ¿En qué cuenta los recibes?
                </label>
                <Input
                  id="account"
                  maxLength={100}
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                />
              </div>
              <AmountField
                id="balance"
                label="¿Cuánto hay ahora?"
                currency={currency}
                value={balance}
                onChange={setBalance}
              />
            </div>
          )}

          {step === 1 && (
            <>
              <div role="group" aria-label="Pagos fijos" className="mb-7 flex flex-wrap gap-2">
                {[...COMMON_PAYMENTS.map((p) => p.name), OTHER].map((name) => (
                  <Chip key={name} active={name in payments} onClick={() => togglePayment(name)}>
                    {name}
                  </Chip>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-x-3.5 gap-y-4 sm:grid-cols-3">
                {selected
                  .filter(([name]) => name !== OTHER)
                  .map(([name, p]) => (
                    <AmountField
                      key={name}
                      id={`payment-${name}`}
                      label={name === 'Alquiler o hipoteca' ? 'Alquiler' : name}
                      currency={currency}
                      value={p.amount}
                      onChange={(amount) => editPayment(name, { amount })}
                      day={p.day}
                      onDayChange={(day) => editPayment(name, { day })}
                    />
                  ))}
              </div>
              {payments[OTHER] && (
                <div className="mt-4 grid grid-cols-2 gap-x-3.5 sm:grid-cols-3">
                  <div>
                    <label htmlFor="other" className="mb-1.5 block text-[15px] font-semibold">
                      ¿Qué es?
                    </label>
                    <Input
                      id="other"
                      maxLength={100}
                      value={otherName}
                      onChange={(e) => setOtherName(e.target.value)}
                    />
                  </div>
                  <AmountField
                    id="other-amount"
                    label="Importe"
                    currency={currency}
                    value={payments[OTHER].amount}
                    onChange={(amount) => editPayment(OTHER, { amount })}
                    day={payments[OTHER].day}
                    onDayChange={(day) => editPayment(OTHER, { day })}
                  />
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <div className="grid gap-6">
              <div className="max-w-60">
                <AmountField
                  id="goal"
                  label="Al mes"
                  currency={currency}
                  value={goalAmount}
                  onChange={setGoalAmount}
                />
              </div>
              <div role="group" aria-label="Para qué">
                <p className="mb-2.5 text-[15px] font-semibold">¿Para qué?</p>
                <div className="flex flex-wrap gap-2">{ideaChips}</div>
              </div>
              <div role="group" aria-label="Durante cuánto tiempo">
                <p className="mb-2.5 text-[15px] font-semibold">¿Durante cuánto tiempo?</p>
                <div className="flex flex-wrap gap-2">
                  {TERMS.map((term) => (
                    <Chip
                      key={term.months}
                      active={term.months === months}
                      onClick={() => setMonths(term.months)}
                    >
                      {term.label}
                    </Chip>
                  ))}
                </div>
              </div>
              {goalCents > 0 && (
                <p role="status" className="text-[15px]">
                  En {format(addMonths(new Date(), months), "MMMM 'de' yyyy", { locale: es })}{' '}
                  tendrás{' '}
                  <strong className="tabular-nums">
                    {formatMoney(goalCents * months, currency, { decimals: 'auto' })}
                  </strong>
                  .
                </p>
              )}
            </div>
          )}

          {hasTried && isIncomplete && (
            <p role="alert" className="mt-4 text-[15px] font-semibold text-danger">
              {step === 0
                ? 'Pon un nombre a la cuenta.'
                : 'Completa los pagos marcados o quita los que no conozcas.'}
            </p>
          )}
          {save.isError && (
            <p role="alert" className="mt-4 text-[15px] font-semibold text-danger">
              No se pudo guardar todo. {save.error.message} Pulsa «Terminar» para guardar lo que
              falta.
            </p>
          )}

          <div className="mt-7 flex flex-wrap gap-2.5">
            <Button type="submit" isLoading={save.isPending}>
              {step === 2 ? 'Terminar' : 'Continuar'}
            </Button>
            {/* Once something is saved, changing it here would have no effect */}
            {step > 0 && !save.isPending && !saved.current.accountId && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setHasTried(false);
                  setStep(step - 1);
                }}
              >
                Atrás
              </Button>
            )}
          </div>
          {step === 0 && user && !user.emailVerified && (
            <p className="mt-7 text-[13px] text-ink-2">
              Te hemos enviado un correo para confirmar tu dirección. Puedes abrirlo luego.
            </p>
          )}
        </form>

        <Summary
          step={step}
          currency={currency}
          income={incomeCents}
          fixed={fixedCents}
          goal={goalCents}
        />
      </main>
    </div>
  );
}

/** First day: three questions that give the month its figures. Only for whoever has no accounts yet. */
export default function WelcomePage(): React.ReactElement {
  const { data: accounts, isError, refetch } = useAccounts();
  // The accounts it creates must not take the user out halfway
  const hasStarted = useRef(false);

  if (accounts && !hasStarted.current) {
    if (accounts.length > 0) return <Navigate to="/dashboard" replace />;
    hasStarted.current = true;
  }
  if (hasStarted.current) return <FirstDay />;

  return (
    <div className="grid min-h-dvh place-items-center bg-ground text-ink">
      {isError ? (
        <div role="alert" className="text-center text-[15px]">
          <p className="mb-4">No se pudo cargar esta página.</p>
          <Button variant="outline" onClick={() => void refetch()}>
            Reintentar
          </Button>
        </div>
      ) : (
        <div role="status" aria-label="Cargando">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
        </div>
      )}
    </div>
  );
}
