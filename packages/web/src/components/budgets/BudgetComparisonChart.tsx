import type React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '../../lib/formatters';
import type { BudgetItemProgress } from '../../types/api';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function truncate(str: string, max = 12): string {
  return str.length > max ? str.slice(0, max) + '…' : str;
}

interface ChartRow {
  name: string;
  fullName: string;
  budgeted: number;
  spent: number;
  color: string;
  status: BudgetItemProgress['status'];
}

function buildChartData(items: BudgetItemProgress[]): ChartRow[] {
  return items.map((item) => ({
    name: truncate(item.categoryName),
    fullName: item.categoryName,
    budgeted: item.budgeted / 100,
    spent: item.spent / 100,
    color: item.categoryColor,
    status: item.status,
  }));
}

function barColor(status: BudgetItemProgress['status']): string {
  if (status === 'exceeded') return 'var(--color-danger)';
  if (status === 'warning') return 'var(--color-warn)';
  return 'var(--color-accent)';
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────

interface TooltipPayload {
  name: string;
  value: number;
  payload: ChartRow;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayload[];
}

function CustomTooltip({ active, payload }: CustomTooltipProps): React.ReactElement | null {
  if (!active || !payload || payload.length < 2) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const budgeted = payload.find((p) => p.name === 'Presupuestado');
  const spent = payload.find((p) => p.name === 'Gastado');
  const pct = budgeted?.value ? ((spent?.value ?? 0) / budgeted.value) * 100 : 0;

  return (
    <div className="rounded-lg border border-gray-200 bg-surface px-3 py-2.5 shadow-md text-xs">
      <p className="mb-1.5 font-semibold text-gray-800">{row.fullName}</p>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-gray-500">
            <span className="inline-block h-2 w-2 rounded-full bg-ink-2" />
            Presupuestado
          </span>
          <span className="font-medium text-gray-900">
            {formatCurrency((budgeted?.value ?? 0) * 100, 'EUR')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-gray-500">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: barColor(row.status) }}
            />
            Gastado
          </span>
          <span className="font-medium" style={{ color: barColor(row.status) }}>
            {formatCurrency((spent?.value ?? 0) * 100, 'EUR')}
          </span>
        </div>
        <div className="mt-0.5 border-t border-gray-100 pt-1 flex items-center justify-between">
          <span className="text-gray-400">Uso</span>
          <span className="font-semibold" style={{ color: barColor(row.status) }}>
            {pct.toFixed(0)}%
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

interface BudgetComparisonChartProps {
  items: BudgetItemProgress[];
}

export function BudgetComparisonChart({ items }: BudgetComparisonChartProps): React.ReactElement {
  const data = buildChartData(items);

  if (data.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-gray-400">Sin categorías en este presupuesto.</p>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={Math.max(220, data.length * 52)}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
        barCategoryGap="28%"
        barGap={4}
      >
        <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="var(--color-line)" />
        <XAxis
          type="number"
          tickFormatter={(v: number) => `${v}€`}
          tick={{ fontSize: 11, fill: 'var(--color-ink-2)' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={84}
          tick={{ fontSize: 11, fill: 'var(--color-ink-2)' }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--color-ground)' }} />
        <Legend
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: 12, color: 'var(--color-ink-2)', paddingTop: 8 }}
        />
        <Bar
          dataKey="budgeted"
          name="Presupuestado"
          fill="var(--color-ink-2)"
          radius={[0, 4, 4, 0]}
          maxBarSize={16}
        />
        <Bar
          dataKey="spent"
          fill="var(--color-accent)"
          name="Gastado"
          radius={[0, 4, 4, 0]}
          maxBarSize={16}
        >
          {/* recharts only finds the cells when they are direct children */}
          {data.map((entry) => (
            <Cell key={entry.fullName} fill={barColor(entry.status)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
