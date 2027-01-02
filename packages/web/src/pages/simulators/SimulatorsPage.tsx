import { useState } from 'react';
import type React from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ProjectionDialog } from '../../components/simulators/ProjectionDialog';
import { SaveSimulationDialog } from '../../components/simulators/SaveSimulationDialog';
import { ScheduleDialog } from '../../components/simulators/ScheduleDialog';
import { SliderField } from '../../components/simulators/SliderField';
import { Button } from '../../components/ui/button';
import { Chip } from '../../components/ui/chip';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { TopBar } from '../../components/ui/TopBar';
import { useMonthPlan } from '../../hooks/useMonthPlan';
import { useSavedSimulations } from '../../hooks/useSimulators';
import { formatMoney } from '../../lib/formatters';
import {
  fromApiInputs,
  reconcile,
  simulate,
  SIMULATIONS,
  toApiInputs,
  type Simulation,
  type SimulationForm,
  type SimulationResult,
  type Strategy,
} from '../../lib/simulations';
import { cn } from '../../lib/utils';

/** Share of the income a loan payment should not go over */
const USUAL_LIMIT = 35;

const STRATEGIES: { id: Strategy; label: string }[] = [
  { id: 'reduce_term', label: 'Acabar antes' },
  { id: 'reduce_quota', label: 'Pagar menos al mes' },
];

function getIncomeNote(payment: number, income: number): string {
  const share = Math.round((payment / income) * 100);
  return share > USUAL_LIMIT
    ? `Es el ${share} % de tus ingresos de este mes. Pasa del ${USUAL_LIMIT} % habitual: prueba con más tiempo o menos importe.`
    : `Es el ${share} % de tus ingresos de este mes. Lo habitual es no pasar del ${USUAL_LIMIT} %.`;
}

