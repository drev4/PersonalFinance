import type React from 'react';
import { cn } from '../../lib/utils';
import { TopBar } from '../ui/TopBar';

interface SimulatorLayoutProps {
  title: string;
  description: string;
  form: React.ReactNode;
  results: React.ReactNode;
  isLoading?: boolean;
}

export default function SimulatorLayout({
  title,
  description,
  form,
  results,
  isLoading = false,
}: SimulatorLayoutProps): React.ReactElement {
  return (
    <div className="animate-fade-in">
      <TopBar title={title} subtitle={description} back={{ to: '/simulators', label: 'Simular' }} />
      <div className="px-4 pb-10 lg:px-11">
        {/* Two-column layout */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Left column — form (40%) */}
          <div className="w-full lg:w-[40%] lg:flex-shrink-0">
            <div className="rounded-xl border border-gray-200 bg-surface p-6 shadow-sm">{form}</div>
          </div>

          {/* Right column — results (60%) */}
          <div className={cn('w-full lg:flex-1', isLoading && 'opacity-60 pointer-events-none')}>
            {results}
          </div>
        </div>
      </div>
    </div>
  );
}
