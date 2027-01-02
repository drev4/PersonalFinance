import type React from 'react';
import type { ReactNode } from 'react';

interface SectionLabelProps {
  children: ReactNode;
  action?: string;
  onAction?: () => void;
}

export function SectionLabel({
  children,
  action,
  onAction,
}: SectionLabelProps): React.ReactElement {
  return (
    <div className="flex items-center justify-between px-1 mb-3">
      <span
        style={{
          color: 'var(--color-ink)',
          fontSize: 18,
          fontWeight: 600,
        }}
      >
        {children}
      </span>
      {action && (
        <button
          onClick={onAction}
          style={{
            color: 'var(--accent)',
            fontSize: 15,
            fontWeight: 600,
            background: 'none',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          {action}
        </button>
      )}
    </div>
  );
}
