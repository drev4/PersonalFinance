import type React from 'react';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';
import { TopBar } from '../ui/TopBar';

interface PlanPageProps {
  /** Defaults to the name of the section */
  title?: string;
  subtitle?: string;
  /** Page this one hangs from, when it is not a tab */
  back?: { to: string; label: string };
  /** The page's main action: next to the title, or next to the headline on small screens */
  action?: { label: string; onClick: () => void };
  /** When a card of the page already has it on small screens */
  hideMobileAction?: boolean;
  /** The figure that sums up the page, the sentence it starts and, next to them, a chart */
  headline?: { value: string; text: React.ReactNode; aside?: React.ReactNode };
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  children: React.ReactNode;
}

/** Frame of the tabs of Plan and Patrimonio: title, action, headline and the loading and error states. */
export function PlanPage({
  title,
  subtitle,
  back,
  action,
  hideMobileAction = false,
  headline,
  isLoading,
  isError,
  onRetry,
  children,
}: PlanPageProps): React.ReactElement {
  return (
    <div className="animate-fade-in">
      <TopBar
        title={title}
        subtitle={subtitle}
        back={back}
        hideActionOnMobile
        action={
          action && (
            <Button variant="outline" onClick={action.onClick}>
              {action.label}
            </Button>
          )
        }
      />
      <div className="px-4 pb-10 lg:px-11">
        {isError ? (
          <div role="alert" className="rounded-card bg-surface p-6">
            <p className="mb-4 text-[15px] text-ink-2">No se pudo cargar esta página.</p>
            <Button variant="outline" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        ) : isLoading ? (
          <div role="status" aria-label="Cargando" className="grid gap-5">
            <Skeleton className="h-12 w-72 max-w-full" />
            <Skeleton className="h-64 rounded-card" />
          </div>
        ) : (
          <>
            <div
              className={cn(
                'mb-[18px] flex items-end justify-between gap-4 px-1 sm:mb-[22px] sm:mt-2 sm:px-0',
                headline?.aside && 'sm:grid sm:grid-cols-[minmax(0,330px)_minmax(0,1fr)] sm:gap-8',
              )}
            >
              {headline && (
                <p
                  className={cn(
                    'flex flex-col gap-x-4',
                    headline.aside ? 'gap-y-1.5' : 'sm:flex-row sm:flex-wrap sm:items-baseline',
                  )}
                >
                  <strong className="font-display text-[38px] font-bold leading-[1.1] tracking-[-0.03em] tabular-nums lg:text-[44px]">
                    {headline.value}
                  </strong>
                  <span className="text-[15px] sm:text-lg">{headline.text}</span>
                </p>
              )}
              {headline?.aside && <div className="max-sm:hidden">{headline.aside}</div>}
              {action && !hideMobileAction && (
                <Button
                  variant="quiet"
                  size="inline"
                  className="-mb-3 ml-auto sm:hidden"
                  onClick={action.onClick}
                >
                  {action.label}
                </Button>
              )}
            </div>
            {children}
          </>
        )}
      </div>
    </div>
  );
}
