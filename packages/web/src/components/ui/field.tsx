import type React from 'react';

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}

/** Label of a field of a form that keeps its own state. */
export function Field({ id, label, hint, className, children }: FieldProps): React.ReactElement {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-semibold">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-[13px] text-ink-2">{hint}</p>}
    </div>
  );
}
