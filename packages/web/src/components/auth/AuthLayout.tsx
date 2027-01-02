import type React from 'react';
import { cn } from '../../lib/utils';

/** A typical month, to show what the app is about. */
const SAMPLE_MONTH = [
  { label: 'Pagos fijos', share: 39.3, bar: 'bg-ink' },
  { label: 'Metas', share: 14, bar: 'bg-ink opacity-60' },
  { label: 'Ya gastado', share: 24, bar: 'bg-ink opacity-35' },
  { label: 'Libre', share: 22.7, bar: 'bg-accent' },
];

function Pitch({ className }: { className?: string }): React.ReactElement {
  return (
    <div className={className}>
      <p className="max-w-[480px] font-display text-4xl font-bold leading-[1.08] tracking-[-0.035em] lg:text-[56px] lg:leading-[1.05]">
        Sabrás cuánto puedes gastar sin hacer cuentas.
      </p>
      <ul aria-hidden="true" className="mt-7 flex gap-[3px] lg:mt-12">
        {SAMPLE_MONTH.map(({ label, share, bar }, i) => (
          <li key={label} style={{ flexGrow: share }} className="basis-0 lg:min-w-max">
            <div
              className={cn(
                'h-4 rounded-[3px] lg:h-[22px]',
                i === 0 && 'rounded-l-full',
                i === SAMPLE_MONTH.length - 1 && 'rounded-r-full',
                bar,
              )}
            />
            <p
              className={cn(
                'mt-3.5 pr-2 text-[15px] max-lg:hidden',
                label === 'Libre' && 'font-bold text-accent',
              )}
            >
              {label}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface AuthLayoutProps {
  title: string;
  intro?: React.ReactNode;
  /** On small screens, puts what the app is about in place of the title */
  showPitch?: boolean;
  children?: React.ReactNode;
}

/** Frame of the pages outside the session: the form on one side, what the app is about on the other. */
export function AuthLayout({
  title,
  intro,
  showPitch = false,
  children,
}: AuthLayoutProps): React.ReactElement {
  return (
    <div className="flex min-h-dvh flex-col bg-surface text-ink lg:grid lg:grid-cols-2">
      <div className="flex flex-1 flex-col lg:px-14 lg:py-10">
        <header
          className={cn(
            'px-6 pt-8 lg:p-0',
            showPitch && 'bg-accent-soft pb-[30px] pt-14 lg:bg-transparent',
          )}
        >
          <p className="font-display text-xl font-bold leading-normal tracking-[-0.02em] lg:text-2xl">
            Finanzas
          </p>
          {showPitch && <Pitch className="mt-6 lg:hidden" />}
        </header>
        <main className="mx-auto flex w-full max-w-[428px] flex-1 flex-col px-6 pb-8 pt-7 lg:max-w-[380px] lg:justify-center lg:px-0">
          <h1
            className={cn(
              'font-display text-[32px] font-semibold leading-[1.15] tracking-[-0.03em] lg:text-4xl',
              showPitch && 'max-lg:sr-only',
            )}
          >
            {title}
          </h1>
          {intro && <div className="mt-3 text-[15px] leading-normal">{intro}</div>}
          {children && (
            <div className={cn('flex flex-1 flex-col lg:mt-7 lg:flex-none', !showPitch && 'mt-7')}>
              {children}
            </div>
          )}
        </main>
      </div>
      <aside className="flex flex-col justify-center bg-accent-soft p-14 max-lg:hidden">
        <Pitch />
      </aside>
    </div>
  );
}

/** "¿Es tu primera vez? Crea una cuenta" */
export function AuthFooter({ children }: { children: React.ReactNode }): React.ReactElement {
  return <p className="mt-5 text-[15px] max-lg:text-center">{children}</p>;
}

export const AUTH_LINK =
  'inline-flex min-h-11 items-center rounded-sm text-[15px] font-semibold text-accent hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-accent';
