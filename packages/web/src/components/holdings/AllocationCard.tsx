import type React from 'react';
import { formatPercent, type Portfolio } from '../../lib/portfolio';
import { SectionCard } from '../ui/section-card';
import { ASSET_TYPES } from './assetTypes';

/** Shades of the accent, from the largest part to the smallest */
const SHADES = [1, 0.6, 0.3, 0.15];

const percentOf = (percent: number): string => (percent < 1 ? '<1 %' : formatPercent(percent, 0));

export function AllocationCard({ parts }: { parts: Portfolio['byType'] }): React.ReactElement {
  return (
    <SectionCard title="Cómo está repartido">
      <div
        className="mb-3.5 mt-2 flex h-3.5 gap-[3px] overflow-hidden rounded-pill sm:h-[18px]"
        aria-hidden="true"
      >
        {parts.map(({ type, percent }, i) => (
          <span
            key={type}
            className="min-w-1 rounded-[3px] bg-accent"
            style={{ width: `${percent}%`, opacity: SHADES[i] }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[15px] sm:grid sm:grid-cols-1 sm:gap-2">
        {parts.map(({ type, percent }) => (
          <li key={type} className="flex gap-1 sm:flex-row-reverse sm:justify-between">
            <b className="font-semibold tabular-nums">{percentOf(percent)}</b>{' '}
            <span className="max-sm:lowercase">{ASSET_TYPES[type].group}</span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
