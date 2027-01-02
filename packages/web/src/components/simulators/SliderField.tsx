import { useId, useState } from 'react';
import type React from 'react';
import { amountToCents, cleanAmount } from '../../lib/amountInput';
import { formatMoney } from '../../lib/formatters';
import type { FieldUnit, SimulationField } from '../../lib/simulations';

function formatValue(value: number, unit: FieldUnit): string {
  switch (unit) {
    case 'money':
      return formatMoney(Math.round(value * 100), 'EUR', { decimals: 'auto' });
    case 'percent':
      return `${value.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} %`;
    case 'months':
      return value === 1 ? '1 mes' : `${value} meses`;
    default:
      return value === 1 ? '1 año' : `${value} años`;
  }
}

/** Typed amounts can go past the slider, which only covers the usual range. */
function clamp(value: number, { unit, min, max }: SimulationField): number {
  const isMoney = unit === 'money';
  const low = isMoney ? Math.min(min, 1) : min;
  const clamped = Math.min(isMoney ? max * 10 : max, Math.max(low, value));
  return isMoney || unit === 'percent' ? clamped : Math.round(clamped);
}

interface SliderFieldProps {
  field: SimulationField;
  value: number;
  onChange: (value: number) => void;
}

/** A slider whose value can also be typed. */
export function SliderField({ field, value, onChange }: SliderFieldProps): React.ReactElement {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const text = formatValue(value, field.unit);

  function commit(): void {
    if (typed) onChange(clamp(amountToCents(typed) / 100, field));
    setTyped(null);
  }

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-[15px] font-semibold">
          {field.label}
        </label>
        <input
          type="text"
          inputMode="decimal"
          aria-label={`${field.label}, escribir el valor`}
          className="-mr-2 w-36 rounded-[10px] bg-transparent px-2 py-1 text-right font-display text-xl font-semibold tabular-nums hover:bg-sunken focus:bg-sunken focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          value={typed ?? text}
          onFocus={(e) => {
            setTyped(String(value).replace('.', ','));
            const input = e.target;
            requestAnimationFrame(() => input.select());
          }}
          onChange={(e) => setTyped(cleanAmount(e.target.value))}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </div>
      <input
        id={id}
        type="range"
        min={field.min}
        max={field.max}
        step={field.step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-8 w-full cursor-pointer accent-accent"
      />
    </div>
  );
}
