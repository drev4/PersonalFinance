import { Search } from 'lucide-react';
import type React from 'react';
import type { ReactNode } from 'react';
import { useUiStore } from '../../stores/uiStore';
import { NotificationBell } from '../notifications/NotificationBell';

interface TopBarProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function TopBar({ title, subtitle, action }: TopBarProps): React.ReactElement {
  const openPalette = useUiStore((s) => s.openPalette);

  return (
    <div
      className="flex flex-wrap items-end justify-between gap-4 px-4 pb-5 pt-6 sm:px-10 sm:pb-6 sm:pt-8"
      style={{
        borderBottom: '0.5px solid var(--hairline)',
      }}
    >
      <div className="min-w-[min(100%,14rem)] flex-1">
        {subtitle && (
          <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 4 }}>{subtitle}</div>
        )}
        <h1
          style={{
            fontSize: 'clamp(20px, 2.4vw, 28px)',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            margin: 0,
            color: 'var(--text)',
            overflowWrap: 'anywhere',
          }}
        >
          {title}
        </h1>
      </div>
      <div className="flex max-w-full flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={openPalette}
          className="web-search-pill flex items-center gap-2.5"
          style={{
            background: 'var(--surface)',
            border: '0.5px solid var(--hairline)',
            borderRadius: 12,
            padding: '8px 12px',
            width: 'clamp(180px, 22vw, 280px)',
            cursor: 'text',
            color: 'var(--text-3)',
            fontSize: 13,
          }}
        >
          <Search size={15} />
          <span style={{ flex: 1, textAlign: 'left' }}>Buscar…</span>
          <kbd
            style={{
              fontSize: 10,
              color: 'var(--text-3)',
              background: 'var(--surface-3)',
              padding: '2px 6px',
              borderRadius: 4,
            }}
          >
            ⌘K
          </kbd>
        </button>
        {/* On small screens the layout header already has search and the bell */}
        <div className="hidden lg:block">
          <NotificationBell />
        </div>
        {action}
      </div>
    </div>
  );
}
