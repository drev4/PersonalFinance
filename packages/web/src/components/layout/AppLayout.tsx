import { Plus, Search } from 'lucide-react';
import { Suspense, useEffect } from 'react';
import type React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useMe } from '../../hooks/useAuth';
import { findLocation, SECTIONS, type Section } from '../../lib/navigation';
import { cn } from '../../lib/utils';
import { useUiStore } from '../../stores/uiStore';
import { CommandPalette } from '../search/CommandPalette';
import { QuickAddDialog } from '../transactions/QuickAddDialog';
import { UserAvatar, useDisplayName } from './UserAvatar';

const FOCUS =
  'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-accent';

function itemClass(isCurrent: boolean): string {
  return cn(
    'flex min-h-[46px] w-full items-center gap-3 rounded-[14px] px-3 text-left text-[15px] transition-colors',
    FOCUS,
    isCurrent ? 'bg-accent-soft font-semibold text-accent' : 'font-medium text-ink hover:bg-sunken',
  );
}

interface NavigationProps {
  current: Section | undefined;
  isSettings: boolean;
}

function Sidebar({ current, isSettings }: NavigationProps): React.ReactElement {
  const openPalette = useUiStore((s) => s.openPalette);
  const openAdd = useUiStore((s) => s.openAdd);
  const displayName = useDisplayName();

  return (
    <aside className="hidden w-[236px] shrink-0 flex-col overflow-y-auto border-r border-line px-4 pb-5 pt-7 lg:flex">
      <div className="px-3 pb-[22px] font-display text-2xl font-bold leading-normal tracking-[-0.02em]">
        Finanzas
      </div>

      <button
        type="button"
        onClick={() => openAdd()}
        aria-keyshortcuts="n"
        className={cn(
          'flex min-h-12 items-center gap-2.5 rounded-pill bg-accent px-4 text-[15px] font-semibold text-on-accent transition hover:brightness-95',
          FOCUS,
        )}
      >
        <Plus size={18} aria-hidden="true" />
        Añadir
        <kbd className="ml-auto font-sans text-[13px] font-medium opacity-80" aria-hidden="true">
          N
        </kbd>
      </button>

      <nav className="mt-[22px] flex flex-col gap-1" aria-label="Principal">
        {SECTIONS.map((section) => (
          <Link
            key={section.label}
            to={section.tabs[0].to}
            aria-current={section === current ? 'true' : undefined}
            className={itemClass(section === current)}
          >
            <section.icon size={20} strokeWidth={1.75} aria-hidden="true" />
            {section.label}
          </Link>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-1 pt-6">
        <button type="button" onClick={openPalette} className={itemClass(false)}>
          <Search size={20} strokeWidth={1.75} aria-hidden="true" />
          Buscar
          <kbd className="ml-auto font-sans text-[13px] opacity-80" aria-hidden="true">
            ⌘K
          </kbd>
        </button>
        <Link
          to="/settings"
          aria-label={`Ajustes de ${displayName}`}
          aria-current={isSettings ? 'true' : undefined}
          className={itemClass(isSettings)}
        >
          <UserAvatar className="-ml-1 h-7 w-7 text-[11px]" />
          <span className="truncate">{displayName}</span>
        </Link>
      </div>
    </aside>
  );
}

/** Bottom bar on small screens: the same four destinations, with Añadir within thumb reach. */
function TabBar({ current }: Pick<NavigationProps, 'current'>): React.ReactElement {
  const openAdd = useUiStore((s) => s.openAdd);

  const links = SECTIONS.map((section) => (
    <Link
      key={section.label}
      to={section.tabs[0].to}
      aria-current={section === current ? 'true' : undefined}
      className={cn(
        'flex min-h-12 flex-col items-center justify-center gap-1.5 rounded-[10px] text-[11.5px] leading-none',
        FOCUS,
        section === current ? 'font-bold text-accent' : 'font-medium text-ink-2',
      )}
    >
      <section.icon size={22} strokeWidth={1.75} aria-hidden="true" />
      {section.label}
    </Link>
  ));
  links.splice(
    2,
    0,
    <button
      key="add"
      type="button"
      onClick={() => openAdd()}
      aria-label="Añadir movimiento"
      className={cn(
        'grid h-[52px] w-[52px] place-items-center justify-self-center rounded-full bg-accent text-on-accent',
        FOCUS,
      )}
    >
      <Plus size={26} strokeWidth={1.75} aria-hidden="true" />
    </button>,
  );

  return (
    <nav
      aria-label="Principal"
      className="grid shrink-0 grid-cols-5 items-center border-t border-line bg-surface px-1.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2.5 lg:hidden"
    >
      {links}
    </nav>
  );
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

export default function AppLayout(): React.ReactElement {
  const paletteOpen = useUiStore((s) => s.paletteOpen);
  const closePalette = useUiStore((s) => s.closePalette);
  const togglePalette = useUiStore((s) => s.togglePalette);
  const openAdd = useUiStore((s) => s.openAdd);
  const { pathname } = useLocation();
  const { section } = findLocation(pathname);
  useMe(); // Sincroniza baseCurrency, locale y otros cambios de perfil hechos desde mobile

  // ⌘K / Ctrl+K searches, N adds
  useEffect(() => {
    function handler(e: KeyboardEvent): void {
      const hasModifier = e.metaKey || e.ctrlKey;
      if (hasModifier && e.key === 'k') {
        e.preventDefault();
        togglePalette();
        return;
      }
      const isBusy = isTyping(e.target) || document.querySelector('[role="dialog"]') !== null;
      if (e.key.toLowerCase() === 'n' && !hasModifier && !e.altKey && !e.repeat && !isBusy) {
        e.preventDefault(); // otherwise the letter ends up in the amount field
        openAdd();
      }
    }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [togglePalette, openAdd]);

  return (
    <div className="flex h-dvh bg-ground text-ink">
      <Sidebar current={section} isSettings={pathname.startsWith('/settings')} />

      <div className="flex min-w-0 flex-1 flex-col">
        <main id="main-content" className="flex-1 overflow-y-auto focus:outline-none" tabIndex={-1}>
          <div className="mx-auto h-full max-w-[1320px]">
            {/* Lazy pages load here, so the navigation never disappears */}
            <Suspense
              fallback={
                <div
                  className="flex justify-center py-24"
                  role="status"
                  aria-label="Cargando página"
                >
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </div>
        </main>
        <TabBar current={section} />
      </div>

      <CommandPalette open={paletteOpen} onClose={closePalette} />
      <QuickAddDialog />
    </div>
  );
}
