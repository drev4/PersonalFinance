import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { PiggyBank } from 'lucide-react';
import type React from 'react';
import { capitalise, toLocalDay } from '../../lib/days';
import { formatMoney } from '../../lib/formatters';
import { getIcon } from '../../lib/icons';
import { monthlyGoalAmount } from '../../lib/monthPlan';
import { cn } from '../../lib/utils';
import type { Goal } from '../../types/api';
import { Button } from '../ui/button';
import { ProgressRow } from '../ui/progress-row';

interface GoalCardProps {
  goal: Goal;
  currency: string;
  onDeposit: () => void;
  onEdit: () => void;
}

/** A goal in progress: what is missing, when it ends and what it needs each month. */
export function GoalCard({ goal, currency, onDeposit, onEdit }: GoalCardProps): React.ReactElement {
  const now = new Date();
  const Icon = getIcon(goal.icon, PiggyBank);
  const money = (cents: number): string => formatMoney(cents, currency, { decimals: 'auto' });
  const monthly = monthlyGoalAmount(goal, now);
  const isLate = !!goal.deadline && goal.deadline.slice(0, 10) < format(now, 'yyyy-MM-dd');
  const end = goal.deadline && format(toLocalDay(goal.deadline), "MMMM 'de' yyyy", { locale: es });
  const date = !end ? 'Sin fecha' : isLate ? `Venció en ${end}` : capitalise(end);
  const pace = monthly > 0 && `a ${formatMoney(monthly, currency, { decimals: 'never' })} al mes`;
  const left = `Faltan ${money(Math.max(0, goal.targetAmount - goal.currentAmount))}`;
  const saved = `${money(goal.currentAmount)} de ${money(goal.targetAmount)}`;
  const percent = (goal.currentAmount / goal.targetAmount) * 100;
  const deposit = { onClick: onDeposit, 'aria-label': `Aportar a ${goal.name}` };
  const edit = (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`Editar ${goal.name}`}
      className="text-left [overflow-wrap:anywhere] hover:underline"
    >
      {goal.name}
    </button>
  );

  return (
    <li className="rounded-card bg-surface text-ink">
      {/* Wide: everything in one row */}
      <div className="grid grid-cols-[42px_minmax(0,1fr)_190px_auto] items-center gap-[22px] px-6 py-4 max-lg:hidden">
        <span className="grid h-[42px] w-[42px] place-items-center rounded-[14px] bg-sunken">
          <Icon size={20} strokeWidth={1.75} className="opacity-80" aria-hidden="true" />
        </span>
        <ProgressRow name={edit} value={left} percent={percent} meta={saved} />
        <p className="text-[15px] leading-normal">
          <b className={cn('block font-semibold', isLate && 'text-warn')}>{date}</b>
          {pace && <span className="text-ink-2">{pace}</span>}
        </p>
        <Button variant="outline" {...deposit}>
          Aportar
        </Button>
      </div>

      <div className="p-[18px] sm:px-6 lg:hidden">
        <div className="mb-2.5 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold leading-[1.3]">{edit}</h2>
          <button
            type="button"
            className="text-[15px] font-semibold text-accent hover:underline"
            {...deposit}
          >
            Aportar
          </button>
        </div>
        <ProgressRow
          name={date}
          value={left}
          percent={percent}
          meta={pace ? `${saved}, ${pace}` : saved}
        />
      </div>
    </li>
  );
}