function Split({ split }: { split: NonNullable<SimulationResult['split']> }): React.ReactElement {
  const total = split.reduce((sum, part) => sum + Math.max(0, part.value), 0) || 1;
  const colors = ['bg-ink', 'bg-accent'];
  return (
    <div className="mt-5 max-sm:hidden">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-pill" aria-hidden="true">
        {split.map((part, i) => (
          <span
            key={part.label}
            className={colors[i]}
            style={{ width: `${(Math.max(0, part.value) / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-3 grid gap-1.5 text-[15px]">
        {split.map((part, i) => (
          <li key={part.label} className="flex items-center gap-2.5">
            <span className={cn('h-2.5 w-2.5 rounded-full', colors[i])} aria-hidden="true" />
            <span>
              <b className="font-semibold tabular-nums">
                {formatMoney(part.value, 'EUR', { decimals: 'never' })}
              </b>{' '}
              {part.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Calculator({
  simulation,
  saved,
}: {
  simulation: Simulation;
  saved: unknown;
}): React.ReactElement {
  const [form, setForm] = useState<SimulationForm>(() => fromApiInputs(simulation, saved));
  const [showMore, setShowMore] = useState(false);
  const [dialog, setDialog] = useState<'save' | 'detail' | null>(null);
  const { plan } = useMonthPlan();

  const { type, extra } = simulation;
  const result = simulate(type, form);
  const isExtraOpen = extra?.mode === 'optional' ? form.hasExtra : showMore;
  const fields = isExtraOpen ? [...simulation.fields, ...extra!.fields] : simulation.fields;
  const interest = type === 'mortgage' || type === 'loan' ? result.split?.[1] : undefined;
  const detailLabel = result.schedule ? 'Ver cuotas' : result.projection && 'Ver año a año';

  return (
    <div className="grid items-start gap-3 sm:gap-5 lg:grid-cols-2">
      <section
        aria-label="Resultado"
        aria-live="polite"
        className="rounded-card bg-accent-soft p-5 text-ink sm:p-7 lg:order-last"
      >
        <p className="text-[15px] font-semibold sm:text-lg">{result.label}</p>
        <p className="font-display text-[46px] font-bold leading-[1.1] tracking-[-0.03em] tabular-nums [overflow-wrap:anywhere] lg:text-[60px]">
          {result.figure}
        </p>
        <div className="mt-2 grid gap-2 text-[15px] leading-normal">
          {result.payment !== undefined && !!plan && plan.income > 0 && (
            <p>{getIncomeNote(result.payment, plan.income)}</p>
          )}
          {result.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
          {interest && (
            <p className="sm:hidden">
              Pagarías <b>{formatMoney(interest.value, 'EUR', { decimals: 'never' })}</b> en
              intereses en total.
            </p>
          )}
        </div>
        {result.split && <Split split={result.split} />}
        <div className="mt-6 flex flex-wrap gap-2.5 max-lg:hidden">
          <Button onClick={() => setDialog('save')}>Guardar</Button>
          {detailLabel && (
            <Button variant="outline" onClick={() => setDialog('detail')}>
              {detailLabel}
            </Button>
          )}
        </div>
      </section>

      <section
        aria-label="Datos"
        className="grid gap-5 rounded-card bg-surface p-[18px] text-ink sm:p-7"
      >
        {type === 'early_repayment' && (
          <div role="group" aria-label="Para qué" className="flex flex-wrap gap-2">
            {STRATEGIES.map(({ id, label }) => (
              <Chip
                key={id}
                active={form.strategy === id}
                onClick={() => setForm((f) => ({ ...f, strategy: id }))}
              >
                {label}
              </Chip>
            ))}
          </div>
        )}
        {fields.map((field) => (
          <SliderField
            key={field.key}
            field={field}
            value={form.values[field.key] ?? field.initial}
            onChange={(value) =>
              setForm((f) => ({
                ...f,
                values: reconcile(type, { ...f.values, [field.key]: value }, field.key),
              }))
            }
          />
        ))}
        {extra && (
          <Button
            variant="quiet"
            size="inline"
            className="-ml-2 justify-self-start"
            aria-expanded={isExtraOpen}
            onClick={() =>
              extra.mode === 'optional'
                ? setForm((f) => ({ ...f, hasExtra: !f.hasExtra }))
                : setShowMore((v) => !v)
            }
          >
            {isExtraOpen ? extra.hide : extra.show}
          </Button>
        )}
      </section>

      <div className="grid gap-2.5 lg:hidden">
        <Button size="lg" onClick={() => setDialog('save')}>
          Guardar simulación
        </Button>
        {detailLabel && (
          <Button size="lg" variant="outline" onClick={() => setDialog('detail')}>
            {detailLabel}
          </Button>
        )}
      </div>

      {dialog === 'save' && (
        <SaveSimulationDialog
          type={type}
          inputs={toApiInputs(simulation, form)}
          name={simulation.label}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'detail' && result.schedule && (
        <ScheduleDialog
          title={simulation.label}
          schedule={result.schedule}
          currency="EUR"
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'detail' && !result.schedule && result.projection && (
        <ProjectionDialog projection={result.projection} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}

export default function SimulatorsPage(): React.ReactElement {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: saved } = useSavedSimulations();
  const [isChoosing, setIsChoosing] = useState(false);

  const simulation = slug ? SIMULATIONS.find((s) => s.slug === slug) : SIMULATIONS[0];
  if (!simulation) return <Navigate to="/simulators" replace />;

  const savedInputs: unknown = (location.state as { savedInputs?: unknown } | null)?.savedInputs;
  const choose = (next: Simulation): void => {
    setIsChoosing(false);
    navigate(`/simulators/${next.slug}`, { replace: true });
  };

  return (
    <div className="animate-fade-in">
      <TopBar
        hideActionOnMobile
        action={
          <Button variant="outline" asChild>
            <Link to="/simulators/saved">Guardadas{saved ? ` (${saved.length})` : ''}</Link>
          </Button>
        }
      />
      <div className="px-4 pb-10 lg:px-11">
        <div className="max-sm:hidden">
          <h2 className="mb-4 mt-2 font-display text-[26px] font-semibold leading-[1.3] tracking-[-0.02em]">
            ¿Qué quieres calcular?
          </h2>
          <div role="group" aria-label="Cálculo" className="mb-[22px] flex flex-wrap gap-2">
            {SIMULATIONS.map((s) => (
              <Chip key={s.slug} active={s === simulation} onClick={() => choose(s)}>
                {s.label}
              </Chip>
            ))}
          </div>
        </div>
        <div className="mb-4 flex items-center justify-between gap-4 pl-1 sm:hidden">
          <h2 className="font-display text-xl font-semibold leading-[1.2] tracking-[-0.02em]">
            {simulation.label}
          </h2>
          <Button variant="quiet" size="inline" onClick={() => setIsChoosing(true)}>
            Calcular otra cosa
          </Button>
        </div>

        {/* A new calculation starts from its own values */}
        <Calculator
          key={`${simulation.slug}-${location.key}`}
          simulation={simulation}
          saved={savedInputs}
        />
        {!!saved?.length && (
          <Button variant="quiet" className="mt-2 w-full sm:hidden" asChild>
            <Link to="/simulators/saved">Ver guardadas ({saved.length})</Link>
          </Button>
        )}
      </div>

      <Dialog open={isChoosing} onOpenChange={setIsChoosing}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>¿Qué quieres calcular?</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            {SIMULATIONS.map((s) => (
              <Chip key={s.slug} active={s === simulation} onClick={() => choose(s)}>
                {s.label}
              </Chip>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
